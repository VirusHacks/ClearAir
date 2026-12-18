import { describe, expect, it } from "vitest";
import { CP, LAJPAT, METRO, NOW, snapshot } from "./fixtures";
import { planTrip } from "./trip";
import { shareText } from "./share";

const gate = { lat: 28.613, lon: 77.229 };
const plan = (extra: Partial<Parameters<typeof planTrip>[0]> = {}) =>
  planTrip({ from: gate, to: CP, mode: "metro", leaveAt: null, metro: METRO, snapshot: snapshot(), now: NOW, ...extra });

describe("share preview", () => {
  it("summarises the trip with its time, basis, age and evidence, and nothing private", () => {
    const text = shareText(plan(), { from: gate, to: CP, gps: false });
    expect(text).toContain("India Gate → Connaught Place · Metro · Leave now");
    expect(text).toMatch(/IST/);
    expect(text).toMatch(/stations|Stations/);
    expect(text).toMatch(/evidence/i);
    expect(text).toMatch(/forecast/);
    expect(text).not.toMatch(/\d+\.\d{3}/);
    expect(text).not.toMatch(/https?:|localhost|from=|to=/);
  });

  it("never names a device location or a private pin", () => {
    const text = shareText(plan({ from: LAJPAT }), { from: LAJPAT, to: CP, gps: true });
    expect(text).not.toMatch(/My location|Map pin|28\.|77\./);
    expect(text).toContain("A start in central Delhi → Connaught Place");
  });

  it("does not reveal where a saved place is, even when it sits on a public landmark", () => {
    const text = shareText(plan(), { from: gate, to: CP, gps: false, saved: [CP] });
    expect(text).not.toContain("Connaught Place");
    expect(text).toContain("India Gate → A place in central Delhi");
  });

  it("keeps school-hours guidance separate from the trip and says it is not an official notice", () => {
    const text = shareText(plan({ purpose: "school" }), { from: gate, to: CP, gps: false });
    const [trip, school] = [text.indexOf("On the way"), text.indexOf("At school")];
    expect(trip).toBeGreaterThan(-1);
    expect(school).toBeGreaterThan(-1);
    expect(text).toMatch(/not an official/i);
  });

  it("says plainly when there is no reliable reading, without advice", () => {
    const text = shareText(plan({ snapshot: null }), { from: gate, to: CP, gps: false });
    expect(text).toContain("No reliable reading");
    expect(text).not.toMatch(/Mask on/);
  });
});
