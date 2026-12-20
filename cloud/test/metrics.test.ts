import { expect, it, vi } from "vitest";
import { metric } from "../functions/shared/log";

it("writes a single top-level CloudWatch metric even with Lambda JSON logging", () => {
  vi.stubEnv("METRICS_DISABLED", "0");
  vi.stubEnv("SERVICE_NAME", "clearair-air-ingest");
  const output = vi.spyOn(process.stdout, "write").mockReturnValue(true);
  try {
    metric("IngestSuccess");
    expect(output).toHaveBeenCalledTimes(1);
    const line = String(output.mock.calls[0][0]);
    expect(line.endsWith("\n")).toBe(true);
    expect(JSON.parse(line)).toMatchObject({
      Service: "clearair-air-ingest", IngestSuccess: 1,
      _aws: { CloudWatchMetrics: [{ Dimensions: [["Service"]], Metrics: [{ Name: "IngestSuccess", Unit: "Count" }] }] },
    });
  } finally {
    output.mockRestore();
    vi.unstubAllEnvs();
  }
});
