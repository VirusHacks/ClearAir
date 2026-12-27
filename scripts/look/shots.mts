/**
 * Capture reproducible desktop (1440×900) and phone (390×844) screenshots of
 * the ClearAir map views using installed Chrome with a hardware WebGL backend,
 * and write report.json with control count, panel coverage, draw calls,
 * triangles, console errors, and far-field contrast/whiteness metrics.
 *
 * Usage:
 *   npx tsx scripts/look/shots.mts --out .look-shots/before --url http://127.0.0.1:3000
 */
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import sharp from "sharp";

type Viewport = { name: "desktop" | "phone"; width: number; height: number; mobile: boolean; dpr: number };
const DESKTOP: Viewport = { name: "desktop", width: 1440, height: 900, mobile: false, dpr: 1 };
const PHONE: Viewport = { name: "phone", width: 390, height: 844, mobile: true, dpr: 2 };

type ShotSpec = {
  id: string;
  query: string;
  viewports: Viewport[];
  kind: "map" | "start";
};

const SHOTS: ShotSpec[] = [
  { id: "india-gate-clean", query: "task=map&fixture=clean&hour=10&spot=india-gate&view=aerial", viewports: [DESKTOP, PHONE], kind: "map" },
  { id: "india-gate-poor", query: "task=map&fixture=poor&hour=10&spot=india-gate&view=aerial", viewports: [DESKTOP, PHONE], kind: "map" },
  { id: "india-gate-very-poor", query: "task=map&fixture=very-poor&hour=10&spot=india-gate&view=aerial", viewports: [DESKTOP, PHONE], kind: "map" },
  { id: "india-gate-very-poor-fog", query: "task=map&fixture=very-poor-fog&hour=10&spot=india-gate&view=aerial", viewports: [DESKTOP, PHONE], kind: "map" },
  { id: "india-gate-night", query: "task=map&fixture=very-poor&hour=21&spot=india-gate&view=aerial", viewports: [DESKTOP, PHONE], kind: "map" },
  { id: "benito-day", query: "task=map&fixture=poor&hour=10&spot=Benito%20Juarez%20Marg&view=street", viewports: [DESKTOP, PHONE], kind: "map" },
  { id: "benito-night", query: "task=map&fixture=very-poor&hour=21&spot=Benito%20Juarez%20Marg&view=street", viewports: [DESKTOP, PHONE], kind: "map" },
  { id: "shelter-night", query: "task=map&fixture=very-poor&hour=21&spot=shelter&view=aerial", viewports: [DESKTOP, PHONE], kind: "map" },
  { id: "start-preview", query: "task=start&fixture=very-poor&hour=10", viewports: [DESKTOP, PHONE], kind: "start" },
  { id: "phone-hindi", query: "task=map&fixture=very-poor&hour=10&spot=india-gate&view=aerial&lang=hi", viewports: [PHONE], kind: "map" },
];

function findChrome(): string {
  const candidates = [
    process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ].filter((x): x is string => Boolean(x));
  const hit = candidates.find((p) => existsSync(p));
  if (!hit) throw new Error("Could not find installed Chrome. Set CHROME_PATH.");
  return hit;
}

class CdpClient {
  private ws: WebSocket;
  private id = 0;
  private pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  private listeners = new Map<string, ((params: Record<string, unknown>) => void)[]>();

