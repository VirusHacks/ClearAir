"use client";

/**
 * The shelter-pin review (development only). Each suggestion shows why it was
 * made and where it would put the pin; a person approves or rejects it.
 * Approved pins are used only where DUSIB gives none (lib/cold/shelter-locations.ts).
 */
import { useEffect, useMemo, useState } from "react";
import { Check, ExternalLink, MapPin, RotateCcw, X } from "lucide-react";
import type { LocationReview } from "@/lib/cold/shelter-locations";
import type { Suggestion } from "@/lib/cold/shelter-match";
import "./shelter-review.css";

type Item = Suggestion & { district: string };
type Data = { suggestions: { generatedAt: string; report: string; suggestions: Item[]; unresolved: { nsid: number; name: string; reason: string }[] } | null; reviews: Record<string, LocationReview> };
type Filter = "pending" | "high" | "medium" | "decided";

const osmEmbed = ({ lat, lon }: { lat: number; lon: number }) =>
  `https://www.openstreetmap.org/export/embed.html?bbox=${lon - 0.004},${lat - 0.0028},${lon + 0.004},${lat + 0.0028}&layer=mapnik&marker=${lat},${lon}`;
const osmLink = ({ lat, lon }: { lat: number; lon: number }) => `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=18/${lat}/${lon}`;
const osmObject = (osm: string) => `https://www.openstreetmap.org/${osm}`;

export function ShelterReview() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("pending");
  const [saving, setSaving] = useState<number | null>(null);

  useEffect(() => {
    fetch("/api/dev/shelters", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<Data>) : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(setData)
      .catch((e: Error) => setError(e.message));
  }, []);

  async function decide(nsid: number, decision: "approved" | "rejected" | "undo") {
    setSaving(nsid);
    try {
      const r = await fetch("/api/dev/shelters", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ nsid, decision }) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const { reviews } = (await r.json()) as { reviews: Data["reviews"] };
      setData((d) => (d ? { ...d, reviews } : d));
      setError("");
    } catch (e) {
      setError(`Couldn't save: ${(e as Error).message}`);
    } finally {
      setSaving(null);
    }
  }

  const items = useMemo(() => data?.suggestions?.suggestions ?? [], [data]);
  const reviews = data?.reviews ?? {};
  const decided = (s: Item) => !!reviews[s.nsid];
  const shown = items.filter((s) =>
    filter === "decided" ? decided(s) : !decided(s) && (filter === "pending" || s.confidence === filter),
  );
  const count = {
    pending: items.filter((s) => !decided(s)).length,
    high: items.filter((s) => !decided(s) && s.confidence === "high").length,
    medium: items.filter((s) => !decided(s) && s.confidence === "medium").length,
    decided: items.filter(decided).length,
  };
  const approved = Object.values(reviews).filter((r) => r.decision === "approved").length;

  return (
    <main className="sr-page">
      <header className="sr-head">
        <h1>Shelter pins to review</h1>
        <p>
          Suggested map pins for DUSIB night shelters whose own page gives none. People may walk to a pin on a cold night:{" "}
          <strong>approve only if it is clearly at, or right beside, the shelter&apos;s site.</strong> Approved pins are used only where DUSIB has none, and the
          shelter card still asks people to call 14461 before going.
        </p>
        {data?.suggestions && (
          <p className="sr-note">
            {items.length} suggestions · {approved} approved · report {data.suggestions.report.slice(0, 10)} · made {data.suggestions.generatedAt.slice(0, 10)} ·{" "}
            {data.suggestions.unresolved.length} shelters with no suggestion · Map data © OpenStreetMap contributors
          </p>
        )}
        <div className="sr-filters" role="group" aria-label="Show">
          {(["pending", "high", "medium", "decided"] as const).map((f) => (
            <button key={f} type="button" className="ca-chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {{ pending: "To review", high: "High", medium: "Medium", decided: "Decided" }[f]} · {count[f]}
            </button>
          ))}
        </div>
        {error && <p role="alert" className="sr-error">{error}</p>}
      </header>

      {!data && !error && <p className="sr-note">Loading…</p>}
      {data && !data.suggestions && <p className="sr-note">No suggestions yet. Run <code>npm run shelters:suggest</code>.</p>}
      {data?.suggestions && !shown.length && <p className="sr-note">Nothing here.</p>}

      <ul className="sr-list">
        {shown.map((s) => {
          const r = reviews[s.nsid];
          return (
            <li key={s.nsid} className="sr-card ca-surface" data-decision={r?.decision}>
              <div className="sr-body">
                <p className="sr-meta">
                  <span className="sr-badge" data-confidence={s.confidence}>{s.confidence}</span>
                  {s.method === "sibling" ? "Same site as pinned shelters" : "Found on OpenStreetMap"} · DUSIB {s.code} · {s.section} · {s.capacity} beds · {s.district}
                </p>
                <h2>{s.name}</h2>
                <p>{s.reason}</p>
                {s.evidence.siblings && (
                  <ul className="sr-evidence">
                    {s.evidence.siblings.map((x) => (
                      <li key={x.nsid}><MapPin size={14} aria-hidden /> {x.name} <span className="sr-note">(DUSIB pin)</span></li>
                    ))}
                  </ul>
                )}
                {s.evidence.match && (
                  <p className="sr-evidence">
                    Searched “{s.evidence.query}” → <a href={osmObject(s.evidence.match.osm)} target="_blank" rel="noopener noreferrer">{s.evidence.match.name}</a>{" "}
                    <span className="sr-note">[{s.evidence.match.category}]</span>
                  </p>
                )}
                <div className="sr-actions">
                  {r ? (
                    <>
                      <span className="sr-decided">{r.decision === "approved" ? "Approved" : "Rejected"} {r.decidedAt}</span>
                      <button type="button" className="ca-chip" disabled={saving === s.nsid} onClick={() => void decide(s.nsid, "undo")}><RotateCcw size={15} /> Undo</button>
                    </>
                  ) : (
                    <>
                      <button type="button" className="ca-primary sr-approve" disabled={saving === s.nsid} onClick={() => void decide(s.nsid, "approved")}><Check size={16} /> Approve pin</button>
                      <button type="button" className="ca-chip" disabled={saving === s.nsid} onClick={() => void decide(s.nsid, "rejected")}><X size={16} /> Reject</button>
                    </>
                  )}
                  <a className="ca-chip" href={osmLink(s.point)} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} /> Open map</a>
                </div>
              </div>
              <iframe className="sr-map" title={`Suggested pin for ${s.name}`} src={osmEmbed(s.point)} loading="lazy" />
            </li>
          );
        })}
      </ul>
    </main>
  );
}
