import { afterEach,beforeEach,expect,it,vi } from "vitest";
import { CP, LAJPAT, METRO, NOW, snapshot } from "../lib/plan/fixtures";
import { planTrip } from "../lib/plan/trip";
import { leaveLabel, nextDeparture } from "../lib/plan/copy";
import { usePlanStore,airView } from "./plan-store";
import { createComparison } from "./comparison";

const trip={from:LAJPAT,to:CP,mode:"walk" as const,leaveAt:null,gps:true,purpose:"school" as const};
const input={...trip,metro:METRO,snapshot:snapshot(),now:NOW};
const answer=planTrip(input);
const metro=planTrip({...input,mode:"metro"});
const active=()=>usePlanStore.getState();
beforeEach(()=>{
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  active().setTrip(trip);
  vi.stubGlobal("fetch",async()=>Response.json(answer));
  return active().load();
});
afterEach(()=>{vi.unstubAllGlobals();vi.useRealTimers()});

it("cancels without changing the plan and atomically applies the exact previewed mode and school answer",async()=>{
  const c=createComparison();
  vi.stubGlobal("fetch",async()=>Response.json(metro));
  const old=active().answer;
  await c.getState().compare({mode:"metro"});
  expect(c.getState().answer?.trip.mode).toBe("metro");
  c.getState().cancel();
  expect(active().trip).toMatchObject(trip);
  expect(active().answer).toBe(old);
  await c.getState().compare({mode:"metro"});
  const checked=c.getState().answer;
  expect(c.getState().apply()).toBe(true);
  expect(active().trip).toMatchObject({...trip,mode:"metro"});
  expect(active().answer).toBe(checked);
});

it("aborts a superseded comparison and ignores late answers, including after cancellation",async()=>{
  const c=createComparison();
  const slow=Promise.withResolvers<Response>();
  let signal:AbortSignal|undefined;
  vi.stubGlobal("fetch",vi.fn().mockImplementationOnce((_:string,init:RequestInit)=>{signal=init.signal!;return slow.promise}).mockResolvedValueOnce(Response.json(metro)));
  const first=c.getState().compare({mode:"bus"});
  await c.getState().compare({mode:"metro"});
  expect(signal?.aborted).toBe(true);
  slow.resolve(Response.json(planTrip({...input,mode:"bus"})));
  await first;
  expect(c.getState().answer?.trip.mode).toBe("metro");
  const last=Promise.withResolvers<Response>();
  vi.stubGlobal("fetch",()=>last.promise);
  const flight=c.getState().compare({mode:"bus"});
  c.getState().cancel();
  last.resolve(Response.json(planTrip({...input,mode:"bus"})));
  await flight;
  expect(c.getState().answer).toBeNull();
  expect(active().trip.mode).toBe("walk");
});

it("keeps a failed request separate from an explicit unavailable result and rejects a changed baseline",async()=>{
  const c=createComparison();
  const old=active().answer;
  vi.stubGlobal("fetch",async()=>Response.json({error:"unavailable"},{status:503}));
  await c.getState().compare({mode:"metro"});
  expect(c.getState().status).toBe("error");
  expect(active().answer).toBe(old);
  vi.stubGlobal("fetch",async()=>Response.json(planTrip({...input,mode:"metro",snapshot:null})));
  await c.getState().compare({mode:"metro"});
  expect(c.getState().status).toBe("ready");
  expect(c.getState().answer?.air.worst).toBeNull();
  active().setTrip({to:null});
  expect(c.getState().apply()).toBe(false);
});

it("handles IST rollover, prevents expired Apply and refreshes an expired plan for now",async()=>{
  const c=createComparison();
  const leaveAt=nextDeparture("00:15",NOW);
  expect(leaveAt).toBe("2026-12-19T18:45:00.000Z");
  expect(leaveLabel(leaveAt,NOW.toISOString())).toMatch(/tomorrow/);
  const later=planTrip({...input,leaveAt:new Date(leaveAt)});
  vi.stubGlobal("fetch",async()=>Response.json(later));
  await c.getState().compare({leaveAt});
  expect(c.getState().status).toBe("ready");
  vi.setSystemTime(new Date(Date.parse(leaveAt)+1000));
  expect(c.getState().apply()).toBe(false);
  expect(c.getState().status).toBe("expired");
  active().setTrip({leaveAt});
  active().expireDeparture();
  vi.stubGlobal("fetch",async()=>Response.json(answer));
  await active().load();
  expect(active().trip.leaveAt).toBeNull();
});

it("previews the applied forecast, even beyond the normal end of the timeline",async()=>{
  const c=createComparison();
  const leaveAt=nextDeparture("03:15",NOW);
  const later=planTrip({...input,leaveAt:new Date(leaveAt)});
  vi.stubGlobal("fetch",async()=>Response.json(later));
  await c.getState().compare({leaveAt});
  expect(c.getState().apply()).toBe(true);
  const view=airView(active().answer,active().slider);
  expect(view?.basis).toBe("forecast");
  expect(view?.worst).toEqual(later.air.worst);
  expect(active().trip.mode).toBe("walk");
});
