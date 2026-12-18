import { ArrowRight, Clock3, CloudFog, GraduationCap, Shield, TrainFront } from "lucide-react";
import { AqiValue } from "@/components/ui/Aqi";
import { getAqiCategory } from "@/lib/aqi";
import {
  glanceText,
  fogValue,
  JOURNEY,
  PHONE,
  TRUST,
  forecastSource,
  readingAge,
  stationDistance,
  schoolWindow,
  MAP_TEXT,
} from "@/lib/plan/copy";
import type { TripAnswer } from "@/lib/plan/types";

export function AnswerCard({ answer: a, why }: { answer: TripAnswer; why: () => void }) {
  const { evidence, school, air } = a;
  const worst = school ? school.aqi : air.worst?.aqi;
  const level = evidence.level;
  const { title } = a.glance ?? glanceText(a);
  return (
    <>
      <div aria-live="polite">
        <div className="flex items-start justify-between gap-2">
          <h1 className="text-[22px] font-semibold leading-[1.18] tracking-[-0.035em]">{title}</h1>
          {worst != null && (
            <span className="flex shrink-0 items-center gap-1 rounded-lg bg-[var(--hover)] px-2 py-1 text-[13px]">
              {PHONE.aq} <AqiValue aqi={worst} />
            </span>
          )}
        </div>
        {school && (
          <div className="ca-detail">
            <GraduationCap />
            <span>
              {schoolWindow(a.generatedAt)}
              {worst != null && ` · ${getAqiCategory(worst)}`}
            </span>
          </div>
        )}
        {!school &&
          a.actions.slice(0, 2).map((action) => {
            const Icon = action.kind === "mask" ? Shield : action.kind === "enclosed" ? TrainFront : Clock3;
            return (
              <p className="ca-detail ca-action" key={action.kind}>
                <Icon />
                {action.text}
              </p>
            );
          })}
        <div className="ca-detail">
          <CloudFog />
          <div>
            {a.fog.text}
            {a.fog.minVisibilityM !== null && (
              <p className="ca-note">
                {fogValue(a.fog.minVisibilityM)} ·{" "}
                {forecastSource(a.test ? PHONE.test : MAP_TEXT.fogSource, a.fog.issuedAt, a.generatedAt)}
              </p>
            )}
          </div>
        </div>
        {(school || air.basis === "forecast") && worst != null && (
          <p className="ca-note mt-1">
            {PHONE.airForecast} · {forecastSource(a.test ? PHONE.test : MAP_TEXT.airSource, air.forecastIssuedAt, a.generatedAt)}
          </p>
        )}
        {school && <p className="ca-note mt-2">{school.note}</p>}
      </div>
      <button
        id="ca-why"
        className="mt-3 flex min-h-12 w-full items-center gap-2 border-t border-[var(--line)] pt-2 text-left text-[13px]"
        onClick={why}
      >
        <span className={`ca-trust ca-${level}`}>{TRUST[level]}</span>
        <span className="flex-1 leading-4 text-[var(--ink-2)]">{evidence.text}</span>
        <span className="flex items-center gap-1 font-semibold">
          {PHONE.why}
          <ArrowRight size={15} />
        </span>
      </button>
    </>
  );
}

export function WhyContent({ answer: a }: { answer: TripAnswer }) {
  return (
    <div className="space-y-3 text-sm leading-5 text-[var(--ink-2)]">
      {a.test && <strong>{a.test.label}</strong>}
      <p>{a.headline}</p>
      <p>
        {a.evidence.text}. {PHONE.area}
      </p>
      {a.actions.map((action) => (
        <p key={action.kind}>{action.text}</p>
      ))}
      <h3 className="ca-subtitle">{PHONE.stations}</h3>
      {!a.stations.length && <p>{PHONE.none}</p>}
      {a.stations.map((s) => (
        <div key={s.id} className="border-b border-[var(--line)] pb-2">
          <strong className="text-[var(--ink)]">{s.name}</strong>
          <div className="flex flex-wrap items-center gap-x-2 text-[13px]">
            <AqiValue aqi={s.aqi} /> {getAqiCategory(s.aqi)} · {stationDistance(s.distanceKm)} · {readingAge(s.ageMin)}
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
      {a.school && (
        <p>
          {schoolWindow(a.generatedAt)} · {a.school.text}. {a.school.note}
        </p>
      )}
      <h3 className="ca-subtitle">{PHONE.reasons}</h3>
      {a.reasons.map((reason) => (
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
