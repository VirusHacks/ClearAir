import { readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { connection } from "next/server";
import type { LocationReview, ReviewsFile } from "@/lib/cold/shelter-locations";
import type { Suggestion } from "@/lib/cold/shelter-match";

/**
 * Development only: the shelter-pin review behind /dev/shelters. GET returns
 * the suggestions (data/shelter-location-suggestions.json) and the decisions
 * so far; POST records one decision in data/shelter-location-reviews.json,
 * which is committed, so every pin users see has a reviewer and a date.
 */
const SUGGESTIONS = join(process.cwd(), "data/shelter-location-suggestions.json");
const REVIEWS = join(process.cwd(), "data/shelter-location-reviews.json");
const notHere = () => Response.json({ error: "Not found" }, { status: 404 });
const headers = { "cache-control": "no-store" };

type SuggestionsFile = { generatedAt: string; report: string; suggestions: (Suggestion & { district: string })[]; unresolved: { nsid: number; name: string; reason: string }[] };

async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(file, "utf8")) as T;
  } catch {
    return fallback;
  }
}

export async function GET() {
  await connection();
  if (process.env.NODE_ENV !== "development") return notHere();
  const suggestions = await readJson<SuggestionsFile | null>(SUGGESTIONS, null);
  const reviews = await readJson<ReviewsFile>(REVIEWS, { about: "", reviews: {} });
  return Response.json({ suggestions, reviews: reviews.reviews }, { headers });
}

export async function POST(request: Request) {
  await connection();
  if (process.env.NODE_ENV !== "development") return notHere();
  const body = (await request.json().catch(() => null)) as { nsid?: unknown; decision?: unknown } | null;
  const nsid = typeof body?.nsid === "number" && Number.isInteger(body.nsid) ? body.nsid : null;
  const decision = body?.decision === "approved" || body?.decision === "rejected" || body?.decision === "undo" ? body.decision : null;
  if (nsid === null || !decision) return Response.json({ error: "Send nsid and decision (approved, rejected or undo)" }, { status: 400, headers });

  const file = await readJson<SuggestionsFile | null>(SUGGESTIONS, null);
  const s = file?.suggestions.find((x) => x.nsid === nsid);
  if (!s) return Response.json({ error: "No suggestion for that shelter" }, { status: 404, headers });

  const reviews = await readJson<ReviewsFile>(REVIEWS, { about: "", reviews: {} });
  if (decision === "undo") delete reviews.reviews[nsid];
  else {
    const review: LocationReview = { decision, point: s.point, method: s.method, decidedAt: new Date().toISOString().slice(0, 10), reason: s.reason };
    reviews.reviews[nsid] = review;
  }
  // Sorted, so the committed file diffs cleanly; written whole, then moved into place.
  reviews.reviews = Object.fromEntries(Object.entries(reviews.reviews).sort((a, b) => Number(a[0]) - Number(b[0])));
  await writeFile(REVIEWS + ".tmp", JSON.stringify(reviews, null, 1) + "\n");
  await rename(REVIEWS + ".tmp", REVIEWS);
  return Response.json({ reviews: reviews.reviews }, { headers });
}
