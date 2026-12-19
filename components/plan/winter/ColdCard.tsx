"use client";

import { useEffect } from "react";
import { HeartHandshake, Languages, MapPin, Snowflake, Flame } from "lucide-react";
import { COLD_TEXT,winterCopy } from "@/lib/cold/copy";
import { DISTRICTS } from "@/lib/cold/districts";
import { forecastAge } from "@/lib/cold/winter-ui";
import { useWinter } from "@/store/winter";
import type { Controls } from "../TripControls";

/** Tonight's cold where you are (or your trip starts), and the two ways to act on it. */
export function ColdCard({ p, nav }: Controls) {
  const w = useWinter();
  const t = winterCopy(w.lang);
  const start = !p.trip.gps ? p.trip.from : null;
  useEffect(() => {
    const s = useWinter.getState();
    const changed = s.fixture !== p.fixture;
    s.setFixture(p.fixture);
    if (s.area && !changed) return;
    if (start) void s.loadTripStart(start);
    else if (changed && s.area?.kind === "district") void s.loadDistrict(s.area.id);
    else void s.loadDistrict("new-delhi");
    // Load once per start point; a person's own choice (location or district) is kept.
  }, [start, p.fixture]);
  const a = w.answer;
  const cold = a?.cold;
  const age = cold ? forecastAge(cold.issuedAt, p.now || a!.generatedAt) : null;
  const district = a ? DISTRICTS.find((d) => d.id === a.district.id) : null;
  return (
    <section className="ca-surface ca-cold" aria-labelledby="ca-cold-title" lang={w.lang === "hi" ? "hi" : "en"}>
      <div className="ca-cold-head">
        <p className="ca-eyebrow"><MapPin size={14} />{district ? t.inDistrict(t.districtName(district)) : t.loading}</p>
        <button className="ca-link ca-lang" onClick={() => w.setLang(w.lang === "hi" ? "en" : "hi")} aria-label={t.switchTo}>
          <Languages size={15} />{t.switchTo}
        </button>
      </div>
      <h2 id="ca-cold-title" className="ca-cold-title"><Snowflake size={20} aria-hidden />{a ? age!==null?a.text.level[w.lang]:COLD_TEXT.level("unknown",w.lang) : w.status === "error" ? t.failed : t.loading}</h2>
      {cold && age !== null && (
        <>
          <p className="ca-cold-numbers">
            {cold.feelsLikeC !== null && <strong>{t.feels(cold.feelsLikeC)}</strong>}
            {cold.minTonightC !== null && <span>{t.tonight(cold.minTonightC)}</span>}
          </p>
          {a.text.layers && <p className="ca-cold-advice">{a.text.layers[w.lang]}</p>}
          <p className="ca-note">{a.test&&a.test.label+" · "}{t.forecastNote(age)}</p>
        </>
      )}
      <div className="ca-cold-actions">
        <button id="ca-warm" className="ca-primary" onClick={() => nav.go({ tab: "shelter" })}><Flame size={18} />{t.findWarm}</button>
        <button id="ca-help" className="ca-chip" onClick={() => nav.open("help")}><HeartHandshake size={18} />{t.helpSomeone}</button>
      </div>
    </section>
  );
}
