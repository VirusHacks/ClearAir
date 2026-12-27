import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ShelterReview } from "@/components/dev/ShelterReview";

export const metadata: Metadata = { title: "Shelter pins to review — ClearAir", robots: { index: false } };

/** Development only: approve or reject suggested pins for DUSIB shelters (npm run shelters:suggest). */
export default function ShelterReviewPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <ShelterReview />;
}
