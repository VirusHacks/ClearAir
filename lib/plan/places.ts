import { DELHI_GEO_BOUNDS as bounds } from "../cities/delhi-bounds";
import type { Lang } from "../cold/copy";
import { DELHI, inBox } from "../live-data/city";
import type { GeoPoint } from "../../types/api";
import type { TripInput } from "../../store/plan-store";
import { planCopy } from "./copy";
import { LANDMARKS, PLACE_ALIASES } from "./catalogue";
import { DELHI_METRO } from "./metro";
import { placeNameHi, placeTitle } from "./place-names";

export function roundPoint({lat,lon}:GeoPoint): GeoPoint {
  return {lat: Math.round(lat*1000)/1000,lon:Math.round(lon*1000)/1000};
}
/** Inside the 3D trip map (central Delhi): what tapping that map and the street preview can show. */
export const inPilot = ({lat,lon}:GeoPoint) =>
  lat>=bounds.minLat && lat<=bounds.maxLat && lon>=bounds.minLon && lon<=bounds.maxLon;
/** Inside the area ClearAir plans trips for: all of Delhi. */
export const inDelhi = ({lat,lon}:GeoPoint) => inBox(DELHI.bbox,lat,lon);
export const same = (a?:GeoPoint|null,b?:GeoPoint|null) => !!a && !!b && a.lat===b.lat && a.lon===b.lon;

const aliases = PLACE_ALIASES;
/** Letters and digits in any script. Hindi is matched whichever way the dots are typed (ज़/ज, चाँद/चांद). */
const normalize=(s:string)=>s.toLowerCase().normalize("NFKC").replace(/\u093c/g,"").replace(/\u0901/g,"\u0902").replace(/[^\p{L}\p{M}\p{N}]/gu,"");
function entry(name:string,point:GeoPoint,kind:"landmark"|"metro"){
  return {id:kind+":"+name,name,point:roundPoint(point),kind,
    keys:[name,placeNameHi(name)??name,...(aliases[name]??[]),name+" "+kind,kind+" "+name,
      ...(kind==="metro"&&placeNameHi(name)?[placeNameHi(name)+" मेट्रो"]:[])].map(normalize)};
}
export const catalogue=[
  ...LANDMARKS.map(({name,point})=>entry(name,point,"landmark")),
  ...DELHI_METRO.filter(inDelhi).map(station=>entry(station.name,station,"metro"))
];
/** Shown before anything is typed: the landmarks and the central stations. */
export const suggestedPlaces=catalogue.filter(place=>inPilot(place.point));
export const publicPlaces=new Map(catalogue.map(place=>[place.id,place]));
export function pinName(point:GeoPoint,lang:Lang="en"){
  const place=catalogue.find(place=>same(point,place.point));
  return place ? placeTitle(place.name,lang) : planCopy(lang).PHONE.pin;
}

export function searchPlaces(value:string) {
  if(!value.trim()) return suggestedPlaces;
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
