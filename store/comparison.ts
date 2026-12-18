import { createStore } from "zustand/vanilla";
import type { TripAnswer, TripMode } from "../lib/plan/types";
import {same} from "../lib/plan/places";
import { departureSlider, fetchTrip, tripQuery, usePlanStore, type TripInput } from "./plan-store";

export type Change = {mode:TripMode;leaveAt?:never} | {leaveAt:string|null;mode?:never};
type Comparison = {
  status:"idle"|"loading"|"ready"|"error"|"expired";
  option:TripInput|null;
  answer:TripAnswer|null;
  compare(change:Change):Promise<void>;
  cancel():void;
  apply():boolean;
};

const expired=(trip:TripInput)=>trip.leaveAt!==null && !(Date.parse(trip.leaveAt)>Date.now());

// Scoped to one open comparison sheet. Neither the candidate nor its response
// enters the persisted store until the person explicitly applies the choice.
export function createComparison(){
  let controller:AbortController|null=null;
  let baseline:ReturnType<typeof usePlanStore.getState>|null=null;
  const idle={status:"idle" as const,option:null,answer:null};
  return createStore<Comparison>((set,get)=>({
    ...idle,
    cancel(){
      controller?.abort();
      baseline=null;
      set(idle);
    },
    async compare(change) {
      get().cancel();
      const base=usePlanStore.getState();
      if(!base.answer || base.status!=="ready") return;
      const option="mode" in change ? {...base.trip,mode:change.mode!} : {...base.trip,leaveAt:change.leaveAt};
      const query=tripQuery(option,base.fixture);
      if(!query || (option.mode===base.trip.mode && option.leaveAt===base.trip.leaveAt)) return;
      if(expired(option)) return set({status:"expired",option});
      const request=new AbortController();
      controller=request;
      baseline=base;
      set({status:"loading",option});
      try {
        const answer=await fetchTrip(query,request.signal);
        if(request.signal.aborted) return;
        if(usePlanStore.getState().answer!==base.answer) return get().cancel();
        if(expired(option)||answer.trip.leaveAdjusted) return set({status:"expired"});
        if(answer.trip.mode!==option.mode || !same(option.from,answer.trip.from) || !same(option.to,answer.trip.to) ||
          (option.leaveAt && Date.parse(answer.trip.leaveAt)!==Date.parse(option.leaveAt))) throw new Error("Different trip");
        set({status:"ready",answer});
      } catch {
        if(!request.signal.aborted) set({status:"error"});
      }
    },
    apply(){
      const {option,answer,status}=get();
      const active=usePlanStore.getState();
      if(!option || !answer || status!=="ready") return false;
      if(!baseline || active.trip!==baseline.trip || active.answer!==baseline.answer || active.fixture!==baseline.fixture){
        get().cancel();
        return false;
      }
      if(expired(option)){
        set({status:"expired",answer:null});
        return false;
      }
      usePlanStore.setState({trip:option,answer,slider:departureSlider(answer),expiredDeparture:false});
      get().cancel();
      return true;
    }
  }));
}
