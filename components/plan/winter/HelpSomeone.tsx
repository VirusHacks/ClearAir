"use client";

import { Smartphone } from "lucide-react";
import { HELPLINES, winterCopy } from "@/lib/cold/copy";
import { useWinter } from "@/store/winter";
import { Helplines } from "./WarmPlaces";

/** How to get a person out of the cold: DUSIB's helpline, WhatsApp and app. Nothing is stored. */
export function HelpSomeone() {
  const lang = useWinter((s) => s.lang);
  const t = winterCopy(lang);
  const app = HELPLINES.find((h) => h.id === "rain-basera")!;
  return (
    <div className="ca-help" lang={lang === "hi" ? "hi" : "en"}>
      <p>{t.help.intro}</p>
      <Helplines />
      <ol className="ca-steps">
        <li>{t.help.say}</li>
        <li>{t.help.stay}</li>
      </ol>
      <a className="ca-row" href={"url" in app ? app.url : "#"} target="_blank" rel="noopener noreferrer"><Smartphone size={18} />{t.help.app}</a>
    </div>
  );
}
