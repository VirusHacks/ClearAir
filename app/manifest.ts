import type { MetadataRoute } from "next";
import { PHONE } from "@/lib/plan/copy";

// Installable from the browser. No offline cache: trip answers must never be served stale.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: PHONE.title,
    short_name: PHONE.brand,
    description: PHONE.description,
    start_url: "/app",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#07151f",
    theme_color: "#07151f",
    categories: ["weather", "travel", "health"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
