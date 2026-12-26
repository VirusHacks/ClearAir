import {winterCopy,type Lang} from "./copy";
import {DISTRICTS} from "./districts";
import type {ColdLevel} from "./level";

/** Only a deliberate trip request should displace the city map on launch. */
export function entryTab(task: string | null, hasTripLink: boolean): "home" | "shelter" | "me" | "explore" {
  switch (task) {
    case "trip": return "home";
    case "shelter": return "shelter";
    case "settings": return "me";
    case "map": return "explore";
    default: return hasTripLink ? "home" : "explore";
  }
}

type Forecast = {id:string;cold:{level:ColdLevel}|null};
// null means no usable evidence. An empty array means no warning in the available data.
export function weatherNotice(rows: readonly Forecast[],age:number|null){
 if(age===null || !rows.some(d=>d.cold && d.cold.level!=="unknown")) return null;
 return ["severe-cold-wave","cold-wave"].flatMap(level=>rows.filter(d=>d.cold?.level===level).map(d=>d.id));
}

const words=(name:string)=>name.trim().toLowerCase().split(/[-\s]+/).filter(Boolean);
const hindi=winterCopy("hi");
// Every typed word must start a word of the name, so "दक्षिण" finds "दक्षिणी" (Hindi inflects) and
// "south delhi" lists South Delhi before South East Delhi.
export function findDistricts(query:string){
 const terms=words(query);
 if(!terms.length) return [...DISTRICTS];
 const names=(d:(typeof DISTRICTS)[number])=>[d.name,hindi.districtName(d)].map(words);
 const hit=(name:string[])=>terms.every(t=>name.some(w=>w.startsWith(t)));
 const size=(d:(typeof DISTRICTS)[number])=>Math.min(...names(d).filter(hit).map(n=>n.length));
 return DISTRICTS.filter(d=>names(d).some(hit)).sort((a,b)=>size(a)-size(b));
}

/** Distance only means something from a point: the person's location or a named place, not a district's centre. */
export function personalDistance(kind:"location"|"district"|"place",distance:number,lang:Lang){
 return kind==="district"?"":winterCopy(lang).km(distance)+" · ";
}

export type MapResult = {kind:"district";id:string} | {kind:"place";id:string;district:string;name:string};
/** The map's one search: matching districts first, then named shelters and public places, at most `limit`. */
export function mapSearch(query:string,pins:readonly {id:string;district:string;name:string}[],limit=8):MapResult[]{
 const terms=words(query);
 if(!terms.length) return [];
 const districts=findDistricts(query).map(d=>({kind:"district" as const,id:d.id}));
 const places=pins.filter(p=>{const name=words(p.name);return terms.every(t=>name.some(w=>w.startsWith(t)));})
  .map(({id,district,name})=>({kind:"place" as const,id,district,name}));
 return [...districts,...places].slice(0,limit);
}

/** Old history entries may reference a district no longer in the overview. */
export function overviewDistrict(id?: string) {
  return DISTRICTS.find((d) => d.id === id)?.id ?? "new-delhi";
}
