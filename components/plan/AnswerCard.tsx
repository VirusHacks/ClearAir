import { ArrowRight, Clock3, CloudFog, GraduationCap, Route, Shield, Snowflake, TrainFront } from "lucide-react";
import { tripSummary } from "@/lib/cold/winter-ui";
import { useWinter } from "@/store/winter";
import { AqiValue } from "@/components/ui/Aqi";
import { getAqiCategory } from "@/lib/aqi";
import { usePlanCopy } from "@/components/plan/usePlanCopy";
import type { TripAnswer } from "@/lib/plan/types";
import { Listen, type ListenRequest } from "./Listen";

function Actions({ answer: a }: { answer: TripAnswer }) {
  const { answerText } = usePlanCopy();
  const text = answerText(a);
  return (
    <>
      {a.actions.slice(0, 2).map((action, i) => {
        const Icon = action.kind === "mask" ? Shield : action.kind === "enclosed" ? TrainFront : Clock3;
        return (
          <p className="ca-detail ca-action" key={action.kind}>
            <Icon />
            {text.actions[i]}
          </p>
        );
      })}
    </>
  );
}

function Badge({ aqi }: { aqi: number | null | undefined }) {
  const { PHONE } = usePlanCopy();
  if (aqi == null) return null;
  return (
    <span className="flex shrink-0 items-center gap-1 rounded-lg bg-[var(--hover)] px-2 py-1 text-[13px]">
      {PHONE.aq} <AqiValue aqi={aqi} />
    </span>
  );
}

function ColdLine({ answer: a }: { answer: TripAnswer }) {
  const lang = useWinter((s) => s.lang);
  const c = tripSummary(a.cold, a.generatedAt, lang);
  if (!c) return null;
  return (
    <div className="ca-detail" lang={lang === "hi" ? "hi" : "en"}>
      <Snowflake />
      <div>
        {c.title}
        {c.advice && <p>{c.advice}</p>}

      </div>
    </div>
  );
}

/** The spoken-warning request for this answer: the same trip, recomputed by the server. */
export function tripListenRequest(a: TripAnswer): ListenRequest {
  const point = (p: { lat: number; lon: number }) => `${p.lat.toFixed(3)},${p.lon.toFixed(3)}`;
  const later = !a.trip.leaveAdjusted && Date.parse(a.trip.leaveAt) - Date.parse(a.generatedAt) >= 3 * 60_000;
  return { kind: "trip", from: point(a.trip.from), to: point(a.trip.to), mode: a.trip.mode, ...(later ? { leave: a.trip.leaveAt } : {}) };
}

