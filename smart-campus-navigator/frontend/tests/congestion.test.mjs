import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {WalkingPaceSampler}=require('../.test-dist/useWalkingPace.cjs');

const start=[15.39,73.88], now=1_000_000;
const way = (id, latitude, blocked=false) => ({
  id, blocked, coordinates:[[[latitude,73.8795],[latitude,73.8808]]]
});
const paths=[way(7,start[0])];
const fix=(seconds, meters, speed=null, accuracy=3, latitude=start[0])=>({
  coordinate:[latitude,start[1]+meters/(111195*Math.cos(latitude*Math.PI/180))],
  timestamp:now+seconds*1000, accuracy, speed, heading:null
});
const observe=(sampler, sample, ways=paths)=>sampler.observe(sample,ways,sample.timestamp);

test('pace uses two locations on the same way and sends only a path, pace and time',()=>{
  const sampler=new WalkingPaceSampler();
  assert.equal(observe(sampler,fix(0,0)),null);
  assert.equal(observe(sampler,fix(2,1)),null);
  const reading=observe(sampler,fix(10,5));
  assert.deepEqual(reading,{wayId:7,metersPerSecond:.5,observedAt:now+10_000});
  assert.equal(observe(sampler,fix(10,5)),null);
  assert.equal(observe(sampler,fix(21,11,.42)).metersPerSecond,.42);
});

test('weak GPS, ambiguous paths, closed paths, stale and stationary fixes cannot create coverage',()=>{
  const cases=[
    [fix(12,6,null,30),paths], [fix(12,4,.4),[...paths,way(8,start[0]+.000015)]],
    [fix(12,6),[way(7,start[0],true)]], [fix(12,0,0),paths], [fix(12,1),paths],
    [fix(12,70),paths], [fix(12,6,4),paths], [fix(48,6),paths], [fix(12,5,.4,3,15.4),paths],
  ];
  for(const [sample,ways] of cases) {
    const sampler=new WalkingPaceSampler();observe(sampler,fix(0,0));
    assert.equal(observe(sampler,sample,ways),null);
  }
  const sampler=new WalkingPaceSampler();observe(sampler,fix(0,0));
  assert.equal(sampler.observe(fix(12,5),paths,now+30_000),null);
  assert.equal(observe(sampler,fix(23,10)),null);
});

test('switching to a different path starts a new pace window',()=>{
  const sampler=new WalkingPaceSampler(), other=way(8,start[0]+.00025),ways=[...paths,other];
  observe(sampler,fix(0,0),ways);
  assert.equal(observe(sampler,fix(10,5,.5,3,start[0]+.00025),ways),null);
  assert.equal(observe(sampler,fix(21,11,.5,3,start[0]+.00025),ways).wayId,8);
});
