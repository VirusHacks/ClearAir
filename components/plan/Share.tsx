import { useState } from "react";
import { Copy, Send, ShieldCheck } from "lucide-react";
import { usePlanCopy } from "@/components/plan/usePlanCopy";
import { shareText } from "@/lib/plan/share";
import type { Controls } from "./TripControls";

/** Shows exactly what would be shared. Nothing leaves the device until Share or Copy. */
export function SharePreview({ p, nav }: Controls) {
  const { SHARE, PHONE, lang } = usePlanCopy();
  const [status, setStatus] = useState<"" | "copied" | "failed">("");
  if (!p.answer) return null;
  const saved = Object.values(p.places).filter((point) => !!point);
  const text = shareText(p.answer, { from: p.trip.from, to: p.trip.to, gps: p.trip.gps, leaveAt: p.trip.leaveAt, saved }, lang);
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
  }
  async function share() {
    try {
      await navigator.share({ text });
      nav.back();
    } catch {
      // Dismissed in the system sheet: stay here, nothing was sent.
    }
  }
  return (
    <div className="ca-share">
      <p className="ca-note">{SHARE.intro}</p>
      <pre className="ca-share-text" tabIndex={0} aria-label={SHARE.title}>{text}</pre>
      <p className="ca-note flex items-start gap-2"><ShieldCheck size={15} className="mt-0.5 shrink-0" />{SHARE.privacy}</p>
      {status && <p role="status" className="ca-note mt-2">{status === "copied" ? SHARE.copied : SHARE.failed}</p>}
      <div className="ca-confirm">
        <button className="ca-chip" onClick={nav.back}>{PHONE.cancel}</button>
        <button className="ca-chip" onClick={() => void copy()}><Copy size={16} />{SHARE.copy}</button>
        {canShare && <button className="ca-primary" onClick={() => void share()}><Send size={16} />{SHARE.button}</button>}
      </div>
    </div>
  );
}
