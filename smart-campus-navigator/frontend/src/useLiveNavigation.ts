import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';
import { distance, freshFix, gpsFix, matchingWalk, navigationProgress, usableFix } from './navigationMath';
import { deviceLocationProblem, locationErrorMessage, locationWaitMs, watchDeviceLocation } from './deviceLocation';
import type { GPSFix, Route, RoutingMode } from './types';

export type LiveStatus = 'idle' | 'locating' | 'routing' | 'navigating' | 'off-route' | 'weak-signal' | 'error' | 'arrived';
export function useLiveNavigation(destinationId: number,mode: RoutingMode,contextRevision: number, studentId = 1) {
  const [active,setActive]=useState(false);
  const [status,setStatus]=useState<LiveStatus>('idle');
  const [fix,setFix]=useState<GPSFix|null>(null);
  const [route,setRoute]=useState<Route|null>(null);
  const [message,setMessage]=useState('');
  const [voice,setVoice]=useState(false);
  const [tick,setTick]=useState(Date.now());
  const [retry,setRetry]=useState(0);
  const live=useRef({route:null as Route|null,fix:null as GPSFix|null,lastRequest:0,busy:false,offRouteCount:0,arrivalCount:0,sequence:0});
  const abort=useRef<AbortController|null>(null);
  const spoken=useRef('');
  const preferred = useRef<Route | null>(null);
  const refreshForConditions = useRef<(() => void) | null>(null);
  const previousRevision = useRef(contextRevision);
  const [planNotice, setPlanNotice] = useState('');
  const stop=useCallback(()=>{
    preferred.current = null; setPlanNotice('');
    setActive(false);setStatus('idle');setFix(null);setRoute(null);setMessage('');
    live.current.sequence++;live.current.route=null;abort.current?.abort();
    if('speechSynthesis' in window)window.speechSynthesis.cancel();
  },[]);
  const start=useCallback((walk?: Route)=>{
    preferred.current = walk ?? null; setPlanNotice('');
    const problem = deviceLocationProblem();
    if (problem) { setStatus('error'); setMessage(problem); return; }
    setMessage('Allow location access. Waiting for an accurate GPS fix…');setStatus('locating');setActive(true);setRetry(r=>r+1);
  },[]);

  useEffect(()=>{
    if(!active)return;
    let disposed=false;
    const session=++live.current.sequence;
    live.current={route:null,fix:null,lastRequest:0,busy:false,offRouteCount:0,arrivalCount:0,sequence:session};
    setRoute(null);setFix(null);setStatus('locating');
    spoken.current='';
    setPlanNotice('');
    const calculate=async(position: GPSFix)=>{
      const state=live.current;
      if(disposed||state.busy)return;
      state.busy=true;state.lastRequest=Date.now();
      setStatus('routing');setMessage(state.route?'Updating your walking route…':'Finding a mapped path from your GPS position…');
      abort.current?.abort();const controller=new AbortController();abort.current=controller;
      const timeout=setTimeout(()=>controller.abort(),15000);
      try{
        const plan = preferred.current;
        let result: Route, notice = '';
        if (plan && plan.route.at(-1)?.id === destinationId && plan.routingMode === mode) {
          const choices = await api.routeOptions(position, destinationId, mode, undefined, studentId, controller.signal);
          const match = matchingWalk(plan, choices, position);
          result = (match ?? choices[0]).route;
          notice = match ? 'Following your selected walk.' : 'From this GPS position, the current open route has changed.';
        } else {
          result = await api.liveRoute(position, destinationId, mode, controller.signal, studentId);
        }
        if(disposed||session!==live.current.sequence||abort.current!==controller)return;
        setPlanNotice(notice);
        state.route=result;state.offRouteCount=0;setRoute(result);
        if(!state.fix||!usableFix(state.fix)){
          setStatus('weak-signal');setMessage('Waiting for a fresh, accurate GPS position before resuming guidance.');
        }else if(navigationProgress(result,state.fix).offRoute){
          setStatus('off-route');setMessage('Your position changed while the route loaded. Checking a new mapped walking path…');
        }else{setStatus('navigating');setMessage('');}
      }catch(e){
        if(disposed||session!==live.current.sequence||abort.current!==controller)return;
        state.route=null;setRoute(null);setStatus('error');
        setMessage(controller.signal.aborted?'Route request timed out. Retrying when a fresh position is available.':(e as Error).message);
      }finally{clearTimeout(timeout);if(!disposed && abort.current===controller)state.busy=false;}
    };
    const pauseForLocation = (reason: string, position: GPSFix | null = null) => {
      const state = live.current;
      state.fix = null;
      state.offRouteCount = 0;
      state.arrivalCount = 0;
      setFix(position);
      setStatus('weak-signal');
      setMessage(reason);
    };
    refreshForConditions.current = () => {
      const state = live.current;
      if (state.arrivalCount >= 2) return;
      abort.current?.abort();
      abort.current = null;
      state.busy = false;
      state.route = null;
      state.lastRequest = 0;
      setRoute(null);
      if (state.fix && usableFix(state.fix)) void calculate(state.fix);
      else { setStatus('locating'); setMessage('Conditions changed. Waiting for a fresh GPS fix.'); }
    };
    // A pending browser permission prompt can outlast the native position timeout.
    const firstFixDeadline = window.setTimeout(() => {
      setMessage(locationErrorMessage(3)); setStatus('error'); setActive(false);
    }, locationWaitMs);
    const stopWatching = watchDeviceLocation(position=>{
      if(disposed)return;
      const next = gpsFix(position);
      if (freshFix(next)) window.clearTimeout(firstFixDeadline);
      setTick(Date.now());
      if(!usableFix(next)){
        const canPlot = freshFix(next);
        pauseForLocation(
          'Waiting for a fresh reading with accuracy within 40 m. Enable precise location or move outdoors for walking guidance.',
          canPlot ? next : null,
        );
        return;
      }
      const state=live.current,previous=state.fix;
      if(previous&&next.timestamp<=previous.timestamp)return;
      // Do not interpret a large transient GPS jump as walking progress.
      if(previous&&next.timestamp-previous.timestamp<10000&&distance(previous.coordinate,next.coordinate)>Math.max(60,(next.timestamp-previous.timestamp)/1000*8)){
        pauseForLocation('GPS jumped unexpectedly. Waiting for a stable position.');
        return;
      }
      state.fix=next;
      setFix(next);
      if(!state.route){if(!state.busy&&Date.now()-state.lastRequest>10000)void calculate(next);return;}
      if(state.busy)return;
      const progress=navigationProgress(state.route,next);
      state.offRouteCount=progress.offRoute?state.offRouteCount+1:0;
      state.arrivalCount=progress.arrived?state.arrivalCount+1:0;
      if(state.arrivalCount>=2){setStatus('arrived');setMessage('Mapped arrival point reached. Follow signs for the final entrance.');stopWatching();return;}
      if(progress.offRoute){
        setStatus('off-route');setMessage('You are away from the route. Checking a new mapped walking path…');
        if(state.offRouteCount>=2&&Date.now()-state.lastRequest>10000)void calculate(next);
      }else{setStatus('navigating');setMessage('');}
    },code=>{
      if(disposed)return;
      if(code===1){setStatus('error');setMessage(locationErrorMessage(code));setActive(false);}
      else pauseForLocation(locationErrorMessage(code));
    });
    const timer=setInterval(()=>setTick(Date.now()),1000);
    return ()=>{disposed=true;refreshForConditions.current=null;clearInterval(timer);window.clearTimeout(firstFixDeadline);stopWatching();abort.current?.abort();};
  },[active,destinationId,mode,retry,studentId]);

  useEffect(() => {
    if (previousRevision.current !== contextRevision) {
      previousRevision.current = contextRevision;
      refreshForConditions.current?.();
    }
  }, [contextRevision]);

  const fresh=fix&&usableFix(fix,tick);
  const stale=active&&fix&&tick-fix.timestamp>15000&&status!=='arrived';
  const progress=route&&fix&&fresh&&['navigating','off-route','arrived'].includes(status)?navigationProgress(route,fix):null;
  const effectiveStatus:LiveStatus=stale?'weak-signal':status;
  const effectiveMessage=stale?'Location has stopped updating. Guidance is paused until GPS returns. Keep this page open while walking.':message;
  useEffect(()=>{if((!voice||effectiveStatus!=='navigating')&&'speechSynthesis' in window)window.speechSynthesis.cancel();},[voice,effectiveStatus]);
  useEffect(()=>{
    if(!voice||!progress||effectiveStatus!=='navigating'||!('speechSynthesis' in window))return;
    const text=progress.distanceToTurn<25?progress.next.instruction:`In ${Math.round(progress.distanceToTurn/10)*10} metres, ${progress.next.instruction.toLowerCase()}`;
    const key=`${progress.next.instruction}:${progress.next.distanceFromStartMeters}:${progress.distanceToTurn<25?'now':'ahead'}`;
    if(spoken.current===key)return;spoken.current=key;
    window.speechSynthesis.cancel();window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
  },[voice,progress,effectiveStatus]);
  useEffect(()=>()=>{abort.current?.abort();if('speechSynthesis' in window)window.speechSynthesis.cancel();},[]);
  return {active,planNotice,status:effectiveStatus,fix,route,message:effectiveMessage,progress,voice,setVoice,start,stop,retry:()=>setRetry(r=>r+1)};
}
