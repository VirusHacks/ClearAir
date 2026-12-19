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

it("excludes winter requests, whose query holds a point, from Next development request logs", () => {
  const incoming = config.logging && config.logging.incomingRequests;
  const ignore = typeof incoming === "object" ? incoming.ignore : [];
  for (const path of ["/api/winter?at=28.613,77.229", "/api/winter/city?fixture=cold-wave", "/api/winter/shelters"]) {
    expect(ignore?.some((rule) => rule.test(path)), path).toBe(true);
  }
});
