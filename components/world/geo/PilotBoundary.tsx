import { Line } from "@react-three/drei";
import { useMemo } from "react";
import { DELHI_WORLD } from "@/lib/cities/delhi-bounds";
import type { GeoAssets } from "./assets";
import { groundY } from "./geo";
import { useGeoPack } from "@/store/geo-pack";

/** Follow terrain along the same pilot rectangle used by the local picker. */
export function PilotBoundary({assets}:{assets:GeoAssets}){
  const central = useGeoPack((s) => s.pack === "central");
  const points=useMemo(()=>{
    const {minX:x0,maxX:x1,minZ:z0,maxZ:z1}=DELHI_WORLD;
    const corners=[[x0,z0],[x1,z0],[x1,z1],[x0,z1],[x0,z0]];
    const path:[number,number,number][]=[];
    for(let side=0;side<4;side++){
      for(let i=0;i<=64;i++){
        const t=i/64;
        const x=corners[side][0]*(1-t)+corners[side+1][0]*t;
        const z=corners[side][1]*(1-t)+corners[side+1][1]*t;
        path.push([x,groundY(assets.terrain,x,z)+1,z]);
      }
    }
    return path;
  },[assets]);
  if (!central) return null;
  return <Line points={points} color="#102631" dashed dashSize={18} gapSize={9} lineWidth={2.5} transparent depthTest={false} renderOrder={29} toneMapped={false}/>;
}
