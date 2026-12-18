import type { Metadata, Viewport } from "next";
import DelhiMap from "@/components/app/DelhiMap";
import { MAP_TEXT } from "@/lib/plan/copy";

export const metadata: Metadata = {
  title: "ClearAir — Delhi",
  description: "A 3D map of central Delhi built from OpenStreetMap: streets, buildings, metro, schools and offices.",
};

// The map handles pinch and drag itself, so page zoom stays off here only.
export const viewport: Viewport = {
  maximumScale: 1,
  themeColor: "#e8e3d8",
};

export default function AppPage() {
  return (
    <>
      <h1 className="sr-only">{MAP_TEXT.heading}</h1>
      <DelhiMap />
    </>
  );
}
