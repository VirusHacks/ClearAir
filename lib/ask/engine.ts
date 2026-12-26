/**
 * Which providers answer, in order. Free mode uses Gemini only. Demo mode puts
 * Claude on Bedrock and Sarvam first and keeps Gemini behind them, so a demo
 * still answers if one paid service fails; the answer names the engine used.
 */
import type { AskConfig } from "./config";
import { bedrockThinker } from "./providers/bedrock";
import { geminiListener, geminiSpeaker, geminiThinker } from "./providers/gemini";
import { sarvamListener, sarvamSpeaker } from "./providers/sarvam";
import type { AskEngine } from "./providers/types";

export function askEngine(c: AskConfig): AskEngine {
  const g = c.keys.gemini;
  const s = c.keys.sarvam;
  const free = {
    listen: g ? c.gemini.models.map((m) => geminiListener(g, m)) : [],
    think: g ? c.gemini.models.map((m) => geminiThinker(g, m)) : [],
    speak: g ? c.gemini.ttsModels.map((m) => geminiSpeaker(g, m, c.gemini.voice)) : [],
  };
  if (c.mode === "free") return { mode: "free", ...free };
  return {
    mode: "demo",
    listen: [...(s ? [sarvamListener(s, c.sarvam.sttModel)] : []), ...free.listen],
    think: [bedrockThinker(c.bedrock.model, c.bedrock.region), ...free.think],
    speak: [...(s ? [sarvamSpeaker(s, c.sarvam.ttsModel, c.sarvam.speaker)] : []), ...free.speak],
  };
}
