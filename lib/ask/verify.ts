/**
 * Step 3 of an answer: the model's wording is used only if it says nothing
 * ClearAir didn't. Every number in it must appear in the facts it was given,
 * and a shelter answer must still carry the 14461 helpline.
 */
import { ASK_MAX_REPLY_CHARS } from "./config";
import { AQI_NAMES } from "../plan/copy-hi";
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
    // A field name sometimes leaks into the wording ("beforegoing:").
    .replace(/\bbefore_?going\b:?/gi, "")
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

/**
 * Words that change what a fact means. "23 of 280 beds used" must never become
 * "23 beds free"; nothing ClearAir knows makes a place "safe" or a medicine
 * right. Each is allowed in the AI's wording only when ClearAir's own facts use it.
 */
const CLAIMS: readonly RegExp[] = [
  /\bfree\b/i, /\bavailab/i, /\bvacan/i, /\bempty\b/i, /\bunoccupied\b/i, /\bspare\b/i,
  /\bsafe/i, /\bguarant/i, /\bassur/i, /\bconfirm/i, /\breserv/i, /\bbook/i,
  /\bmedicin/i, /\bdiagnos/i, /\btreat/i, /\btablet/i, /\bparacetamol/i,
  /खाली/, /उपलब्ध/, /मुफ़्त|मुफ्त/, /सुरक्षित/, /गारंटी/, /पक्का/, /बुक/, /दवा/, /इलाज/, /दवाई/,
  /khaali|khali\b/i, /surakshit/i, /dawai|dawa\b/i,
];

/** The claim words in a reply that ClearAir's facts don't use; empty means the wording keeps the facts' meaning. */
export function claimsNotInFacts(reply: string, facts: Facts): string[] {
  const source = JSON.stringify(facts);
  return CLAIMS.filter((w) => w.test(reply) && !w.test(source)).map((w) => w.source);
}

const plain = (s: string) => s.normalize("NFKC").replace(/\u093c/g, "");
/** Longest first, so "बहुत खराब" is never read as "खराब". */
const CATEGORIES = Object.values(AQI_NAMES).map(plain).sort((a, b) => b.length - a.length);
const categoryIn = (text: string) => CATEGORIES.find((c) => plain(text).includes(c)) ?? null;

/**
 * A Hindi trip answer must still say how bad the air is, the mask advice and,
 * for a later trip, the hour. True when the AI's wording left one out or changed it.
 */
export function dropsTripAdvice(reply: string, facts: Facts): boolean {
  const category = categoryIn(String(facts.air));
  if (!category || categoryIn(reply) !== category) return true;
  if ((facts.actions as string[]).some((a) => a.includes("N95")) && !numbersIn(reply).includes("95")) return true;
  const hour = facts.leave === "now" ? undefined : numbersIn(String(facts.leave))[0];
  return hour !== undefined && !numbersIn(reply).includes(hour);
}

export const mentionsHelpline = (reply: string) => numbersIn(reply).includes("14461");
