import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {JSDOM} from 'jsdom';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
const require=createRequire(import.meta.url);
const {distance,projectOnRoute,usableFix,navigationProgress}=require('../.test-dist/navigationMath.cjs');
const {useLiveNavigation}=require('../.test-dist/useLiveNavigation.cjs');
const {api}=require('../.test-dist/api.cjs');
const start=[15.392,73.88],end=[15.393,73.88];
function route(){return {coordinates:[start,end],mappedDistanceMeters:distance(start,end),totalDistanceMeters:distance(start,end),startAccessDistanceMeters:0,destinationAccessDistanceMeters:0,estimatedTimeMinutes:1.5,steps:[{maneuver:'DEPART',instruction:'Head north',distanceFromStartMeters:0,distanceMeters:111},{maneuver:'ARRIVE',instruction:'Reach the arrival point',distanceFromStartMeters:111,distanceMeters:0}],wayIds:[1]};}
function fix(coordinate=start,accuracy=5,timestamp=Date.now()){return {coordinate,accuracy,timestamp,heading:null,speed:1};}

test('progress follows bends, not a straight shortcut',()=>{
  const r=projectOnRoute([15.3925,73.881],[[15.392,73.88],[15.392,73.881],[15.393,73.881]]);
  assert.ok(r.offRouteMeters<.1);assert.ok(r.alongMeters>150);assert.ok(r.remainingMeters>50&&r.remainingMeters<60);
});
test('poor, stale and invalid GPS fixes are unusable',()=>{
  assert.equal(usableFix(fix(start,300)),false);assert.equal(usableFix(fix(start,5,Date.now()-20000)),false);
  assert.equal(usableFix(fix([NaN,73.88])),false);assert.equal(usableFix(fix()),true);
});
test('arrival requires proximity to actual endpoint and accurate GPS',()=>{
  assert.equal(navigationProgress(route(),fix(end)).arrived,true);
  assert.equal(navigationProgress(route(),fix(end,35)).arrived,false);
  assert.equal(navigationProgress(route(),fix([15.393,73.8807])).arrived,false);
  assert.equal(navigationProgress(route(),fix(start)).arrived,false);
});
test('off-route threshold accounts for position accuracy',()=>{
  assert.equal(navigationProgress(route(),fix([15.3925,73.8806])).offRoute,true);
  assert.equal(navigationProgress(route(),fix([15.3925,73.8801],20)).offRoute,false);
});

test('turn remains visible immediately before and just after the junction',()=>{
  const r=route();
  r.steps.splice(1,0,{maneuver:'RIGHT',instruction:'Turn right',distanceFromStartMeters:55,distanceMeters:56});
  for(const metres of [48,54,57]) {
    const p=navigationProgress(r,fix([start[0]+metres/111195,start[1]]));
    assert.equal(p.next.maneuver,'RIGHT');
  }
  assert.equal(navigationProgress(r,fix([start[0]+65/111195,start[1]])).next.maneuver,'ARRIVE');
});

