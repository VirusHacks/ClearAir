import {winterCopy,type Lang} from "./copy";
import {DISTRICTS} from "./districts";
import type {ColdLevel} from "./level";

export function entryTab(trip:{from:object|null;to:object|null;gps?:boolean}){
  return trip.to && (trip.from || trip.gps) ? "home" : "start";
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

export function personalDistance(kind:"location"|"district",distance:number,lang:Lang){
 return kind==="location"?winterCopy(lang).km(distance)+" · ":"";
}
