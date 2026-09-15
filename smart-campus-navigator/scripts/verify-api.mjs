import assert from 'node:assert/strict';

// Tests the running application over HTTP. Mutations create a temporary class and
// briefly change one edge, then restore it. Run against a local development instance.
const base = (process.argv[2] || 'http://127.0.0.1:5173/api').replace(/\/$/, '');
const mutationChecks = process.argv.includes('--mutate');
let passed = 0;

async function request(path, method = 'GET', body, expected = 200) {
  const response = await fetch(`${base}${path}`, { method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
  const data = response.status === 204 ? null : await response.json();
  assert.equal(response.status, expected, `${method} ${path}: ${JSON.stringify(data)}`);
  return data;
}
function pass(name) { passed++; console.log(`PASS ${name}`); }

const health = await request('/health');
assert.equal(health.status, 'UP'); pass(`Backend and ${health.database} readiness`);
const [locations, edges, schedules] = await Promise.all([request('/locations'), request('/edges'), request('/schedules/student/1')]);
assert.equal(locations.length, 18); assert.equal(edges.length, 30);
pass('Seeded campus graph and timetable can be read');

for (const routingMode of ['SHORTEST', 'FASTEST', 'CONTEXT_AWARE']) {
  const route = await request('/routes', 'POST', { sourceId: 1, destinationId: 5, routingMode });
  assert.equal(route.route[0].id, 1); assert.equal(route.route.at(-1).id, 5);
  assert.equal(route.edges.length, route.route.length - 1);
  assert.ok(route.edges.every(edge => !edge.blocked));
  assert.equal(route.coordinates.length, route.route.length);
  assert.equal(route.totalDistanceMeters, route.edges.reduce((sum, edge) => sum + edge.distanceMeters, 0));
  pass(`${routingMode}: feasible route, totals and map coordinates`);
}
await request('/routes', 'POST', {}, 400);
await request('/locations/99999', 'GET', undefined, 404);
pass('Validation and missing-resource responses');
const next = await request('/context/recommendation/1?currentLocationId=1&at=2026-09-07T13%3A42%3A00%2B05%3A30');
assert.equal(next.nextClass.schedule.destinationLocationId, 5);
assert.equal(next.route.urgent, true);
assert.equal(new Date(next.recommendedLeaveTime).getTime(), new Date(next.nextClass.startsAt).getTime() - Math.ceil(next.route.estimatedTimeMinutes * 60) * 1000 - next.safetyBufferMinutes * 60000);
pass('Campus-time next class and departure arithmetic');

if (mutationChecks) {
  const original = edges.find(edge => edge.id === 2);
  let createdId;
  try {
    await request('/edges/2/context', 'PUT', { blocked: true, congestionLevel: 'LOW' });
    for (const routingMode of ['SHORTEST', 'FASTEST', 'CONTEXT_AWARE']) {
      const route = await request('/routes', 'POST', { sourceId: 1, destinationId: 5, routingMode });
      assert.ok(route.edges.every(edge => edge.id !== 2));
    }
    pass('Saved block immediately excludes the path in all modes');
    const body = { studentId: 1, dayOfWeek: 'SATURDAY', startTime: '06:00', endTime: '06:20', destinationLocationId: 8, courseName: 'HTTP verification (temporary)' };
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
    await request('/edges/2/context', 'PUT', { blocked: original.blocked, congestionLevel: original.congestionLevel });
  }
}
console.log(`${passed} HTTP checks passed against ${base}.`);