  private constructor(ws: WebSocket) {
    this.ws = ws;
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data)) as { id?: number; result?: unknown; error?: { message: string }; method?: string; params?: Record<string, unknown> };
      if (msg.id !== undefined) {
        const p = this.pending.get(msg.id);
        if (p) {
          this.pending.delete(msg.id);
          if (msg.error) p.reject(new Error(msg.error.message));
          else p.resolve(msg.result);
        }
      } else if (msg.method) {
        for (const fn of this.listeners.get(msg.method) ?? []) fn(msg.params ?? {});
      }
    });
    ws.addEventListener("close", (ev) => {
      for (const p of this.pending.values()) p.reject(new Error(`CDP WebSocket closed (${ev.code} ${ev.reason})`));
      this.pending.clear();
    });
    ws.addEventListener("error", () => {
      for (const p of this.pending.values()) p.reject(new Error("CDP WebSocket error"));
      this.pending.clear();
    });
  }

  static async connect(wsUrl: string): Promise<CdpClient> {
    const ws = new WebSocket(wsUrl);
    await new Promise<void>((res, rej) => {
      ws.addEventListener("open", () => res(), { once: true });
      ws.addEventListener("error", () => rej(new Error(`WebSocket failed: ${wsUrl}`)), { once: true });
    });
    return new CdpClient(ws);
  }

  send<T = Record<string, unknown>>(method: string, params: Record<string, unknown> = {}): Promise<T> {
    const id = ++this.id;
    return new Promise((res, rej) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        rej(new Error(`CDP timeout: ${method}`));
      }, 20000);
      this.pending.set(id, {
        resolve: (v) => {
          clearTimeout(timer);
          res(v as T);
        },
        reject: (e) => {
          clearTimeout(timer);
          rej(e);
        },
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  on(method: string, fn: (params: Record<string, unknown>) => void) {
    const list = this.listeners.get(method) ?? [];
    list.push(fn);
    this.listeners.set(method, list);
  }

  once(method: string, fn: (params: Record<string, unknown>) => void) {
    const wrap = (params: Record<string, unknown>) => {
      const list = this.listeners.get(method);
      if (list) this.listeners.set(method, list.filter((f) => f !== wrap));
      fn(params);
    };
    this.on(method, wrap);
  }

  close() {
    this.ws.close();
  }
}

async function launchChrome(): Promise<{ proc: ChildProcess; port: number; userDir: string }> {
  const chrome = findChrome();
  const userDir = mkdtempSync(join(tmpdir(), "clearair-shots-"));
  const args = [
    "--headless=new",
    "--remote-debugging-port=0",
    `--user-data-dir=${userDir}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-background-networking",
    "--disable-renderer-backgrounding",
    "--disable-backgrounding-occluded-windows",
    "--enable-webgl",
    "--ignore-gpu-blocklist",
    ...(process.platform === "darwin" ? ["--use-gl=angle", "--use-angle=metal"] : []),
    "about:blank",
  ];
  const proc = spawn(chrome, args, { stdio: ["ignore", "pipe", "pipe"] });
  const port = await new Promise<number>((resolvePort, rejectPort) => {
    let stderr = "";
    const timer = setTimeout(() => rejectPort(new Error(`Chrome startup timed out:\n${stderr}`)), 15000);
    proc.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
      const match = stderr.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
      if (match) {
        clearTimeout(timer);
        resolvePort(Number(match[1]));
      }
    });
    proc.once("exit", (code) => {
      clearTimeout(timer);
      rejectPort(new Error(`Chrome exited (${code}):\n${stderr}`));
    });
  });
  return { proc, port, userDir };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function analyzeImage(pngPath: string) {
  const img = sharp(pngPath);
  const meta = await img.metadata();
  const w = meta.width ?? 1;
  const h = meta.height ?? 1;
  // Far-field strip to the right of India Gate, clear of panels and marker labels on both screen sizes.
  const left = Math.round(w * 0.765);
  const top = Math.round(h * 0.245);
  const width = Math.max(1, Math.round(w * 0.22));
  const height = Math.max(1, Math.round(h * 0.165));
  const { data } = await img.extract({ left, top, width, height }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let sumL = 0;
  let sumL2 = 0;
  let sumSat = 0;
  const n = width * height;
  for (let i = 0; i < data.length; i += 3) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    sumL += l;
    sumL2 += l * l;
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    sumSat += mx > 0 ? (mx - mn) / mx : 0;
  }
  const meanL = sumL / n;
  const stdL = Math.sqrt(Math.max(0, sumL2 / n - meanL * meanL));
  const meanSat = sumSat / n;
  // Whiteness score: high luminance and low saturation.
  const whiteness = (meanL / 255) * (1 - meanSat);
  return {
    farLuminance: Number(meanL.toFixed(2)),
    farContrast: Number(stdL.toFixed(2)),
    farSaturation: Number(meanSat.toFixed(4)),
    farWhiteness: Number(whiteness.toFixed(4)),
  };
}

const METRICS_EXPR = `(() => {
  const root = document.querySelector(".ca-streets");
  const canvas = root ? root.querySelector("canvas") : document.querySelector(".ca-street-preview canvas");
  if (!root) {
    return {
      hasMap: false,
      calls: canvas?.dataset.calls ? Number(canvas.dataset.calls) : null,
      triangles: canvas?.dataset.triangles ? Number(canvas.dataset.triangles) : null,
      controls: null,
      coveragePct: null,
    };
  }
  const rect = root.getBoundingClientRect();
  const visible = (el) => {
    if (!el || el.hidden) return false;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  };
  const excluded = (el) => !!el.closest(".ca-place-markers, .ca-map-credit, .ca-nav-hint");
  const interactive = Array.from(root.querySelectorAll("button, a[href], input, select, summary")).filter((el) => visible(el) && !excluded(el));
  // Compute union coverage of visible painted UI overlays inside .ca-streets
  const panels = [];
  const hasPaint = (cs) => {
    const bg = cs.backgroundColor;
    const transparent = !bg || bg === "transparent" || bg === "rgba(0, 0, 0, 0)";
    return !transparent || cs.backgroundImage !== "none";
  };
  const collectPanels = (el) => {
    if (!visible(el)) return;
    if (el.tagName === "CANVAS" || el.classList.contains("ca-place-markers") || el.classList.contains("ca-destination-dot") || el.classList.contains("ca-map-credit") || el.classList.contains("ca-nav-hint") || el.classList.contains("ca-edge-hints")) return;
    const cs = getComputedStyle(el);
    if (hasPaint(cs)) {
      panels.push(el.getBoundingClientRect());
      return;
    }
    for (const sub of Array.from(el.children)) collectPanels(sub);
  };
  for (const child of Array.from(root.children)) collectPanels(child);
  const step = 2;
  let covered = 0;
  let total = 0;
  for (let y = rect.top + 1; y < rect.bottom; y += step) {
    for (let x = rect.left + 1; x < rect.right; x += step) {
      total++;
      for (const p of panels) {
        if (x >= p.left && x <= p.right && y >= p.top && y <= p.bottom) {
          covered++;
          break;
        }
      }
    }
  }
  return {
    hasMap: true,
    calls: canvas?.dataset.calls ? Number(canvas.dataset.calls) : null,
    triangles: canvas?.dataset.triangles ? Number(canvas.dataset.triangles) : null,
    controls: interactive.length,
    coveragePct: total ? Number(((covered / total) * 100).toFixed(1)) : 0,
    quality: canvas?.dataset.quality ?? null,
  };
})()`;

const RENDERER_EXPR = `(() => {
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2") || c.getContext("webgl");
    if (!gl) return "none";
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return name;
  } catch { return "error"; }
})()`;

async function main() {
  const argv = process.argv.slice(2);
  const arg = (flag: string, fallback: string) => {
    const i = argv.indexOf(flag);
    return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
  };
  const outDir = resolve(arg("--out", ".look-shots/latest"));
  const baseUrl = arg("--url", "http://127.0.0.1:3000").replace(/\/$/, "");
  const onlyRaw = arg("--only", "");
  const only = onlyRaw ? new Set(onlyRaw.split(",").map((s) => s.trim()).filter(Boolean)) : null;

  mkdirSync(outDir, { recursive: true });
  const report: {
    capturedAt: string;
    baseUrl: string;
    webglRenderer: string | null;
    shots: Record<string, unknown>[];
    summary: Record<string, unknown>;
  } = {
    capturedAt: new Date().toISOString(),
    baseUrl,
    webglRenderer: null,
    shots: [],
    summary: {},
  };

  const tasks: { shot: ShotSpec; vp: Viewport }[] = [];
  for (const shot of SHOTS.filter((s) => !only || only.has(s.id))) {
    for (const vp of shot.viewports) tasks.push({ shot, vp });
  }

  // Recycle Chrome every 6 WebGL captures so headless macOS ANGLE/Metal stays responsive.
  const BATCH = 6;
  for (let offset = 0; offset < tasks.length; offset += BATCH) {
    const batch = tasks.slice(offset, offset + BATCH);
    const { proc, port, userDir } = await launchChrome();
    try {
      if (!report.webglRenderer) {
        const initTargets = (await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json())) as {
          id: string;
          type: string;
          webSocketDebuggerUrl: string;
        }[];
        const initTarget = initTargets.find((t) => t.type === "page") ?? initTargets[0];
        const probe = await CdpClient.connect(initTarget.webSocketDebuggerUrl);
        await probe.send("Runtime.enable");
        const rendererRes = await probe.send<{ result: { value: string } }>("Runtime.evaluate", {
          expression: RENDERER_EXPR,
          returnByValue: true,
        });
        report.webglRenderer = rendererRes.result.value;
        console.log(`WebGL backend: ${report.webglRenderer}`);
        probe.close();
      }

      for (const { shot, vp } of batch) {
        const created = (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" }).then((r) => r.json())) as {
          id: string;
          webSocketDebuggerUrl: string;
        };
        const cdp = await CdpClient.connect(created.webSocketDebuggerUrl);
        const currentErrors: string[] = [];
        try {
          await cdp.send("Page.enable");
          await cdp.send("Runtime.enable");
          await cdp.send("Log.enable");
          cdp.on("Runtime.exceptionThrown", (p) => {
            const details = p.exceptionDetails as { text?: string; exception?: { description?: string } } | undefined;
            currentErrors.push(details?.exception?.description ?? details?.text ?? "Uncaught exception");
          });
          cdp.on("Runtime.consoleAPICalled", (p) => {
            if (p.type === "error") {
              const args = (p.args as { value?: unknown; description?: string }[] | undefined) ?? [];
              currentErrors.push(args.map((a) => String(a.value ?? a.description ?? "")).join(" "));
            }
          });
          await cdp.send("Emulation.setDeviceMetricsOverride", {
            width: vp.width,
            height: vp.height,
            deviceScaleFactor: vp.dpr,
            mobile: vp.mobile,
          });
          const url = `${baseUrl}/app?${shot.query}`;
          const loaded = new Promise<void>((res) => {
            cdp.once("Page.loadEventFired", () => res());
          });
          await cdp.send("Page.navigate", { url });
          await Promise.race([loaded, sleep(8000)]);
          await cdp.send("Runtime.evaluate", {
            expression: `try { localStorage.setItem("clearair-street-hint", "1"); } catch {}`,
          });

          for (let attempt = 0; attempt < 40; attempt++) {
            const ready = await cdp.send<{ result: { value: boolean } }>("Runtime.evaluate", {
              expression:
                shot.kind === "map"
                  ? `(() => {
                      const c = document.querySelector(".ca-streets canvas");
                      if (!c || !c.dataset.calls) return false;
                      return Number(c.dataset.calls) > 0;
                    })()`
                  : `(() => Boolean(document.querySelector(".ca-start") && (document.querySelector(".ca-street-preview img") || document.querySelector(".ca-street-preview canvas"))))()`,
              returnByValue: true,
            });
            if (ready.result.value) break;
            await sleep(250);
          }
          await sleep(shot.kind === "map" ? 1800 : 1200);
          if (shot.kind === "start") {
            await cdp.send("Runtime.evaluate", {
              expression: `document.querySelector(".ca-street-preview")?.scrollIntoView({ block: "center" })`,
            });
            await sleep(500);
          }

          const evalRes = await cdp.send<{ result: { value: Record<string, unknown> } }>("Runtime.evaluate", {
            expression: METRICS_EXPR,
            returnByValue: true,
          });
          const metrics = evalRes.result.value;

          const filename = `${shot.id}-${vp.name}.png`;
          const filepath = join(outDir, filename);
          const shotData = await cdp.send<{ data: string }>("Page.captureScreenshot", { format: "png" });
          writeFileSync(filepath, Buffer.from(shotData.data, "base64"));

          const imgStats = shot.kind === "map" ? await analyzeImage(filepath) : null;
          const entry = {
            id: shot.id,
            viewport: vp.name,
            file: filename,
            url,
            ...metrics,
            ...(imgStats ?? {}),
            consoleErrors: [...currentErrors],
          };
          report.shots.push(entry);
          console.log(
            `${filename.padEnd(36)} calls=${String(metrics.calls ?? "-").padStart(3)} tris=${String(metrics.triangles ?? "-").padStart(7)} ctrl=${String(metrics.controls ?? "-").padStart(2)} cov=${String(metrics.coveragePct ?? "-").padStart(4)}% contrast=${imgStats ? imgStats.farContrast : "-"} white=${imgStats ? imgStats.farWhiteness : "-"} errs=${currentErrors.length}`,
          );
        } finally {
          cdp.close();
          await fetch(`http://127.0.0.1:${port}/json/close/${created.id}`).catch(() => {});
        }
      }
    } finally {
      proc.kill("SIGTERM");
      try {
        rmSync(userDir, { recursive: true, force: true });
      } catch {}
    }
  }

  // Summary checks across desktop India Gate shots
  const findShot = (id: string, vp: "desktop" | "phone") =>
    report.shots.find((s) => s.id === id && s.viewport === vp) as Record<string, number> | undefined;
  const cleanD = findShot("india-gate-clean", "desktop");
  const poorD = findShot("india-gate-poor", "desktop");
  const vpD = findShot("india-gate-very-poor", "desktop");
  const fogD = findShot("india-gate-very-poor-fog", "desktop");
  report.summary = {
    totalConsoleErrors: report.shots.reduce((n, s) => n + ((s.consoleErrors as string[] | undefined)?.length ?? 0), 0),
    cleanToPoorContrastDropPct:
      cleanD?.farContrast && poorD?.farContrast ? Number((((cleanD.farContrast - poorD.farContrast) / cleanD.farContrast) * 100).toFixed(1)) : null,
    poorToVeryPoorContrastDropPct:
      poorD?.farContrast && vpD?.farContrast ? Number((((poorD.farContrast - vpD.farContrast) / poorD.farContrast) * 100).toFixed(1)) : null,
    fogWhitenessDelta:
      fogD?.farWhiteness !== undefined && vpD?.farWhiteness !== undefined ? Number((fogD.farWhiteness - vpD.farWhiteness).toFixed(4)) : null,
  };

  writeFileSync(join(outDir, "report.json"), JSON.stringify(report, null, 2));
  console.log(`\nSaved ${report.shots.length} screenshots and report.json to ${outDir}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