export function AnswerCard({ answer: a, why }: { answer: TripAnswer; why: () => void }) {
  const { answerText, PHONE, fogText, fogValue, forecastSource, MAP_TEXT, SCHOOL_CARD, schoolWindow, aqiName, TRUST, lang } = usePlanCopy();
  const { evidence, school, air } = a;
  const level = evidence.level;
  const text = answerText(a);
  const title = !air.forecastIssuedAt && level === "unavailable" ? PHONE.offline : text.school?.text ?? text.headline;
  const fog = (
    <div className="ca-detail">
      <CloudFog />
      <div>
        {fogText(a.fog)}
        {a.fog.minVisibilityM !== null && (
          <p className="ca-note">
            {fogValue(a.fog.minVisibilityM)} ·{" "}
            {forecastSource(a.test ? PHONE.test : MAP_TEXT.fogSource, a.fog.issuedAt, a.generatedAt)}
          </p>
        )}
      </div>
    </div>
  );
  const forecast = (show: boolean) =>
    show && (
      <p className="ca-note mt-1">
        {PHONE.airForecast} · {forecastSource(a.test ? PHONE.test : MAP_TEXT.airSource, air.forecastIssuedAt, a.generatedAt)}
      </p>
    );
  return (
    <>
      <div aria-live="polite">
        {school ? (
          <>
            <p className="ca-eyebrow">
              <GraduationCap size={15} />
              {SCHOOL_CARD.at} · {schoolWindow(a.generatedAt)}
            </p>
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-[22px] font-semibold leading-[1.18] tracking-[-0.035em]">{title}</h2>
              <Badge aqi={school.aqi} />
            </div>
            {school.aqi != null && <p className="ca-note mt-1">{aqiName(getAqiCategory(school.aqi))} · {SCHOOL_CARD.worst}</p>}
            {forecast(school.aqi != null)}
            <p className="ca-note mt-1">{text.school?.note} {SCHOOL_CARD.official}</p>
            <div className="ca-split" />
            <p className="ca-eyebrow">
              <Route size={15} />
              {SCHOOL_CARD.way}
            </p>
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-[17px] font-semibold leading-snug tracking-[-0.02em]">{text.headline}</h3>
              <Badge aqi={air.worst?.aqi} />
            </div>
            <Actions answer={a} />
            {fog}
            <ColdLine answer={a} />
          </>
        ) : (
          <>
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-[22px] font-semibold leading-[1.18] tracking-[-0.035em]">{title}</h2>
              <Badge aqi={air.worst?.aqi} />
            </div>
            <Actions answer={a} />
            {fog}
            <ColdLine answer={a} />
            {forecast(air.basis === "forecast" && air.worst != null)}
          </>
        )}
        <Listen request={tripListenRequest(a)} lang={lang} fixture={a.test?.fixture} />
      </div>
      <button
        id="ca-why"
        className="mt-3 flex min-h-12 w-full items-center gap-2 border-t border-[var(--line)] pt-2 text-left text-[13px]"
        onClick={why}
      >
        <span className={`ca-trust ca-${level}`}>{TRUST[level]}{lang === "en" && level !== "unavailable" && " confidence"}</span>
        {(level === "low" || level === "unavailable") && <span className="leading-4 text-[var(--ink-2)]">{text.evidence}</span>}
        <span className="ml-auto flex items-center gap-1 font-semibold">
          {PHONE.why}
          <ArrowRight size={15} />
        </span>
      </button>
    </>
  );
}

export function WhyContent({ answer: a }: { answer: TripAnswer }) {
  const { answerText, PHONE, aqiName, stationDistance, readingAge, forecastSource, MAP_TEXT, schoolWindow, JOURNEY, lang } = usePlanCopy();
  const text = answerText(a);
  return (
    <div className="space-y-3 text-sm leading-5 text-[var(--ink-2)]">
      {a.test && <strong>{a.test.label}</strong>}
      <p>{text.headline}</p>
      <p>
        {text.evidence}{lang === "hi" ? "।" : "."} {PHONE.area}
      </p>
      {text.actions.map((action) => (
        <p key={action}>{action}</p>
      ))}
      <h3 className="ca-subtitle">{PHONE.stations}</h3>
      {!a.stations.length && <p>{PHONE.none}</p>}
      {a.stations.map((s) => (
        <div key={s.id} className="border-b border-[var(--line)] pb-2">
          <strong className="text-[var(--ink)]">{s.name}</strong>
          <div className="flex flex-wrap items-center gap-x-2 text-[13px]">
            <AqiValue aqi={s.aqi} /> {aqiName(getAqiCategory(s.aqi))} · {stationDistance(s.distanceKm)} · {readingAge(s.ageMin)}
          </div>
        </div>
      ))}
      <h3 className="ca-subtitle">{PHONE.forecast}</h3>
      <p>
        {PHONE.airForecast} · {forecastSource(a.test ? PHONE.test : MAP_TEXT.airSource, a.air.forecastIssuedAt, a.generatedAt)}
      </p>
      <p>
        {PHONE.fogForecast} · {forecastSource(a.test ? PHONE.test : MAP_TEXT.fogSource, a.fog.issuedAt, a.generatedAt)}
      </p>
      {text.school && (
        <p>
          {schoolWindow(a.generatedAt)} · {text.school.text}{lang === "hi" ? "।" : "."} {text.school.note}
        </p>
      )}
      <h3 className="ca-subtitle">{PHONE.reasons}</h3>
      {text.reasons.map((reason) => (
        <p key={reason}>{reason}</p>
      ))}
      <p>{JOURNEY.note}</p>
      <h3 className="ca-subtitle">{PHONE.sources}</h3>
      {a.sources.map((s) => (
        <p key={s.label}>
          <strong>{s.label}</strong>
          <br />
          {s.attribution}
        </p>
      ))}
    </div>
  );
}
