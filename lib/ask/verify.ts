/**
 * Step 3 of an answer: the model's wording is used only if it says nothing
 * ClearAir didn't. Every number in it must appear in the facts it was given,
 * and a shelter answer must still carry the 14461 helpline.
 */
import { ASK_MAX_REPLY_CHARS } from "./config";
import type { Facts } from "./facts";

const DEVANAGARI_DIGITS = "०१२३४५६७८९";

/**
 * Every number as one token ("1.8", "14461", "8" and "30" from "8:30"), with
 * Devanagari digits read as ASCII and leading zeros dropped. A rounded "2"
 * therefore never matches a fact of "1.8".
 */
export function numbersIn(text: string): string[] {
  const ascii = text.replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d)));
  return (ascii.match(/\d+(?:\.\d+)?/g) ?? []).map((n) => String(Number(n)));
}

export function numbersCheckOut(reply: string, facts: Facts): boolean {
  const allowed = new Set(numbersIn(JSON.stringify(facts)));
  return numbersIn(reply).every((n) => allowed.has(n));
}

/** Plain sentences for speech: no markdown, lists or emoji, and never too long to listen to. */
export function cleanReply(text: string): string {
  let t = text
    .replace(/[*_`#>|]/g, "")
    .replace(/^\s*[-•]\s*/gm, "")
    .replace(/[\p{Extended_Pictographic}]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^["“]|["”]$/g, "");
  if (t.length > ASK_MAX_REPLY_CHARS) {
    const cut = t.slice(0, ASK_MAX_REPLY_CHARS);
    const end = Math.max(cut.lastIndexOf("."), cut.lastIndexOf("।"), cut.lastIndexOf("?"), cut.lastIndexOf("!"));
    t = end > 40 ? cut.slice(0, end + 1) : cut.trimEnd() + "…";
  }
  return t;
}

export const mentionsHelpline = (reply: string) => numbersIn(reply).includes("14461");
