import assert from 'node:assert/strict';

// Tests the running application over HTTP. Mutations create a temporary class and
// briefly change one OSM way, then restore it. Use a local development instance.
const base = (process.argv.slice(2).find(arg=>!arg.startsWith('--')) || 'http://127.0.0.1:5173/api').replace(/\/$/, '');
const mutationChecks = process.argv.includes('--mutate');
let passed = 0;

async function request(path, method = 'GET', body, expected = 200) {
  const response = await fetch(`${base}${path}`, { method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
  const text = await response.text();
  assert.ok([expected].flat().includes(response.status), `${method} ${path} returned HTTP ${response.status}: ${text || '(empty response)'}`);
  const data = response.status === 204 ? null : JSON.parse(text);
  return data;
}
function pass(name) { passed++; console.log(`PASS ${name}`); }

const health = await request('/health');
assert.equal(health.status, 'UP'); pass(`Backend and ${health.database} readiness`);
const [locations, ways, schedules, metadata] = await Promise.all([request('/locations'), request('/walkways'), request('/schedules/student/1'), request('/walkways/metadata')]);
assert.equal(locations.length, 83); assert.equal(locations.filter(l=>l.mapped).length, 79);
assert.equal(metadata.mappedLocationCount, 79);
assert.equal(ways.length, metadata.wayCount); assert.ok(metadata.nodeCount>500);
assert.match(metadata.license,/ODbL/);
pass('Confirmed locations, attributed walking network and timetable can be read');

function distance(a,b) {
  const r=Math.PI/180;
  const h=Math.sin((b[0]-a[0])*r/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin((b[1]-a[1])*r/2)**2;
  return 6371000*2*Math.asin(Math.sqrt(Math.min(1,h)));
}
const hostelNames = [['CH', 7], ['AH', 9]].flatMap(([group, count]) =>
  Array.from({length: count}, (_, index) => group + '-' + (index + 1)));
for (const name of hostelNames) {
  const hostel = locations.find(location => location.name === name);
  assert.ok(hostel?.mapped, name + ' should be a mapped location');
  const route = await request('/routes', 'POST', {sourceId: hostel.id, destinationId: 5});
  assert.equal(route.route[0].name, name);
  assert.ok(route.mappedDistanceMeters > 0, name + ' should connect to LT-3');
}
pass('AH-1–AH-9 and CH-1–CH-7 are selectable and route to LT-3');

const gate = locations.find(location => location.name === 'Main Gate');
const placement = locations.find(location => location.name === 'Placement Cell');
assert.ok(gate?.mapped && placement?.mapped);
const placementRoute = await request('/routes', 'POST', {sourceId: gate.id, destinationId: placement.id});
assert.ok(placementRoute.mappedDistanceMeters > 0 && placementRoute.startAccessDistanceMeters < 10);
assert.match(placementRoute.steps.at(-1).instruction, /B-Dome.*Placement Unit lobby/);
pass('Main Gate routes to the Placement Unit outdoor approach with arrival directions');

const choices = await request('/routes/options', 'POST', {sourceId:1,destinationId:5});
assert.ok(choices.length >= 2 && choices.length <= 3);
assert.equal(new Set(choices.map(o=>o.id)).size, choices.length);
assert.ok(choices[0].route.wayIds.includes(-1001));
assert.ok(choices.some(o=>!o.route.wayIds.includes(-1001)));
assert.ok(choices.every(o=>o.route.wayIds.every(id=>ways.some(w=>w.id===id&&!w.blocked))));
const one = await request('/routes/options', 'POST', {sourceId:1,destinationId:1});
assert.equal(one.length,1);assert.equal(one[0].route.totalDistanceMeters,0);
pass('Distinct corridor and outdoor choices, plus a single already-here result');

let baseline;

for (const routingMode of ['SHORTEST', 'FASTEST', 'CONTEXT_AWARE']) {
  const route = await request('/routes', 'POST', { sourceId: 1, destinationId: 5, routingMode });
  assert.equal(route.route[0].id, 1); assert.equal(route.route.at(-1).id, 5);
  assert.equal(route.geometrySource,'OSM_AND_CAMPUS_WALKING_NETWORK');
  assert.ok(route.wayIds.includes(-1001));
  assert.ok(route.coordinates.length>5); assert.ok(route.steps.length>1);
  assert.ok(route.wayIds.every(id=>ways.some(w=>w.id===id&&!w.blocked)));
  const measured=route.coordinates.slice(1).reduce((sum,p,i)=>sum+distance(route.coordinates[i],p),0);
  assert.ok(Math.abs(measured-route.mappedDistanceMeters)<.2);
  assert.ok(Math.abs(route.totalDistanceMeters-route.mappedDistanceMeters-route.startAccessDistanceMeters-route.destinationAccessDistanceMeters)<.3);
  baseline=route;
  pass(`${routingMode}: connected mapped route, full geometry and measured distance`);
}
await request('/routes', 'POST', {}, 400);
await request('/locations/99999', 'GET', undefined, 404);
await request('/routes', 'POST', {sourceId:1,destinationId:7}, 422);
pass('Validation, missing resources and unverified-place rejection');

const sample=baseline.coordinates[Math.floor(baseline.coordinates.length/2)];
const liveInput={latitude:sample[0],longitude:sample[1],accuracyMeters:5,destinationId:5,routingMode:'CONTEXT_AWARE'};
const live=await request('/routes/live','POST',liveInput);
assert.equal(live.route[0].id,0); assert.ok(live.mappedDistanceMeters<baseline.mappedDistanceMeters);
assert.ok(distance(live.coordinates[0],sample)<1);
await request('/routes/live','POST',{...liveInput,accuracyMeters:100},400);
await request('/routes/live','POST',{...liveInput,latitude:28.6,longitude:77.2},422);
const gpsChoices=await request('/routes/from-position/options','POST',{
  position:{latitude:sample[0],longitude:sample[1],accuracyMeters:5},destinationId:5
});
assert.deepEqual(gpsChoices[0].route.coordinates,live.coordinates);
pass('GPS route choices use the current fix');
pass('Live route starts at device coordinates; inaccurate and off-campus GPS are rejected');
const next = await request('/context/recommendation/1?currentLocationId=1&at=2026-09-07T13%3A42%3A00%2B05%3A30');
assert.equal(next.nextClass.schedule.destinationLocationId, 5);
assert.equal(next.route.urgent, true);
assert.equal(new Date(next.recommendedLeaveTime).getTime(), new Date(next.nextClass.startsAt).getTime() - Math.ceil(next.route.estimatedTimeMinutes * 60) * 1000 - next.safetyBufferMinutes * 60000);
pass('Campus-time next class and departure arithmetic');
const unavailable=await request('/context/recommendation/1?currentLocationId=7&at=2026-09-07T13%3A42%3A00%2B05%3A30');
assert.equal(unavailable.status,'NO_ROUTE'); assert.equal(unavailable.nextClass.schedule.destinationLocationId,5);
assert.match(unavailable.message,/unverified/);
pass('Unverified-place recommendation retains the next class without a server error');

if (mutationChecks) {
  const original = ways.find(way=>way.id===baseline.wayIds[Math.floor(baseline.wayIds.length/2)]);
  let createdId;
  try {
    await request(`/walkways/${original.id}/context`, 'PUT', { blocked: true, congestionLevel: 'LOW' });
    for (const routingMode of ['SHORTEST', 'FASTEST', 'CONTEXT_AWARE']) {
      const route = await request('/routes', 'POST', { sourceId: 1, destinationId: 5, routingMode }, [200,422]);
      if(route.status!==422) assert.ok(!route.wayIds.includes(original.id));
    }
    const alternatives = await request('/routes/options','POST',{sourceId:1,destinationId:5},[200,422]);
    if(Array.isArray(alternatives)) assert.ok(alternatives.every(o=>!o.route.wayIds.includes(original.id)));
    pass('Saved block immediately excludes the path in all modes');
    const body = { studentId: 1, dayOfWeek: 'SATURDAY', startTime: '06:00', endTime: '06:20', destinationLocationId: 17, courseName: 'HTTP verification (temporary)' };
    const created = await request('/schedules', 'POST', body, 201);
    createdId = created.id;
    await request('/schedules', 'POST', body, 409);
    const updated = await request(`/schedules/${createdId}`, 'PUT', { ...body, courseName: 'HTTP verification (updated)' });
    assert.equal(updated.courseName, 'HTTP verification (updated)');
    assert.ok((await request('/schedules/student/1')).some(s => s.id === createdId));
    await request(`/schedules/${createdId}`, 'DELETE', undefined, 204);
    createdId = undefined;
    assert.equal((await request('/schedules/student/1')).length, schedules.length);
    pass('Timetable create, conflict, update, read-back and delete');
  } finally {
    if (createdId) await request(`/schedules/${createdId}`, 'DELETE', undefined, 204);
    await request(`/walkways/${original.id}/context`, 'PUT', { blocked: original.blocked, congestionLevel: original.congestionLevel });
  }
}

async function verifyAllMappedPairs() {
  const mapped = locations.filter(place => place.mapped);
  const open = new Map(ways.filter(way => !way.blocked).map(way => [way.id, way.coordinates]));
  const segmentKeys = new Set();
  const segmentKey = (a, b) => a.join(',') + '/' + b.join(',');
  for (const lines of open.values()) {
    for (const [a, b] of lines) {
      segmentKeys.add(segmentKey(a, b));
      segmentKeys.add(segmentKey(b, a));
    }
  }
  // Virtual endpoints can be partway along a segment. Measure perpendicular error in metres.
  function onSegment(point, a, b) {
    const xScale = 111195 * Math.cos(a[0] * Math.PI / 180);
    const dx = (b[1] - a[1]) * xScale, dy = (b[0] - a[0]) * 111195;
    const x = (point[1] - a[1]) * xScale, y = (point[0] - a[0]) * 111195;
    const square = dx * dx + dy * dy;
    const t = square ? Math.min(1, Math.max(0, (x * dx + y * dy) / square)) : 0;
    return Math.hypot(x - t * dx, y - t * dy) < .08;
  }
  let originIndex = 0, pairs = 0, paths = 0;
  async function checkOrigins() {
    while (originIndex < mapped.length) {
      const source = mapped[originIndex++];
      for (const destination of mapped) {
        const trip = source.name + ' to ' + destination.name;
        const options = await request('/routes/options', 'POST', {sourceId:source.id, destinationId:destination.id});
        assert.ok(options.length >= 1 && options.length <= 3, trip);
        assert.equal(new Set(options.map(option => option.id)).size, options.length, trip);
        assert.equal(new Set(options.map(option => JSON.stringify(option.route.coordinates))).size, options.length, trip);
        let lastScore = -Infinity;
        for (const {route} of options) {
          assert.equal(route.route[0].id, source.id, trip);
          assert.equal(route.route.at(-1).id, destination.id, trip);
          assert.equal(route.steps.at(-1).maneuver, 'ARRIVE', trip);
          assert.ok(route.score >= lastScore && route.wayIds.every(id => open.has(id)), trip);
          lastScore = route.score;
          let length = 0;
          const seen = new Set([route.coordinates[0].join(',')]);
          for (let i = 1; i < route.coordinates.length; i++) {
            const a = route.coordinates[i-1], b = route.coordinates[i], point = b.join(',');
            assert.ok(!seen.has(point) || a.join(',') === point, trip + ' loops back');
            seen.add(point);
            const mappedSegment = segmentKeys.has(segmentKey(a, b)) || route.wayIds.some(id =>
              open.get(id).some(([u, v]) => onSegment(a, u, v) && onSegment(b, u, v)));
            assert.ok(mappedSegment, trip + ' leaves the mapped network');
            length += distance(a, b);
          }
          assert.ok(Math.abs(length - route.mappedDistanceMeters) < .11, trip);
          const access = route.startAccessDistanceMeters + route.destinationAccessDistanceMeters;
          assert.ok(Math.abs(length + access - route.totalDistanceMeters) < .21, trip);
          paths++;
        }
        pairs++;
      }
    }
  }
  await Promise.all(Array.from({length:3}, checkOrigins));
  pass(pairs + ' ordered campus pairs, ' + paths + ' distinct per-trip walking options validated');
}

if (process.argv.includes('--all-pairs')) await verifyAllMappedPairs();

console.log(`${passed} HTTP checks passed against ${base}.`);