async function harness(){
  const dom=new JSDOM('<div id="root"></div>',{url:'https://localhost/'});
  globalThis.window=dom.window;globalThis.document=dom.window.document;
  Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true});
  globalThis.IS_REACT_ACT_ENVIRONMENT=true;Object.defineProperty(window,'isSecureContext',{value:true,configurable:true});
  let success,error,watchCount=0,clearCount=0,value;
  navigator.geolocation={watchPosition(s,e,options){success=s;error=e;watchCount++;assert.equal(options.enableHighAccuracy,true);return watchCount;},clearWatch(){clearCount++;}};
  function Probe({destination=5,revision=0}){value=useLiveNavigation(destination,'SHORTEST',revision);return null;}
  const root=createRoot(document.getElementById('root'));
  await act(async()=>root.render(React.createElement(Probe)));
  return {get current(){return value;},get watches(){return watchCount;},get cleared(){return clearCount;},
    async start(walk){await act(async()=>value.start(walk));},async stop(){await act(async()=>value.stop());},
    async emit(coordinate=start,accuracy=5,timestamp=Date.now()){await act(async()=>{success({coords:{latitude:coordinate[0],longitude:coordinate[1],accuracy,heading:null,speed:1},timestamp});await Promise.resolve();});},
    async fail(code){await act(async()=>error({code}));},async destination(id){await act(async()=>root.render(React.createElement(Probe,{destination:id})));},
    async conditions(revision){await act(async()=>root.render(React.createElement(Probe,{revision})));},
    async close(){await act(async()=>root.unmount());dom.window.close();}};
}
test('permission is requested only by Start and denied permission is explained',async()=>{
  const h=await harness();try{assert.equal(h.watches,0);await h.start();assert.equal(h.watches,1);await h.fail(1);assert.equal(h.current.active,false);assert.match(h.current.message,/permission was denied/);assert.ok(h.cleared>0);}finally{await h.close();}
});
test('GPS route uses device coordinates, ignores weak accuracy and cleans up on Stop',async()=>{
  let calls=[];api.liveRoute=async(...args)=>{calls.push(args);return route();};
  const h=await harness();try{await h.start();await h.emit(start,100);assert.equal(calls.length,0);assert.equal(h.current.status,'weak-signal');await h.emit();assert.equal(calls.length,1);assert.deepEqual(calls[0][0].coordinate,start);assert.equal(h.current.status,'navigating');await h.stop();assert.equal(h.current.route,null);assert.ok(h.cleared>0);}finally{await h.close();}
});
test('late routing response cannot resurrect navigation after Stop',async()=>{
  let resolve;api.liveRoute=()=>new Promise(r=>resolve=r);
  const h=await harness();try{await h.start();await h.emit();await h.stop();await act(async()=>resolve(route()));assert.equal(h.current.route,null);assert.equal(h.current.status,'idle');}finally{await h.close();}
});

test('a completed request cannot resume guidance after GPS quality deteriorates',async()=>{
  let resolve;api.liveRoute=()=>new Promise(r=>resolve=r);
  const h=await harness();try{await h.start();await h.emit();await h.emit(start,100);await act(async()=>resolve(route()));assert.equal(h.current.status,'weak-signal');assert.equal(h.current.progress,null);}finally{await h.close();}
});

test('a GPS timeout during a route request pauses guidance until a fresh fix', async () => {
  let resolveRoute;
  api.liveRoute = () => new Promise(resolve => { resolveRoute = resolve; });
  const h = await harness();
  try {
    await h.start();
    await h.emit(start, 5, Date.now() - 1000);
    await h.fail(3);
    await act(async () => resolveRoute(route()));
    assert.equal(h.current.status, 'weak-signal');
    assert.equal(h.current.progress, null);

    await h.emit();
    assert.equal(h.current.status, 'navigating');
  } finally {
    await h.close();
  }
});

test('a GPS interruption resets the arrival confirmation', async () => {
  api.liveRoute = async () => route();
  const realNow = Date.now;
  let time = realNow();
  Date.now = () => time;
  const h = await harness();
  try {
    await h.start();
    await h.emit();
    time += 15000;
    await h.emit(end, 5, time);

    await h.fail(2);
    time += 1000;
    await h.emit(end, 5, time);
    assert.equal(h.current.status, 'navigating');

    time += 1000;
    await h.emit(end, 5, time);
    assert.equal(h.current.status, 'arrived');
  } finally {
    await h.close();
    Date.now = realNow;
  }
});

