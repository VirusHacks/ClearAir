/**
 * The development-only switch `/api/trip?…&fixture=very-poor` (or clean, poor,
 * very-poor-fog): answers from a fixture in lib/plan/fixtures.ts so the map
 * can be checked at air the live feed does not have today. Refused unless
 * NODE_ENV is "development", so a production build can never serve it; the
 * AWS /v1/trip does not know the parameter at all. Answers are labelled as
 * test data.
 */
import type { LiveSnapshot } from "../../types/live";
import { TEST_DATA_LABEL } from "./copy";
import { DEV_FIXTURES, type DevFixture, fixtureSnapshot } from "./fixtures";

export { DEV_FIXTURES, fixtureSnapshot };

export type DevFixtureResult = { snapshot: LiveSnapshot; test: { fixture: DevFixture; label: string } } | { error: string };

export function devFixture(query: Readonly<Record<string, string | undefined>>, nodeEnv: string | undefined, now: Date): DevFixtureResult | null {
  const name = query.fixture;
  if (name === undefined) return null;
  if (nodeEnv !== "development") return { error: "fixture is available only in development" };
  if (!(DEV_FIXTURES as readonly string[]).includes(name)) return { error: `fixture must be one of ${DEV_FIXTURES.join(", ")}` };
  const fixture = name as DevFixture;
  return { snapshot: fixtureSnapshot(fixture, now), test: { fixture, label: TEST_DATA_LABEL } };
}
