"use client";

import { useEffect, useState } from "react";
import {
  BedDouble,
  ChevronRight,
  Compass,
  HeartHandshake,
  Languages,
  Phone,
  Route,
  Settings,
  Snowflake,
  Wind,
} from "lucide-react";
import { winterCopy } from "@/lib/cold/copy";
import { weatherNotice } from "@/lib/cold/entry";
import type { cityWinterResponse } from "@/lib/cold/handler";
import { forecastAge } from "@/lib/cold/winter-ui";
import { useWinter } from "@/store/winter";
import type { Controls } from "./TripControls";
import { Ask } from "./Ask";
import { StreetPreview } from "./StreetPreview";

type City = Awaited<ReturnType<typeof cityWinterResponse>>;

/** No location needed. Keep the call link still even if the forecast arrives late. */
function ColdNotice({ p, nav }: Controls) {
  const [city, setCity] = useState<City | null>(null);
  const w = useWinter();
  const t = winterCopy(w.lang);
  useEffect(() => {
    const ctrl = new AbortController();
    const q = p.fixture ? "?fixture=" + encodeURIComponent(p.fixture) : "";
    const refresh = () => {
      if (document.hidden) return;
      fetch("/api/winter/city" + q, { cache: "no-store", signal: ctrl.signal })
        .then((r) => (r.ok ? (r.json() as Promise<City>) : null))
        .then((result) => {
          if (!ctrl.signal.aborted && Array.isArray(result?.districts)) setCity(result);
        })
        .catch(() => {}); // A previous notice still expires against the planner clock.
    };
    refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      ctrl.abort();
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [p.fixture]);
  if (!city) return null;
  const age = forecastAge(city.coldIssuedAt, p.now || city.generatedAt);
  const affected = weatherNotice(city.districts, age);
  if (!affected?.length || age === null) return null;
  return (
    <details className="ca-start-notice">
      <summary id="ca-affected">
        <Snowflake size={20} />
        <span>
          <strong>{t.entry.warning}</strong>
          <span className="ca-note">
            {city.test && city.test.label + " · "}
            {t.forecastNote(age)}
          </span>
          <span className="ca-notice-action">{t.entry.affected}</span>
        </span>
        <ChevronRight size={18} />
      </summary>
      {affected.map((id) => {
        const district = city.districts.find((d) => d.id === id)!;
        return (
          <button
            key={id}
            className="ca-row"
            onClick={() => {
              void w.loadDistrict(id);
              nav.go({ tab: "shelter" });
            }}
          >
            {t.districtName(district)}
            <span className="ca-note ml-auto">{t.entry.find}</span>
            <ChevronRight size={16} />
          </button>
        );
      })}
    </details>
  );
}

export function Brand() {
  return (
    <span className="ca-brand">
      <Wind size={25} strokeWidth={2.3} />
      ClearAir
    </span>
  );
}

export function Start({ p, nav, unavailable }: Controls & { unavailable: boolean }) {
  const w = useWinter();
  const t = winterCopy(w.lang);
  const e = t.entry;
  const tasks = [
    { id: "shelter", icon: BedDouble, title: e.find, hint: e.findHint, go: () => nav.go({ tab: "shelter" }) },
    { id: "trip", icon: Route, title: e.plan, hint: e.planHint, go: () => nav.go({ tab: "home" }) },
    { id: "map", icon: Compass, title: e.explore, hint: e.exploreHint, go: () => nav.go({ tab: "explore" }) },
  ];
  return (
    <div className="ca-start" lang={w.lang}>
      <header className="ca-header">
        <Brand />
        <span className="ca-start-city">{e.delhi}</span>
        <button className="ca-link ml-auto" onClick={() => w.setLang(w.lang === "hi" ? "en" : "hi")} aria-label={t.switchTo}>
          <Languages size={17} />
          {t.switchTo}
        </button>
        <button
          id="ca-settings"
          className="ca-icon"
          onClick={() => nav.go({ tab: "me" })}
          aria-label={e.settings}
          title={e.settings}
        >
          <Settings size={20} />
        </button>
      </header>
      <div className="ca-start-body">
        <section className="ca-start-choice">
          <h1>{e.question}</h1>
          <Ask p={p} nav={nav} />
          <ul>
            {tasks.map(({ id, icon: Icon, title, hint, go }) => (
              <li key={id}>
                <button id={`ca-start-${id}`} className="ca-start-task" onClick={go}>
                  <span className="ca-task-icon">
                    <Icon size={24} aria-hidden />
                  </span>
                  <span>
                    <strong>{title}</strong>
                    <span className="ca-note">{hint}</span>
                  </span>
                  <ChevronRight size={20} className="ml-auto" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </section>
        <section className="ca-start-help" aria-labelledby="ca-start-helpline">
          <div className="ca-call-line">
            <strong id="ca-start-helpline">{e.helpline}</strong>
            <a className="ca-primary" href="tel:14461">
              <Phone size={17} />
              {t.call("14461")}
            </a>
          </div>
          <button id="ca-help" className="ca-link" onClick={() => nav.open("help")}>
            <HeartHandshake size={18} />
            {t.helpSomeone}
            <ChevronRight size={16} />
          </button>
        </section>
        <ColdNotice key={p.fixture} p={p} nav={nav} />
        {!unavailable && (
          <StreetPreview
            district="new-delhi"
            title={t.city.landmark}
            defer
            open={() => nav.go({ tab: "explore", district: "new-delhi" })}
          />
        )}
      </div>
    </div>
  );
}
