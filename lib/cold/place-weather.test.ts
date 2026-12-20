import { expect,it } from "vitest";
import { cityVisibility, placeWeather } from "./place-weather";
import { winterFixture } from "./dev-fixture";
import { landmarks } from "./city-places";

it("keeps city visibility separate from district temperatures and drops expired data",()=>{
  const now = new Date("2026-12-20T06:15:00Z");
  const demo = winterFixture({fixture:"cold-wave"},"development",now);
  if (!demo || !("snapshot" in demo)) throw Error("Missing demo");
  const {snapshot} = demo;
  const park = landmarks.find(p=>p.name==="Lodhi Garden")!;
  expect(placeWeather(park,snapshot,now)).toMatchObject({temp:6, feels:3, low:3});
  expect(placeWeather({...park,district:"outside"},snapshot,now).temp).toBeNull();
  const later = new Date(now.getTime()+86400000);
  expect(placeWeather(park,snapshot,later)).toMatchObject({temp:null, feels:null, low:null});
  expect(placeWeather(park,snapshot,later).air.aqi).toBeNull();
  expect(cityVisibility(snapshot,later)).toBeNull();
  expect(cityVisibility(null,now)).toBeNull();
});
