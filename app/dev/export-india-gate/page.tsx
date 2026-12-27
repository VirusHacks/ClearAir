import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { IndiaGateExporter } from "@/components/dev/IndiaGateExporter";

export const metadata: Metadata = { title: "Export India Gate GLB — ClearAir", robots: { index: false } };

/** Development only: flattens the India Gate district scene and exports it as .glb for Blender preview renders. */
export default function ExportIndiaGatePage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <IndiaGateExporter />;
}
