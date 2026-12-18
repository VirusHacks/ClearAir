import { DELHI_GEO_BOUNDS as bounds } from "../cities/delhi-bounds";
import type { GeoPoint } from "../../types/api";
import type { TripInput } from "../../store/plan-store";
import { LANDMARK_NAMES, PHONE } from "./copy";
import { DELHI_METRO } from "./metro";

export function roundPoint({lat,lon}:GeoPoint): GeoPoint {
  return {lat: Math.round(lat*1000)/1000,lon:Math.round(lon*1000)/1000};
}
export const inPilot = ({lat,lon}:GeoPoint) =>
  lat>=bounds.minLat && lat<=bounds.maxLat && lon>=bounds.minLon && lon<=bounds.maxLon;
export const same = (a?:GeoPoint|null,b?:GeoPoint|null) => !!a && !!b && a.lat===b.lat && a.lon===b.lon;

const aliases:Record<string,string[]> = {
  "Connaught Place":["CP","Connaught Circus"],
  "India Gate":["India Gate Memorial"],
  "Lodhi Garden":["Lodi Garden","Lodhi Gardens"],
  "Rajiv Chowk":["CP metro","Connaught Place metro"],
  "Jawaharlal Nehru Stadium":["JLN Stadium"],
  "New Delhi":["NDLS"], "Lal Quila":["Red Fort","Lal Qila"],
  "Barakhambha Road":["Barakhamba Road"],
  "Ramakrishna Ashram Marg":["RK Ashram Marg"],
  "Supreme Court":["Pragati Maidan"],
  "Sarai Kale Khan - Nizamuddin":["Hazrat Nizamuddin","NZM"],
};
const normalize=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]/g,"");
function entry(name:string,point:GeoPoint,kind:"landmark"|"metro"){
  return {id:kind+":"+name,name,point:roundPoint(point),kind,
    keys:[name,...(aliases[name]??[]),name+" "+kind,kind+" "+name].map(normalize)};
}
export const catalogue=[
  ...[[28.632,77.219],[28.613,77.229],[28.629,77.241],[28.625,77.234],
      [28.6,77.227],[28.593,77.219],[28.645,77.189],[28.656,77.23]]
    .map(([lat,lon],i)=>entry(LANDMARK_NAMES[i],{lat,lon},"landmark")),
  ...DELHI_METRO.filter(inPilot).map(station=>entry(station.name,station,"metro"))
];
export const publicPlaces=new Map(catalogue.map(place=>[place.id,place]));
export const pinName=(point:GeoPoint)=>catalogue.find(place=>same(point,place.point))?.name ?? PHONE.pin;

export function searchPlaces(value:string) {
  if(!value.trim()) return catalogue;
  const q=normalize(value);
  if(!q) return [];
  return catalogue.map(place=>({place,score:Math.min(...place.keys.map(key=>
    key===q ? 0 : key.startsWith(q) ? 1 : key.includes(q) ? 2 : 3))}))
    .filter(row=>row.score<3).sort((a,b)=>a.score-b.score).map(row=>row.place);
}

// GPS may only ever be a start. Drop it before forming any new trip or save.
export function swapTrip(trip:TripInput, school?:GeoPoint):TripInput {
  const to=trip.gps ? null : trip.from;
  return {...trip,from:trip.to,to,gps:false,purpose:same(to,school)?"school":undefined};
}
