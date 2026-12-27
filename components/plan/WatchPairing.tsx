"use client";

import { useEffect, useState } from "react";
import { ApiError, auth, LiveApi, loadConfig, type LiveConfig, type Session } from "@/lib/live/client";
import { usePlanCopy } from "@/components/plan/usePlanCopy";
import { tripQuery, type TripInput } from "@/store/plan-store";

export function WatchPairing({ trip, fixture, choose }: { trip: TripInput; fixture?: string; choose: () => void }) {
  const { WATCH: W } = usePlanCopy();
  const [config, setConfig] = useState<LiveConfig>();
  const [session, setSession] = useState<Session | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "sending" | "done" | "failed" | "offline">("loading");
  const [step, setStep] = useState<"pair" | "create" | "confirm">("pair");
  const [email, setEmail] = useState("");
  const [notice, setNotice] = useState("");
  const [problem, setProblem] = useState("");
  useEffect(() => {
    let current = true;
    Promise.all([loadConfig(), auth.refresh()])
      .then(([cfg, user]) => {
        if (!current) return;
        setConfig(cfg);
        setSession(user);
        setState(cfg.apiUrl && (!fixture || cfg.mode === "dev") ? "ready" : "offline");
      })
      .catch(() => {
        if (current) setState("offline");
      });
    return () => {
      current = false;
    };
  }, [fixture]);

  if (trip.gps)
    return (
      <>
        <p>{W.gps}</p>
        <button className="ca-primary mt-4" onClick={choose}>
          {W.choose}
        </button>
      </>
    );
  if (state === "done") return <p role="status">{W.done}</p>;
  if (state === "offline" || state === "loading") return <p role="status">{state === "offline" ? W.offline : W.working}</p>;
  const credentials = config?.mode === "aws" && !session;
  const inputClass = "block min-h-12 w-full rounded-xl border border-[var(--line-strong)] px-3 text-base";
  const busy = state === "sending";
  function changeStep(next: typeof step, message = "") {
    setStep(next);
    setNotice(message);
    setProblem("");
    setState("ready");
  }
  async function account(action: "create" | "confirm" | "resend", form?: FormData) {
    if (busy) return;
    setState("sending");
    setNotice("");
    setProblem("");
    try {
      if (action === "confirm") {
        await auth.confirm(email, String(form?.get("confirmation") ?? ""));
        changeStep("pair", W.verified);
      } else {
        if (action === "create") await auth.signUp(email, String(form?.get("password") ?? ""));
        else await auth.resend(email);
        changeStep("confirm", W.sent);
      }
    } catch (error) {
      setProblem(error instanceof ApiError ? error.message : W.accountError);
      setState("ready");
    }
  }
  if (credentials && step !== "pair") return (
    <form key={step} className="grid gap-3" onSubmit={(e) => {
      e.preventDefault();
      void account(step, new FormData(e.currentTarget));
    }}>
      <h3>{step === "create" ? W.create : W.confirm}</h3>
      <label>{W.email}
        <input className={inputClass} type="email" name="email" value={email} onChange={e => setEmail(e.target.value)} readOnly={busy} autoComplete="username" required />
      </label>
      {step === "create" ? (
        <label>{W.password}
          <input className={inputClass} type="password" name="password" autoComplete="new-password" required minLength={10} />
          <span className="ca-note">{W.passwordHelp}</span>
        </label>
      ) : (
        <label>{W.accountCode}
          <input className={inputClass} name="confirmation" autoComplete="one-time-code" inputMode="numeric" required />
        </label>
      )}
      {notice && <p role="status">{notice}</p>}
      {problem && <p role="alert">{problem}</p>}
      <button className="ca-primary" disabled={busy}>{busy ? W.working : step === "create" ? W.sendCode : W.confirm}</button>
      {step === "confirm" && <button className="ca-link" type="button" disabled={busy || !email} onClick={() => void account("resend")}>{W.resend}</button>}
      <button className="ca-link" type="button" disabled={busy} onClick={() => changeStep("pair")}>{W.back}</button>
    </form>
  );
  return (
    <form key="pair"
      className="grid gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const query = tripQuery(trip, fixture);
        if (!query || !config?.apiUrl || state === "sending") return;
        setState("sending");
        try {
          const user = session ?? (await auth.signIn(String(form.get("email") ?? "demo"), String(form.get("password") ?? "")));
          setSession(user);
          const api = new LiveApi(config.apiUrl, () => user, auth.refresh);
          await api.post(
            "/v1/pairing/claim",
            { code: form.get("code"), trip: Object.fromEntries(new URLSearchParams(query)) },
            false,
          );
          setState("done");
        } catch {
          setState("failed");
        }
      }}
    >
      <ol className="ca-steps">
        {W.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <p className="ca-note">{W.help}</p>
      {credentials && (
        <>
          {notice && <p role="status">{notice}</p>}
          <div className="flex flex-wrap gap-4">
            <button className="ca-link" type="button" disabled={busy} onClick={() => changeStep("create")}>{W.create}</button>
            <button className="ca-link" type="button" disabled={busy} onClick={() => changeStep("confirm")}>{W.confirm}</button>
          </div>
          <label>
            {W.email}
            <input className={inputClass} type="email" name="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="username" required />
          </label>
          <label>
            {W.password}
            <input className={inputClass} type="password" name="password" autoComplete="current-password" required />
          </label>
        </>
      )}
      <label>
        {W.code}
        <input
          name="code"
          className={inputClass + " font-mono uppercase tracking-[.3em]"}
          minLength={6}
          maxLength={7}
          autoCapitalize="characters"
          autoComplete="one-time-code"
          required
        />
      </label>
      <p className="ca-note">{W.privacy}</p>
      <p className="ca-note">{W.manage}</p>
      {state === "failed" && <p role="alert">{W.failed}</p>}
      <button className="ca-primary" disabled={state === "sending"}>
        {state === "sending" ? W.working : W.send}
      </button>
    </form>
  );
}
