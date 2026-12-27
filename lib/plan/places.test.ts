import { expect, it } from "vitest";
import { catalogue, inDelhi, pinName, suggestedPlaces, searchPlaces, swapTrip } from "./places";
import { CP } from "./fixtures";

it("searches Delhi locally by punctuation-insensitive aliases and differentiates metro and landmark", () => {
  expect(searchPlaces(" C.P. ")[0].name).toBe("Connaught Place");
  expect(searchPlaces("india ga")[0].name).toBe("India Gate");
  expect(searchPlaces("JLN")[0].name).toBe("Jawaharlal Nehru Stadium");
  expect(searchPlaces("Mandi House").map(p => p.kind)).toEqual(["landmark","metro"]);
  expect(searchPlaces("Welcome").map(p=>p.name)).toEqual(["Welcome (Pink Line)","Welcome (Red Line)"]);
  expect(searchPlaces("xyz123")).toHaveLength(0);
  expect(searchPlaces(" ")).toEqual(suggestedPlaces);
  expect(suggestedPlaces.filter(p=>p.kind==="metro")).toHaveLength(38);
});

it("covers all of Delhi, not just the central map, with distinct public IDs", () => {
  for (const name of ["Adarsh Nagar","Saket","Hauz Khas","Rohini West"]) expect(searchPlaces(name)[0]?.name).toContain(name);
  expect(searchPlaces("Dwarka").length).toBeGreaterThan(3);
  expect(searchPlaces("AIIMS")[0].name).toBe("A.I.I.M.S.");
  expect(catalogue.every(p=>inDelhi(p.point))).toBe(true);
  expect(new Set(catalogue.map(p=>p.id)).size).toBe(catalogue.length);
});

it("requires a new manual destination when reversing a private start and recalculates school on manual swaps", () => {
  const gate = {lat:28.613,lon:77.229};
  const trip={from:gate,to:CP,gps:true,mode:"walk" as const,leaveAt:null,purpose:"school" as const};
  expect(swapTrip(trip,gate)).toMatchObject({from:CP,to:null,gps:false,purpose:undefined});
  expect(swapTrip({...trip,gps:false},gate)).toMatchObject({from:CP,to:gate,purpose:"school"});
  expect(swapTrip({...trip,gps:false},CP).purpose).toBeUndefined();
});

it("finds places typed in Hindi, however the dots are typed, and names them in Hindi", () => {
  expect(searchPlaces("कनॉट")[0].name).toBe("Connaught Place");
  expect(searchPlaces("राजीव चौक")[0].name).toBe("Rajiv Chowk");
  expect(searchPlaces("चांदनी चौक")[0].name).toBe("Chandni Chowk");
  expect(searchPlaces("आजादपुर")[0].name).toContain("Azadpur");
  expect(searchPlaces("द्वारका").length).toBeGreaterThan(3);
  expect(pinName(CP,"hi")).toBe("कनॉट प्लेस");
  expect(pinName({lat:28.5,lon:77},"hi")).toBe("नक्शे का पिन");
});
