/**
 * End-to-end India Gate Start preview pipeline:
 * 1. Opens `/dev/export-india-gate` in headless Chrome to export the flattened
 *    India Gate scene to `.cache/india-gate-scene.glb`.
 * 2. Runs `blender --background --python scripts/blender/render-previews.py`
 *    to render the four 1200x720 condition PNGs (day/night x low/high smog).
 * 3. Encodes each PNG to WebP (`public/previews/india-gate-*.webp`) via sharp,
 *    verifying every image is 1200x720 and <= 150 KB.
 *
 * Usage:
 *   npx tsx scripts/blender/export-india-gate.mts --url http://127.0.0.1:3099
 */
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import sharp from "sharp";

const ROOT = resolve(process.cwd());
const CACHE_DIR = join(ROOT, ".cache");
const PNG_DIR = join(CACHE_DIR, "previews");
const GLB_PATH = join(CACHE_DIR, "india-gate-scene.glb");
const OUT_DIR = join(ROOT, "public", "previews");
const VARIANTS = ["day-low", "day-high", "night-low", "night-high"] as const;

function findChrome(): string {
  const candidates = [
    process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
  ].filter((x): x is string => Boolean(x));
  const hit = candidates.find((p) => existsSync(p));
  if (!hit) throw new Error("Chrome not found");
  return hit;
}

async function exportGlbFromDevPage(baseUrl: string) {
  mkdirSync(CACHE_DIR, { recursive: true });
  const userDir = mkdtempSync(join(tmpdir(), "clearair-export-"));
  const proc = spawn(
    findChrome(),
    [
      "--headless=new",
      "--remote-debugging-port=0",
      `--user-data-dir=${userDir}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--enable-webgl",
      "--ignore-gpu-blocklist",
      ...(process.platform === "darwin" ? ["--use-gl=angle", "--use-angle=metal"] : []),
      "about:blank",
    ],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  try {
    const port = await new Promise<number>((res, rej) => {
      let err = "";
      const t = setTimeout(() => rej(new Error("Chrome timeout")), 15000);
      proc.stderr?.on("data", (d: Buffer) => {
        err += d.toString();
        const m = err.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
        if (m) {
          clearTimeout(t);
          res(Number(m[1]));
        }
      });
    });

    const targets = (await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json())) as {
      type: string;
      webSocketDebuggerUrl: string;
    }[];
    const target = targets.find((t) => t.type === "page") ?? targets[0];
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise<void>((res, rej) => {
      ws.addEventListener("open", () => res(), { once: true });
      ws.addEventListener("error", () => rej(new Error("WS failed")), { once: true });
    });

    let seq = 0;
    const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data)) as { id?: number; result?: unknown; error?: { message: string } };
      if (msg.id !== undefined) {
        const p = pending.get(msg.id);
        if (p) {
          pending.delete(msg.id);
          if (msg.error) p.reject(new Error(msg.error.message));
          else p.resolve(msg.result);
        }
      }
    });
    function send<T = Record<string, unknown>>(method: string, params: Record<string, unknown> = {}): Promise<T> {
      const id = ++seq;
      return new Promise((res, rej) => {
        pending.set(id, { resolve: (v) => res(v as T), reject: rej });
        ws.send(JSON.stringify({ id, method, params }));
      });
    }

    await send("Page.enable");
    await send("Runtime.enable");
    await send("Page.navigate", { url: `${baseUrl}/dev/export-india-gate` });
    for (let i = 0; i < 40; i++) {
      const r = await send<{ result: { value: boolean } }>("Runtime.evaluate", {
        expression: `typeof window.__exportIndiaGateGlb === "function"`,
        returnByValue: true,
      });
      if (r.result.value) break;
      await new Promise((r2) => setTimeout(r2, 250));
    }

    const res = await send<{ result: { value: string }; exceptionDetails?: { text?: string } }>("Runtime.evaluate", {
      expression: `window.__exportIndiaGateGlb()`,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.text ?? "Export failed");
    const buf = Buffer.from(res.result.value, "base64");
    writeFileSync(GLB_PATH, buf);
    console.log(`Exported flattened India Gate scene: ${GLB_PATH} (${(buf.length / 1024).toFixed(1)} KB)`);
    ws.close();
  } finally {
    proc.kill("SIGTERM");
    try {
      rmSync(userDir, { recursive: true, force: true });
    } catch {}
  }
}

async function main() {
  const argv = process.argv.slice(2);
  const urlIdx = argv.indexOf("--url");
  const baseUrl = (urlIdx >= 0 && argv[urlIdx + 1] ? argv[urlIdx + 1] : "http://127.0.0.1:3000").replace(/\/$/, "");

  await exportGlbFromDevPage(baseUrl);

  mkdirSync(PNG_DIR, { recursive: true });
  mkdirSync(OUT_DIR, { recursive: true });
  execFileSync("blender", ["--background", "--python", join(ROOT, "scripts/blender/render-previews.py"), "--", "--glb", GLB_PATH, "--out", PNG_DIR], {
    stdio: "inherit",
  });

  for (const variant of VARIANTS) {
    const srcPng = join(PNG_DIR, `india-gate-${variant}.png`);
    const dstWebp = join(OUT_DIR, `india-gate-${variant}.webp`);
    await sharp(srcPng).resize(1200, 720, { fit: "cover" }).webp({ quality: 82 }).toFile(dstWebp);
    const kb = statSync(dstWebp).size / 1024;
    if (kb > 150) {
      await sharp(srcPng).resize(1200, 720, { fit: "cover" }).webp({ quality: 68 }).toFile(dstWebp);
    }
    const finalKb = statSync(dstWebp).size / 1024;
    console.log(`wrote public/previews/india-gate-${variant}.webp (${finalKb.toFixed(1)} KB)`);
    if (finalKb > 150) throw new Error(`Preview ${variant} exceeded 150 KB limit (${finalKb.toFixed(1)} KB)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
