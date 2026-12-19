"use client";

import { useCallback, useEffect, useState } from "react";
import { KeyRound, Trash2, UserPlus } from "lucide-react";
import { winterCopy } from "@/lib/cold/copy";
import { auth, LiveApi, loadConfig, type LiveConfig, type Session } from "@/lib/live/client";
import { useWinter } from "@/store/winter";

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

  const api = useCallback((cfg: LiveConfig, user: Session) => new LiveApi(cfg.apiUrl!, () => user, auth.refresh), []);
  const list = useCallback(
    (cfg: LiveConfig, user: Session) =>
      api(cfg, user).get<{ contacts: Contact[] }>("/v1/contacts").then((res) => {
        setContacts(res.contacts);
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
    } catch {
      setState("failed");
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

  return (
    <div className="ca-contacts" lang={lang === "hi" ? "hi" : "en"}>
      <p>{t.intro}</p>
      <p className="ca-note">{t.confirmNote}</p>
      {contacts === null ? (
        <p role="status" className="ca-note">…</p>
      ) : contacts.length === 0 ? (
        <p className="ca-note">{t.none}</p>
      ) : (
        <ul className="ca-places">
          {contacts.map((c) => (
            <li key={c.contactId} className="ca-place ca-contact">
              <div>
                <p className="ca-place-name">{c.label}</p>
                <p className="ca-note">{c.email ?? "ClearAir"} · <span className={`ca-status ca-${c.status}`}>{t.status[c.status]}</span></p>
              </div>
              <button className="ca-icon" aria-label={`${t.remove} ${c.label}`} onClick={() => void run((a) => a.request("DELETE", `/v1/contacts/${c.contactId}`))}>
                <Trash2 size={18} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="ca-contact-form"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const f = new FormData(form);
          void run((a) => a.post("/v1/contacts", { email: f.get("email"), label: f.get("label") || undefined, ownerName: f.get("owner") || undefined }, false)).then((done) => { if (done) form.reset(); });
        }}
      >
        <label>{t.email}<input className="ca-input" type="email" name="email" required autoComplete="off" /></label>
        <label>{t.name}<input className="ca-input" name="label" maxLength={40} autoComplete="off" /></label>
        <label>{t.yourName}<input className="ca-input" name="owner" maxLength={40} autoComplete="name" /></label>
        <button className="ca-primary" disabled={state === "busy"}><UserPlus size={17} />{t.add}</button>
      </form>
      {state === "failed" && <p role="alert">{t.failed}</p>}
      <button className="ca-row" onClick={() => void run(async (a) => setCode((await a.post<{ code: string }>("/v1/contacts/invite", {}, false)).code))}>
        <KeyRound size={18} />{t.invite}
      </button>
      {code && <p role="status" className="ca-code">{t.inviteNote(code)}</p>}
      <details className="ca-districts">
        <summary>{t.haveCode}</summary>
        <form className="ca-contact-form" onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const data = new FormData(form);
          setJoined(false);
          void run((a) => a.post("/v1/contacts/join", { code: data.get("code"), email: data.get("email") }, false))
            .then((done) => { if (done) { form.reset(); setJoined(true); } });
        }}>
          <p className="ca-note">{t.joinNote}</p>
          <label>{t.code}<input name="code" className="ca-input" required pattern="[A-Za-z0-9]{6}" maxLength={6} autoCapitalize="characters" autoComplete="off" /></label>
          <label>{t.email}<input name="email" className="ca-input" type="email" required autoComplete="email" defaultValue={config?.mode === "dev" ? "" : session?.email ?? ""} /></label>
          <button className="ca-primary" disabled={state === "busy"}>{t.join}</button>
          {joined && <p role="status">{t.joined}</p>}
        </form>
      </details>
      <button className="ca-link" disabled={state === "busy"} onClick={() => void run()}>{t.refresh}</button>
      <p className="ca-note">{t.watch}</p>
    </div>
  );
}
