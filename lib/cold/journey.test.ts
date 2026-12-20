import { expect, it } from "vitest";
import { nearby, departure, distanceLabel, relativeDirection, discoveryRows } from "./journey";
import type { CityPin } from "./city-places";
const point = {lat:28.61,lon:77.22};
const pins = [0.02,0.001,0.003].map((d,i)=>({name:"Place "+i,id:String(i),district:String(i),location:{...point,lat:point.lat+d}}));
it("ranks across boundaries and changes with camera movement",()=>{
  expect(nearby(point,pins)[0].spot.id).toBe("1");
  expect(nearby(pins[0].location,pins)[0].spot.id).toBe("0");
  expect(distanceLabel(1250)).toBe("1.3 km");
});
it("keeps shelters and landmarks distinct even at the same site",()=>{
  const items=nearby(point,[pins[0],{...pins[0],id:"s",shelter:{} as CityPin["shelter"]}]);
  expect(items).toHaveLength(2);
});
it("only signals a scheduled departure close to its time",()=>{
  const now=Date.now();
  expect(departure(null,now)).toBeNull();
  expect(departure(new Date(now+3600000).toISOString(),now)).toBeNull();
  expect(departure(new Date(now+260000).toISOString(),now)).toBe(5);
  expect(departure(new Date(now-20000).toISOString(),now)).toBe(0);
  expect(departure(new Date(now-120000).toISOString(),now)).toBeNull();
});
it("rotates the same eastward place from right to ahead and through north", () => {
  const [east] = nearby(point,[{...pins[0],location:{...point,lon:point.lon+.005}}]);
  expect(relativeDirection(east.bearing,0,"en")).toBe("right");
  expect(relativeDirection(east.bearing,90,"en")).toBe("ahead");
  expect(relativeDirection(-179,179,"en")).toBe("ahead");
  expect(relativeDirection(0,90,"en")).toBe("left");
});
it("surfaces parks and distinct outings without reserving a slot for a shelter", () => {
  const spots: CityPin[] = (["metro","metro","landmark","culture","park"] as const).map((kind,i) => ({
    ...pins[0], id: String(i), name: String(i), kind, location: {...point, lat:point.lat+.001*(i+1)}
  }));
  const rows = nearby(point,[...spots,{...pins[1],id:"s",shelter:{} as CityPin["shelter"]}]);
  expect(discoveryRows(rows,"explore").slice(0,3).map(r=>r.spot.kind)).toEqual(["metro","landmark","park"]);
  expect(discoveryRows(rows,"shelters").map(r=>r.spot.id)).toEqual(["s"]);
  expect(discoveryRows(rows,"transit")).toHaveLength(2);
  expect(discoveryRows(rows,"sights")).toHaveLength(2);
});
