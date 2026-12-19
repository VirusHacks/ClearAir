/**
 * Builds an AppContext for a Lambda from its environment. A function only gets
 * the repositories whose table names are in its environment, matching the IAM
 * grants made in cloud/lib/app-stack.ts.
 */
import { AmazonLocationRoutingProvider } from "../domain/routing/amazon-location";
import { amazonTripRouter } from "../domain/routing/trip-route";
import { ZoneGraphRoutingProvider } from "../domain/routing/zone-graph";
import {
  DynamoAirRepo,
  DynamoAlertsRepo,
  DynamoCityRepo,
  DynamoIdempotencyRepo,
  DynamoPairingRepo,
  DynamoSafetyRepo,
  DynamoTripsRepo,
  DynamoUsersRepo,
} from "../repo/dynamo";
import { EventBridgePublisher, MemoryEventPublisher } from "../services/events";
import { SnsPushSender } from "../services/push";
import { s3Shelters } from "../repo/shelters";
import { SesMessenger } from "../services/messenger";
import { type AppContext, configFromEnv, defaultIds } from "../app/context";

import type { CityId } from "../../../lib/cities/registry";

/** One repository (and so one short-lived cache) per city; records are keyed by city id. */
function airRepos(table: string) {
  const repos = new Map<CityId, DynamoAirRepo>();
  return (city: CityId) => {
    let repo = repos.get(city);
    if (!repo) {
      repo = new DynamoAirRepo(table, city);
      repos.set(city, repo);
    }
    return repo;
  };
}

export function contextFromEnv(env: NodeJS.ProcessEnv = process.env): AppContext {
  const config = configFromEnv(env);
  const table = (name: string) => (env[name] && env[name]!.trim() ? env[name]!.trim() : null);
  const trips = table("TRIPS_TABLE");
  const alerts = table("ALERTS_TABLE");
  const users = table("USERS_TABLE");
  const idem = table("IDEMPOTENCY_TABLE");
  const pairing = table("PAIRING_TABLE");
  const air = table("AIR_TABLE");
  const bus = table("EVENT_BUS_NAME");
  const winter = table("WINTER_BUCKET");
  const safety = table("SAFETY_TABLE");
  const alertFrom = table("ALERT_FROM_EMAIL");
  const pushSender = config.push.sandboxArn || config.push.productionArn || config.push.fcmArn ? new SnsPushSender() : undefined;
  const usersRepo = users ? new DynamoUsersRepo(users) : undefined;
  const location = config.routing === "amazon-location" ? new AmazonLocationRoutingProvider() : null;
  return {
    config,
    city: new DynamoCityRepo(table("ZONES_TABLE"), table("SCENARIOS_TABLE"), env.BASELINE_PROVENANCE === "verified" ? "verified" : "demo"),
    air: air ? new DynamoAirRepo(air, "delhi") : undefined,
    airFor: air ? airRepos(air) : undefined,
    trips: trips ? new DynamoTripsRepo(trips) : undefined,
    alerts: alerts ? new DynamoAlertsRepo(alerts) : undefined,
    users: usersRepo,
    safety: safety ? new DynamoSafetyRepo(safety) : undefined,
    messenger: alertFrom ? new SesMessenger({ from: alertFrom, push: pushSender, users: usersRepo }) : undefined,
    idempotency: idem ? new DynamoIdempotencyRepo(idem) : undefined,
    pairing: pairing ? new DynamoPairingRepo(pairing) : undefined,
    events: bus ? new EventBridgePublisher(bus) : new MemoryEventPublisher(),
    routing: (city, aqi) => location ?? new ZoneGraphRoutingProvider(city, aqi),
    fallbackRouting: (city, aqi) => new ZoneGraphRoutingProvider(city, aqi),
    // One route per trip (no alternatives): ClearAir does not suggest street-by-street "cleaner routes".
    tripRouter: config.routing === "amazon-location" ? amazonTripRouter(new AmazonLocationRoutingProvider(undefined, 0)) : undefined,
    shelters: winter ? s3Shelters(winter) : undefined,
    push: pushSender,
    ...defaultIds,
  };
}
