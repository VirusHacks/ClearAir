"use client";

import { useEffect, useRef, useState } from "react";
import { BedDouble, Box, Building2, ChevronRight, HeartHandshake, LocateFixed, MessageCircle, Navigation, Phone, RefreshCw, Search, Snowflake, Wind } from "lucide-react";
import { COLD_TEXT, HELPLINES, winterCopy } from "@/lib/cold/copy";
import { DISTRICTS } from "@/lib/cold/districts";
import { findDistricts, personalDistance } from "@/lib/cold/entry";
import { directions, forecastAge, winterQuery } from "@/lib/cold/winter-ui";
import { roundPoint } from "@/lib/plan/places";
import { useWinter } from "@/store/winter";
import type { Controls } from "../TripControls";
import { StreetPreview } from "../StreetPreview";
import { districtAt } from "@/lib/cold/districts";

const WHATSAPP = `https://wa.me/${HELPLINES.find((h) => h.id === "dusib-whatsapp")!.whatsapp}`;

/** Shelters then public places for the chosen area. One call action lives outside this list. */
export function ShelterResults({ nav, unavailable = true }: { nav?: Controls["nav"]; unavailable?: boolean } = {}) {
  const w = useWinter();
  const [street, setStreet] = useState<number | null>(null);
  const t = winterCopy(w.lang);
  const a = w.answer;
  if (!a) return null;
  const kind = w.area?.kind === "location" ? "location" : "district";
  const missing = !a.shelters.length && a.sheltersAgeHours === null;
  return (
    <>
      {a.test && <p className="ca-note">{a.test.label}</p>}
      <h2 className="ca-warm-head">{t.shelters}</h2>
      <p className="ca-note">{t.entry.past}</p>
      {kind === "district" && <p className="ca-note">{t.entry.nearby}</p>}
      {a.sheltersAgeHours !== null && t.oldReport(a.sheltersAgeHours) && <p className="ca-note">{t.oldReport(a.sheltersAgeHours)}</p>}
      {!a.shelters.length && <p className="ca-note">{missing ? t.entry.missing : t.noShelters}</p>}
      <ul className="ca-places">
        {a.shelters.map((s) => {
          const route = !a.test && directions(s.location);
          return (
            <li key={s.nsid} className="ca-place">
              <p className="ca-place-name"><BedDouble size={17} aria-hidden />{s.name}</p>
              <p className="ca-note">{personalDistance(kind, s.distanceKm, w.lang)}{t.section[s.section] ?? t.section.other} · {t.audience[s.for]}</p>
              <p className="ca-place-beds">{s.lastNightText[w.lang]}</p>
              <div className="ca-place-actions">
                {route && <a className="ca-chip" href={route} target="_blank" rel="noopener noreferrer"><Navigation size={16} />{t.directions}</a>}
                <a className="ca-chip" href={WHATSAPP} target="_blank" rel="noopener noreferrer"><MessageCircle size={16} />{t.whatsapp}</a>
              </div>
              {nav && !unavailable && !a.test && s.location && (
                <>
                  <button className="ca-link mt-2" aria-expanded={street === s.nsid} onClick={() => setStreet(street === s.nsid ? null : s.nsid)}>
                    <Box size={15} />
                    {street === s.nsid ? t.city.hideStreet : t.city.seeStreet}
                  </button>
                  {street === s.nsid && (
                    <StreetPreview
                      district={s.district ?? districtAt(s.location).id}
                      at={s.location}
                      title={s.name}
                      open={() => nav.go({ tab: "explore", district: s.district ?? districtAt(s.location!).id, placeId: "s-" + s.nsid, at: s.location! })}
                    />
                  )}
                </>
              )}
            </li>
          );
        })}
      </ul>
      {a.warmPlaces.length > 0 && (
        <>
          <h2 className="ca-warm-head">{t.warmPlaces}</h2>
          <ul className="ca-places">
            {a.warmPlaces.map((p) => {
              const route = directions(p);
              return (
                <li key={p.id} className="ca-place">
                  <p className="ca-place-name"><Building2 size={17} aria-hidden />{p.name}</p>
                  <p className="ca-note">{personalDistance(kind, p.distanceKm, w.lang)}{t.publicPlace}</p>
                  {route && <a className="ca-chip" href={route} target="_blank" rel="noopener noreferrer"><Navigation size={16} />{t.directions}</a>}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
}

type Locating = "idle" | "waiting" | "denied" | "timeout" | "outside";

/** Find a shelter: the helpline first, then where to look, then places. Nothing is stored. */
export function Shelter({ nav, unavailable }: Pick<Controls, "nav"> & { unavailable: boolean }) {
  const w = useWinter();
  const t = winterCopy(w.lang);
  const e = t.entry;
  const chosen = w.area?.kind === "location" || w.area?.kind === "district";
  const [choosing, setChoosing] = useState(!chosen);
  const [locating, setLocating] = useState<Locating>("idle");
  const [query, setQuery] = useState("");
  const generation = useRef(0);
  // Leaving the screen drops a pending fix, so a late answer cannot replace a later choice.
  useEffect(() => () => void generation.current++, []);
  const a = w.answer;
  // The chosen district names the screen even while its data is loading or has failed.
  const districtId = w.area?.kind === "district" ? w.area.id : a?.district.id;
  const district = DISTRICTS.find((d) => d.id === districtId) ?? null;
  const matches = findDistricts(query);

  function locate() {
    const id = ++generation.current;
    if (!navigator.geolocation) return setLocating("denied");
    setLocating("waiting");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (id !== generation.current) return;
        const point = roundPoint({ lat: coords.latitude, lon: coords.longitude });
        if (!winterQuery(point)) return setLocating("outside");
        setLocating("idle");
        setChoosing(false);
        void w.loadAt(point);
      },
      (err) => {
        if (id !== generation.current) return;
        setLocating(err.code === err.TIMEOUT ? "timeout" : "denied");
      },
      { timeout: 8000, maximumAge: 120_000 },
    );
  }
  function choose(id: string) {
    generation.current++;
    setLocating("idle");
    setChoosing(false);
    setQuery("");
    void w.loadDistrict(id);
  }

  const cold = chosen && !choosing && a?.cold;
  const age = cold ? forecastAge(cold.issuedAt, a!.generatedAt) : null;
  const title = !chosen || choosing ? e.find : w.area?.kind === "location" ? t.nearYou : district ? t.districtName(district) : e.find;
  const locationNote = { idle: t.locationNote, waiting: t.locationNote, denied: t.locationOff, timeout: e.timeout, outside: e.outside }[locating];

  return (
    <div className="ca-shelter" lang={w.lang === "hi" ? "hi" : "en"}>
      <header className="ca-header">
        <button id="ca-to-start" className="ca-brand" onClick={() => nav.go({ tab: "start" })} aria-label={e.start}>
          <Wind size={26} strokeWidth={2.4} />
          ClearAir
        </button>
        <button className="ca-link" onClick={() => w.setLang(w.lang === "hi" ? "en" : "hi")} aria-label={t.switchTo}>
          {t.switchTo}
        </button>
      </header>
      <div className="flex items-baseline justify-between gap-2">
        <h1>{title}</h1>
        {chosen && !choosing && (
          <button id="ca-shelter-change" className="ca-link" onClick={() => setChoosing(true)}>{e.change}</button>
        )}
      </div>
      {/* The call action never waits for data, location or a choice. */}
      <div className="ca-shelter-call">
        <a className="ca-primary" href="tel:14461"><Phone size={17} />{t.call("14461")}</a>
        <p className="ca-note">{e.callBefore}</p>
      </div>

      {cold && age !== null && (
        <p className="ca-note ca-shelter-cold">
          <Snowflake size={14} aria-hidden /> {district && t.districtName(district) + " · "}
          {a!.text.level[w.lang]}
          {cold.feelsLikeC !== null && " · " + t.feels(cold.feelsLikeC)} · {t.forecastNote(age)}
        </p>
      )}
      {chosen && !choosing && a && !cold && <p className="ca-note">{COLD_TEXT.level("unknown", w.lang)}</p>}

      {(!chosen || choosing) && (
        <section aria-labelledby="ca-where">
          <h2 id="ca-where">{e.where}</h2>
          <button id="ca-shelter-locate" className="ca-row mt-2" onClick={locate} disabled={locating === "waiting"} aria-describedby="ca-shelter-privacy">
            <LocateFixed size={19} />
            {locating === "waiting" ? e.locating : t.useLocation}
          </button>
          <p id="ca-shelter-privacy" className="ca-note" role={locating === "idle" || locating === "waiting" ? undefined : "alert"}>{locationNote}</p>
          <h3 className="mt-4">{t.orDistrict}</h3>
          <label className="ca-search mt-2">
            <Search size={16} aria-hidden />
            <input type="search" value={query} onChange={(ev) => setQuery(ev.target.value)} placeholder={e.districtSearch} aria-label={e.districtSearch} />
          </label>
          {matches.length ? (
            <ul className="ca-district-list">
              {matches.map((d) => (
                <li key={d.id}>
                  <button className="ca-row" aria-pressed={w.area?.kind === "district" && w.area.id === d.id} onClick={() => choose(d.id)}>
                    {t.districtName(d)}
                    <ChevronRight className="ml-auto" size={17} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="ca-note mt-2" role="status">
              {e.noDistrict} <button className="ca-link" onClick={() => setQuery("")}>{e.clear}</button>
            </p>
          )}
        </section>
      )}

      {chosen && !choosing && (
        <section aria-live="polite">
          {w.status === "loading" && <p role="status" className="ca-note">{t.loading}</p>}
          {w.status === "error" && (
            <p role="alert" className="ca-note">
              {t.failed} <button className="ca-link" onClick={() => void w.retry()}><RefreshCw size={14} />{t.retry}</button>
            </p>
          )}
          <ShelterResults nav={nav} unavailable={unavailable} />
        </section>
      )}

      <button id="ca-help" className="ca-row mt-6" onClick={() => nav.open("help")}>
        <HeartHandshake size={18} />
        {t.helpSomeone}
        <ChevronRight className="ml-auto" size={17} />
      </button>
    </div>
  );
}
