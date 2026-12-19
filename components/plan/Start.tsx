"use client";

import { useEffect, useState } from "react";
import { BedDouble, ChevronRight, Compass, HeartHandshake, Languages, Phone, Route, Settings, Snowflake, Wind } from "lucide-react";
import { winterCopy } from "@/lib/cold/copy";
import { weatherNotice } from "@/lib/cold/entry";
import { forecastAge } from "@/lib/cold/winter-ui";
import { useWinter } from "@/store/winter";
import type { Controls } from "./TripControls";
import { StreetPreview } from "./StreetPreview";

type City = { generatedAt: string; coldIssuedAt: string | null; districts: { id: string; cold: { level: string } | null }[] };

/** Fresh cold-wave districts from the citywide response, or null while unknown. Never asks for a location. */
function useColdWave(fixture: string | null) {
  const [affected, setAffected] = useState<string[] | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    const q = fixture ? "?fixture=" + encodeURIComponent(fixture) : "";
    fetch("/api/winter/city" + q, { cache: "no-store", signal: ctrl.signal })
      .then((r) => (r.ok ? (r.json() as Promise<City>) : null))
      .then((city) => {
        if (!city || ctrl.signal.aborted) return;
        const age = forecastAge(city.coldIssuedAt, city.generatedAt);
        setAffected(weatherNotice(city.districts as Parameters<typeof weatherNotice>[0], age));
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [fixture]);
  return affected;
}

/** The front door: three tasks, the shelter helpline and a path for helping someone else. */
export function Start({ p, nav, unavailable }: Controls & { unavailable: boolean }) {
  const w = useWinter();
  const t = winterCopy(w.lang);
  const e = t.entry;
  const affected = useColdWave(p.fixture);
  const tasks = [
    { id: "shelter", icon: BedDouble, title: e.find, hint: e.findHint, go: () => nav.go({ tab: "shelter" }) },
    { id: "trip", icon: Route, title: e.plan, hint: e.planHint, go: () => nav.go({ tab: "home" }) },
    { id: "map", icon: Compass, title: e.explore, hint: e.exploreHint, go: () => nav.go({ tab: "explore" }) },
  ];
  return (
    <div className="ca-start" lang={w.lang === "hi" ? "hi" : "en"}>
      <header className="ca-header">
        <div className="ca-brand">
          <Wind size={26} strokeWidth={2.4} />
          ClearAir <span className="ca-start-city">{e.delhi}</span>
        </div>
        <div className="flex items-center gap-1">
          <button className="ca-link" onClick={() => w.setLang(w.lang === "hi" ? "en" : "hi")} aria-label={t.switchTo}>
            <Languages size={15} />
            {t.switchTo}
          </button>
          <button id="ca-settings" className="ca-link" onClick={() => nav.go({ tab: "me" })}>
            <Settings size={15} />
            {e.settings}
          </button>
        </div>
      </header>
      {affected && affected.length > 0 && (
        <section className="ca-surface ca-start-notice" role="status">
          <p className="flex items-center gap-2 font-semibold">
            <Snowflake size={18} aria-hidden />
            {e.warning}
          </p>
          <button id="ca-affected" className="ca-link mt-1" onClick={() => nav.go({ tab: "explore" })}>
            {e.affected}
            <ChevronRight size={16} />
          </button>
        </section>
      )}
      <h1 className="ca-start-question">{e.question}</h1>
      <ul className="ca-start-tasks">
        {tasks.map(({ id, icon: Icon, title, hint, go }) => (
          <li key={id}>
            <button id={`ca-start-${id}`} className="ca-start-task" onClick={go}>
              <Icon size={22} aria-hidden />
              <span>
                <strong>{title}</strong>
                <span className="ca-note">{hint}</span>
              </span>
              <ChevronRight size={18} className="ml-auto" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <section className="ca-start-help" aria-labelledby="ca-start-helpline">
        <p id="ca-start-helpline" className="ca-note">{e.helpline}</p>
        <a className="ca-primary" href="tel:14461">
          <Phone size={17} />
          {t.call("14461")}
        </a>
        <button id="ca-help" className="ca-row mt-2" onClick={() => nav.open("help")}>
          <HeartHandshake size={18} />
          {t.helpSomeone}
          <ChevronRight className="ml-auto" size={17} />
        </button>
      </section>
      {/* Real Delhi in 3D, after everything urgent; loaded only once the page is idle on a decent connection. */}
      {!unavailable && (
        <StreetPreview district="new-delhi" title={t.city.landmark} defer open={() => nav.go({ tab: "explore", district: "new-delhi" })} />
      )}
    </div>
  );
}
