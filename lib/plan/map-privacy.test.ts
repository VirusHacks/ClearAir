import { expect, it } from "vitest";
import config from "../../next.config";

it("excludes both trip URL entry points from Next development request logs", () => {
  const logging = config.logging;
  const incoming = logging && logging.incomingRequests;
  const ignore = typeof incoming === "object" ? incoming.ignore : [];
  for (const path of ["/?from=a&to=b", "/api/trip?from=a&to=b", "/app?from=a&to=b", "/app/?mode=walk&from=a"]) {
    expect(ignore?.some((rule) => rule.test(path)), path).toBe(true);
  }
});
