"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronRight, KeyRound, Mail, RefreshCw, Trash2, UserPlus } from "lucide-react";
import { winterCopy } from "@/lib/cold/copy";
import { ApiError, auth, LiveApi, loadConfig, type LiveConfig, type Session } from "@/lib/live/client";
import { useWinter } from "@/store/winter";

type Form = "add" | "invite" | "join" | null;

interface Contact {
  contactId: string;
  kind: "email" | "device";
  label: string;
  status: "pending" | "confirmed" | "stopped";
  email?: string;
}

/** Me → Emergency contacts: who the watch alerts after an unanswered cold check-in. */
export function Contacts() {
  const lang = useWinter((s) => s.lang);
  const t = winterCopy(lang).contacts;
  const [config, setConfig] = useState<LiveConfig>();
  const [session, setSession] = useState<Session | null>(null);
  const [contacts, setContacts] = useState<Contact[] | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "busy" | "offline" | "failed">("loading");
  const [joined, setJoined] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [form, setForm] = useState<Form>(null);
  const [problem, setProblem] = useState<Exclude<Form, null> | "list" | null>(null);
  const [status, setStatus] = useState<number | null>(null);
  const [added, setAdded] = useState(false);
  const [checked, setChecked] = useState("");

  const api = useCallback((cfg: LiveConfig, user: Session) => new LiveApi(cfg.apiUrl!, () => user, auth.refresh), []);
  const list = useCallback(
    (cfg: LiveConfig, user: Session) =>
      api(cfg, user).get<{ contacts: Contact[] }>("/v1/contacts").then((res) => {
        setContacts(res.contacts);
        setChecked(new Date().toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }));
        setState("ready");
      }),
    [api],
  );

  // The local development server signs in without a password, as the watch pairing sheet does.
  useEffect(() => {
    let live = true;
    Promise.all([loadConfig(), auth.refresh()])
      .then(async ([cfg, user]) => {
        if (!live) return;
        setConfig(cfg);
        if (!cfg.apiUrl || cfg.mode === "off") return setState("offline");
        const signedIn = user ?? (cfg.mode === "dev" ? await auth.signIn("demo", "") : null);
        if (!live) return;
        setSession(signedIn);
        if (signedIn) await list(cfg, signedIn);
        else setState("ready");
      })
      .catch(() => live && setState("offline"));
    return () => {
      live = false;
    };
  }, [list]);

  async function run(work?: (a: LiveApi) => Promise<unknown>) {
    if (!session || !config) return false;
    setState("busy");
    try {
      await work?.(api(config, session));
      await list(config, session);
      return true;
    } catch (e) {
      setStatus(e instanceof ApiError ? e.status : null);
      setState("ready");
      return false;
    }
  }

  if (state === "offline") return <p role="status">{t.offline}</p>;
  if (!session && config?.mode === "aws")
    return (
      <form
        className="grid gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          try {
            const user = await auth.signIn(String(f.get("email")), String(f.get("password")));
            setSession(user);
            if (config) await list(config, user);
          } catch {
            setState("failed");
          }
        }}
      >
        <p>{t.signIn}</p>
        <label>{t.email}<input className="ca-input" type="email" name="email" autoComplete="username" required /></label>
        <label>{t.password}<input className="ca-input" type="password" name="password" autoComplete="current-password" required /></label>
        <button className="ca-primary">{t.signIn}</button>
      </form>
    );

  const busy = state === "busy";
  // One form at a time, chosen from the actions under the list.
  function act(kind: Exclude<Form, null> | "list", work: (a: LiveApi) => Promise<unknown>, done?: () => void) {
    setProblem(null);
    void run(work).then((ok) => {
      if (ok) {
        // Invite keeps its sheet open to show the code; list actions leave any open form alone.
        if (kind === "add" || kind === "join") setForm(null);
        done?.();
      } else setProblem(kind);
    });
  }
  return (
    <div className="ca-contacts" lang={lang === "hi" ? "hi" : "en"}>
      <p>{t.intro}</p>
      {contacts === null ? (
        <p role="status" className="ca-note">…</p>
      ) : contacts.length === 0 ? (
        <p className="ca-note mt-2">{t.none}</p>
      ) : (
        <ul className="ca-places mt-2">
          {contacts.map((c) => (
            <li key={c.contactId} className="ca-place ca-contact">
              <div>
                <p className="ca-place-name">{c.label}</p>
                <p className="ca-note">{c.email ?? "ClearAir"} · <span className={`ca-status ca-${c.status}`}>{t.status[c.status]}</span></p>
              </div>
              <button className="ca-icon" disabled={busy} aria-label={`${t.remove} ${c.label}`} onClick={() => act("list", (a) => a.request("DELETE", `/v1/contacts/${c.contactId}`))}>
                <Trash2 size={18} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center justify-between gap-2">
        <p className="ca-note">{checked && t.updated(checked)}</p>
        <button className="ca-link" disabled={busy} onClick={() => act("list", async () => undefined)}>
          <RefreshCw size={14} />
          {t.refresh}
        </button>
      </div>
      {contacts && contacts.length > 0 && <p className="ca-note">{t.removeNote}</p>}
      {problem === "list" && <p role="alert">{t.failed}</p>}
      {added && <p role="status" className="ca-note">{t.added}</p>}

      {form === null ? (
        <div className="mt-3 grid">
          <button id="ca-contact-add" className="ca-row" onClick={() => { setForm("add"); setProblem(null); setAdded(false); }}>
            <UserPlus size={18} />{t.addOne}<ChevronRight className="ml-auto" size={16} />
          </button>
          <button id="ca-contact-invite" className="ca-row" onClick={() => { setForm("invite"); setProblem(null); setCode(null); act("invite", async (a) => setCode((await a.post<{ code: string }>("/v1/contacts/invite", {}, false)).code)); }}>
            <KeyRound size={18} />{t.invite}<ChevronRight className="ml-auto" size={16} />
          </button>
          <button id="ca-contact-join" className="ca-row" onClick={() => { setForm("join"); setProblem(null); setJoined(false); }}>
            <Mail size={18} />{t.haveCode}<ChevronRight className="ml-auto" size={16} />
          </button>
        </div>
      ) : (
        <section className="ca-surface mt-3">
          {form === "add" && (
            <form
              className="ca-contact-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (busy) return;
                const f = new FormData(e.currentTarget);
                act("add", (a) => a.post("/v1/contacts", { email: f.get("email"), label: f.get("label") || undefined, ownerName: f.get("owner") || undefined }, false), () => setAdded(true));
              }}
            >
              <h3>{t.addOne}</h3>
              <p className="ca-note">{t.confirmNote}</p>
              <label>{t.email}<input className="ca-input" type="email" name="email" required autoComplete="off" /></label>
              <label>{t.name}<input className="ca-input" name="label" maxLength={40} autoComplete="off" /></label>
              <label>{t.yourName}<input className="ca-input" name="owner" maxLength={40} autoComplete="name" /></label>
              {problem === "add" && <p role="alert">{t.addInvalid}</p>}
              <button className="ca-primary" disabled={busy}><UserPlus size={17} />{t.add}</button>
            </form>
          )}
          {form === "invite" && (
            <div className="grid gap-2">
              <h3>{t.invite}</h3>
              {code ? <p role="status" className="ca-code">{t.inviteNote(code)}</p> : !problem && <p role="status" className="ca-note">…</p>}
              {problem === "invite" && <p role="alert">{t.failed}</p>}
            </div>
          )}
          {form === "join" && (
            <form
              className="ca-contact-form"
              onSubmit={(event) => {
                event.preventDefault();
                if (busy) return;
                const data = new FormData(event.currentTarget);
                act("join", (a) => a.post("/v1/contacts/join", { code: data.get("code"), email: data.get("email") }, false), () => setJoined(true));
              }}
            >
              <h3>{t.haveCode}</h3>
              <p className="ca-note">{t.joinNote}</p>
              <label>{t.code}<input name="code" className="ca-input" required pattern="[A-Za-z0-9]{6}" maxLength={6} autoCapitalize="characters" autoComplete="off" /></label>
              <label>{t.email}<input name="email" className="ca-input" type="email" required autoComplete="email" defaultValue={config?.mode === "dev" ? "" : session?.email ?? ""} /></label>
              {problem === "join" && <p role="alert">{status === 400 ? t.codeInvalid : t.failed}</p>}
              <button className="ca-primary" disabled={busy}>{t.join}</button>
            </form>
          )}
          <button className="ca-link mt-2" onClick={() => { setForm(null); setProblem(null); }}>{t.cancel}</button>
        </section>
      )}
      {joined && <p role="status" className="mt-2">{t.joined}</p>}
      <p className="ca-note mt-3">{t.watch}</p>
    </div>
  );
}