test('a delayed route does not give turn guidance from an outdated start position',async()=>{
  let resolve;api.liveRoute=()=>new Promise(r=>resolve=r);const realNow=Date.now;let time=realNow();Date.now=()=>time;
  const h=await harness();try{await h.start();await h.emit();time+=11000;await h.emit([15.3924,73.8806],5,time);await act(async()=>resolve(route()));assert.equal(h.current.status,'off-route');assert.equal(h.current.progress.offRoute,true);}finally{await h.close();Date.now=realNow;}
});
test('changing destination cancels old route request and clears old geometry',async()=>{
  let resolve,signal;api.liveRoute=(_p,_id,_m,s)=>{signal=s;return new Promise(r=>resolve=r);};
  const h=await harness();try{await h.start();await h.emit();await h.destination(6);assert.equal(signal.aborted,true);await act(async()=>resolve(route()));assert.equal(h.current.route,null);assert.equal(h.current.status,'locating');}finally{await h.close();}
});
test('rerouting needs consecutive off-route fixes and is throttled',async()=>{
  let calls=0;api.liveRoute=async()=>{calls++;return route();};const realNow=Date.now;let time=realNow();Date.now=()=>time;
  const h=await harness();try{await h.start();await h.emit();time+=11000;await h.emit([15.3924,73.8806],5,time);assert.equal(calls,1);time+=1000;await h.emit([15.3924,73.8806],5,time);assert.equal(calls,2);}finally{await h.close();Date.now=realNow;}
});
test('arrival needs two good fixes and stops location watch',async()=>{
  api.liveRoute=async()=>route();const realNow=Date.now;let time=realNow();Date.now=()=>time;
  const h=await harness();try{await h.start();await h.emit();time+=15000;await h.emit(end,5,time);assert.notEqual(h.current.status,'arrived');time+=1000;await h.emit(end,5,time);assert.equal(h.current.status,'arrived');assert.ok(h.cleared>0);}finally{await h.close();Date.now=realNow;}
});
test('insecure phone URLs do not request location',async()=>{
  const h=await harness();try{Object.defineProperty(window,'isSecureContext',{value:false});await h.start();assert.equal(h.watches,0);assert.match(h.current.message,/HTTPS/);}finally{await h.close();}
});

test('GPS keeps a chosen alternative when it appears second in the replanned options', async () => {
  const h = await harness();
  try {
    const selected = {...route(), route:[{id:1},{id:5}], routingMode:'SHORTEST'};
    const detour = {...selected, coordinates:[start, [15.392,73.8812], [15.393,73.8812], end]};
    api.routeOptions = async () => [{id:'detour',label:'Road',route:detour}, {id:'chosen',label:'Passage',route:selected}];
    await h.start(selected);
    await h.emit();
    assert.deepEqual(h.current.route.coordinates, selected.coordinates);
    assert.match(h.current.planNotice, /selected walk/);
  } finally { await h.close(); }
});

test('GPS uses a newly open route and explains when the selected passage is unavailable', async () => {
  const h = await harness();
  try {
    const selected = {...route(), route:[{id:1},{id:5}], routingMode:'SHORTEST'};
    const detour = {...selected, coordinates:[start, [15.392,73.8812], [15.393,73.8812], end]};
    api.routeOptions = async () => [{id:'road',label:'Road',route:detour}];
    await h.start(selected);
    await h.emit();
    assert.deepEqual(h.current.route.coordinates, detour.coordinates);
    assert.match(h.current.planNotice, /route has changed/);
  } finally { await h.close(); }
});


test('changed path costs refresh active guidance from the latest fix and preserve the GPS watch',async()=>{
  let release, calls=0;
  api.liveRoute=async()=>{calls++;if(calls===1) return new Promise(resolve=>{release=resolve;});
    return {...route(),estimatedTimeMinutes:2.7};};
  const h=await harness();
  try {
    await h.start();await h.emit();assert.equal(calls,1);
    await h.conditions(1);
    assert.equal(calls,2);assert.equal(h.watches,1);assert.equal(h.cleared,0);
    await act(async()=>release(route()));
    assert.equal(h.current.route.estimatedTimeMinutes,2.7);
    assert.equal(h.current.status,'navigating');
  } finally {await h.close();}
});
