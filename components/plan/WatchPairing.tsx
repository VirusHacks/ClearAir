"use client";

import { useEffect, useState } from "react";
import { auth, LiveApi, loadConfig, type LiveConfig, type Session } from "@/lib/live/client";
import { WATCH as W } from "@/lib/plan/copy";
import { tripQuery, type TripInput } from "@/store/plan-store";

export function WatchPairing({ trip, fixture, choose }: { trip: TripInput; fixture?: string; choose: () => void }) {
  const [config, setConfig] = useState<LiveConfig>();
  const [session, setSession] = useState<Session | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "sending" | "done" | "failed" | "offline">("loading");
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
  return (
    <form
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
          <label>
            {W.email}
            <input className={inputClass} type="email" name="email" autoComplete="username" required />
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
