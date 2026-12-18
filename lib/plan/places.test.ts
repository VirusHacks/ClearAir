import { expect, it } from "vitest";
import { catalogue, inPilot, searchPlaces, swapTrip } from "./places";
import { CP } from "./fixtures";

it("searches Delhi locally by punctuation-insensitive aliases and differentiates metro and landmark", () => {
  expect(searchPlaces(" C.P. ")[0].name).toBe("Connaught Place");
  expect(searchPlaces("india ga")[0].name).toBe("India Gate");
  expect(searchPlaces("JLN")[0].name).toBe("Jawaharlal Nehru Stadium");
  expect(searchPlaces("Mandi House").map(p => p.kind)).toEqual(["landmark","metro"]);
  expect(searchPlaces("Welcome").map(p=>p.name)).toEqual(["Welcome (Pink Line)","Welcome (Red Line)"]);
  expect(searchPlaces("xyz123")).toHaveLength(0);
  expect(searchPlaces(" ")).toHaveLength(catalogue.length);
});

it("excludes out-of-pilot stations and keeps distinct public IDs", () => {
  expect(searchPlaces("Adarsh Nagar")).toEqual([]);
  expect(catalogue.every(p=>inPilot(p.point))).toBe(true);
  expect(new Set(catalogue.map(p=>p.id)).size).toBe(catalogue.length);
  expect(catalogue.filter(p=>p.kind==="metro")).toHaveLength(38);
});

it("requires a new manual destination when reversing a private start and recalculates school on manual swaps", () => {
  const gate = {lat:28.613,lon:77.229};
  const trip={from:gate,to:CP,gps:true,mode:"walk" as const,leaveAt:null,purpose:"school" as const};
  expect(swapTrip(trip,gate)).toMatchObject({from:CP,to:null,gps:false,purpose:undefined});
  expect(swapTrip({...trip,gps:false},gate)).toMatchObject({from:CP,to:gate,purpose:"school"});
  expect(swapTrip({...trip,gps:false},CP).purpose).toBeUndefined();
});
