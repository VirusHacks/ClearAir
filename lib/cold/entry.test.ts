import {expect,it} from "vitest";
import {entryTab,findDistricts,weatherNotice,personalDistance} from "./entry";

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
