/**
 * Which providers answer, in order. "standard" puts Sarvam (India) first at
 * every step, with Gemini behind it; "demo" puts Claude on Bedrock first for
 * understanding; "free" uses Gemini only. A missing key leaves that provider
 * out, and every answer names the engine that did each step.
 */
import type { AskConfig } from "./config";
import { bedrockThinker } from "./providers/bedrock";
import { geminiListener, geminiSpeaker, geminiThinker } from "./providers/gemini";
import { sarvamListener, sarvamSpeaker, sarvamThinker } from "./providers/sarvam";
import type { AskEngine } from "./providers/types";

export function askEngine(c: AskConfig): AskEngine {
  const g = c.keys.gemini;
  const s = c.keys.sarvam;
  const gemini = {
    listen: g ? c.gemini.models.map((m) => geminiListener(g, m)) : [],
    think: g ? c.gemini.models.map((m) => geminiThinker(g, m)) : [],
    speak: g ? c.gemini.ttsModels.map((m) => geminiSpeaker(g, m, c.gemini.voice)) : [],
  };
  if (c.mode === "free") return { mode: "free", ...gemini };
  const sarvam = {
    listen: s ? [sarvamListener(s, c.sarvam.sttModel)] : [],
    think: s ? [sarvamThinker(s, c.sarvam.llmModel)] : [],
    speak: s ? [sarvamSpeaker(s, c.sarvam.ttsModel, c.sarvam.speaker)] : [],
  };
  return {
    mode: c.mode,
    listen: [...sarvam.listen, ...gemini.listen],
    think: [...(c.mode === "demo" ? [bedrockThinker(c.bedrock.model, c.bedrock.region)] : []), ...sarvam.think, ...gemini.think],
    speak: [...sarvam.speak, ...gemini.speak],
  };
}
