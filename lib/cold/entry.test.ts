import {expect,it} from "vitest";
import {entryTab,findDistricts,weatherNotice,personalDistance,overviewDistrict,mapSearch} from "./entry";

it("resumes a manual trip or prompts for a lost GPS origin, leaving empty visits at Start",()=>{
 expect(entryTab({from:null,to:null})).toBe("start");
 expect(entryTab({from:{},to:{}})).toBe("home");
 expect(entryTab({from:null,to:{},gps:true})).toBe("home");
});
it("only highlights affected districts with fresh data, most severe first",()=>{
 const levels=[{id:"a",cold:null},{id:"b",cold:{level:"cold-wave"}},{id:"c",cold:{level:"severe-cold-wave"}}] as const;
 expect(weatherNotice(levels,5)).toEqual(["c","b"]);
 expect(weatherNotice(levels,null)).toBeNull();
 expect(weatherNotice([{id:"d",cold:{level:"unknown"}}],0)).toBeNull();
 expect(weatherNotice([{id:"d",cold:{level:"cool"}}],0)).toEqual([]);
});
it("searches both scripts, treats hyphens as spaces, and supports empty results",()=>{
 expect(findDistricts(" south-east ")[0].id).toBe("south-east-delhi");
 expect(findDistricts("दक्षिण दिल्ली")[0].id).toBe("south-delhi");
 expect(findDistricts("xxyyzz")).toEqual([]);
 expect(findDistricts("")).toHaveLength(13);
});
it("never presents a district reference point as personal distance",()=>{
 expect(personalDistance("district",4.7,"en")).toBe("");
 expect(personalDistance("location",4.7,"en")).toContain("4.7 km");
});

const pins=[
 {id:"s-1",district:"south-delhi",name:"Saket Night Shelter",location:{lat:28.52,lon:77.21}},
 {id:"p-2",district:"new-delhi",name:"India Gate lawns",location:{lat:28.61,lon:77.23}},
];
it("finds districts first, then named places, and nothing for an empty query",()=>{
 expect(mapSearch("",pins)).toEqual([]);
 const south=mapSearch("south",pins);
 expect(south[0]).toMatchObject({kind:"district",id:"south-delhi"});
 expect(mapSearch("saket",pins)).toEqual([{kind:"place",id:"s-1",district:"south-delhi",name:"Saket Night Shelter"}]);
 expect(mapSearch("नई",pins)[0]).toMatchObject({kind:"district",id:"new-delhi"});
 expect(mapSearch("india gate",pins)[0]).toMatchObject({kind:"place",id:"p-2"});
 expect(mapSearch("delhi",pins).length).toBeLessThanOrEqual(8);
});

it("restores a selected district when returning to the map and ignores obsolete history ids", () => {
  expect(overviewDistrict("east-delhi")).toBe("east-delhi");
  expect(overviewDistrict("missing")).toBe("new-delhi");
  expect(overviewDistrict()).toBe("new-delhi");
});
