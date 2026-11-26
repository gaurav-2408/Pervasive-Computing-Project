import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

const require = createRequire(import.meta.url);
const { useDetectedLocation } = require('../.test-dist/useDetectedLocation.cjs');
const { deviceLocationProblem, locationWaitMs } = require('../.test-dist/deviceLocation.cjs');
const { distanceToWalkways, freshFix, usableFix } = require('../.test-dist/navigationMath.cjs');
const { labelWalkways, matchesWalkway } = require('../.test-dist/walkwayLabels.cjs');
const position = (accuracy = 5, age = 0) => ({
  coords: { latitude: 15.39, longitude: 73.88, accuracy, speed: null, heading: null }, timestamp: Date.now() - age,
});

async function withPlanner(run) {
  const dom = new JSDOM('<main></main>', { url: 'https://localhost/' });
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
  Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const watches = [], network = [], cleared = [], timers = new Map();
  let timerId = 0;
  window.setTimeout = (fn, ms) => { timers.set(++timerId, { fn, ms }); return timerId; };
  window.clearTimeout = id => timers.delete(id);
  navigator.geolocation = {
    watchPosition(success, error, options) { watches.push({ success, error, options }); return watches.length; },
    clearWatch(id) { cleared.push(id); },
    getCurrentPosition(success, error, options) { network.push({ success, error, options }); },
  };
  let current;
  function Probe() { current = useDetectedLocation(); return null; }
  const root = createRoot(document.querySelector('main'));
  await act(() => root.render(React.createElement(Probe)));
  const fireTimer = ms => {
    const entry = [...timers].find(([, value]) => value.ms === ms);
    assert.ok(entry, 'expected timer for ' + ms);
    timers.delete(entry[0]);
    entry[1].fn();
  };
  try {
    await run({ get current() { return current; }, watches, network, cleared, timers,
      detect: () => act(() => current.detect()), manual: () => act(() => current.chooseManual()),
      tick: ms => act(() => fireTimer(ms)),
    });
  } finally {
    await act(() => root.unmount());
    assert.equal(timers.size, 0);
    assert.equal(cleared.length, watches.length);
    dom.window.close();
  }
}

test('a rough first reading appears immediately and improves to a precise campus start', async () => {
  await withPlanner(async h => {
    assert.equal(h.watches.length, 0);
    await h.detect();
    assert.equal(h.watches[0].options.enableHighAccuracy, true);
    await act(() => h.watches[0].success(position(180)));
    assert.equal(h.current.detection.status, 'locating');
    assert.equal(h.current.detection.fix.accuracy, 180);
    await act(() => h.watches[0].success(position(400)));
    assert.equal(h.current.detection.fix.accuracy, 180);
    await act(() => h.watches[0].success(position(5)));
    assert.equal(h.current.detection.status, 'ready');
    assert.deepEqual(h.cleared, [1]);
    assert.equal(h.timers.size, 0);
  });
});

test('the deadline preserves a rough reading, and late callbacks cannot replace it', async () => {
  await withPlanner(async h => {
    await h.detect();
    await act(() => h.watches[0].success(position(120)));
    await h.tick(locationWaitMs);
    assert.equal(h.current.detection.status, 'approximate');
    await act(() => h.watches[0].success(position(3)));
    assert.equal(h.current.detection.fix.accuracy, 120);
  });
});

test('an unanswered prompt times out, denied permission explains recovery, and retry starts a fresh watch', async () => {
  await withPlanner(async h => {
    await h.detect(); await h.tick(locationWaitMs);
    assert.match(h.current.detection.message, /timed out/);
    await h.detect(); await act(() => h.watches[1].error({ code: 1 }));
    assert.match(h.current.detection.message, /permission was denied/);
    await h.detect(); await act(() => h.watches[2].success(position()));
    assert.equal(h.current.detection.status, 'ready');
  });
});

test('a device with an unavailable precise provider can return a usable network reading', async () => {
  await withPlanner(async h => {
    await h.detect(); await act(() => h.watches[0].error({ code: 2 }));
    assert.equal(h.network.length, 1);
    assert.equal(h.network[0].options.enableHighAccuracy, false);
    await act(() => h.network[0].success(position(30)));
    assert.equal(h.current.detection.status, 'ready');
  });
});

test('manual mode, retry and unmount cancel pending GPS callbacks and timers', async () => {
  await withPlanner(async h => {
    await h.detect(); await h.tick(4000);
    await h.manual();
    await act(() => { h.watches[0].success(position()); h.network[0].success(position()); });
    assert.equal(h.current.detection, null);
    await h.detect(); await h.detect();
    await act(() => h.watches[1].error({ code: 1 }));
    assert.equal(h.current.detection.status, 'locating');
  });
});

test('stale coordinates, invalid ranges, insecure sites and blocked embedded windows are handled', async () => {
  await withPlanner(async h => {
    await h.detect(); await act(() => h.watches[0].success(position(2, 25000)));
    assert.equal(h.current.detection.fix, null);
    await h.tick(locationWaitMs);
    Object.defineProperty(window, 'isSecureContext', { value: false, configurable: true });
    await h.detect(); assert.match(h.current.detection.message, /HTTPS/);
    Object.defineProperty(window, 'isSecureContext', { value: true });
    document.featurePolicy = { allowsFeature: () => false };
    assert.match(deviceLocationProblem(), /directly in your browser/);
    assert.equal(h.watches.length, 1);
  });
  for (const coordinate of [[91, 20], [0, -181], [NaN, 3]]) {
    const bad = { coordinate, accuracy: 5, timestamp: Date.now() };
    assert.equal(freshFix(bad), false);
    assert.equal(usableFix(bad), false);
  }
});

const road = (id, latitude, name = 'Campus road') => ({
  id, name, highway: 'service', distanceMeters: 110,
  coordinates: [[[latitude,73.8795], [latitude,73.8805]]],
});
const landmark = (id, name, latitude, longitude, mapped = true) => ({id, name, latitude, longitude, mapped});

test('unnamed parallel roads are distinguishable and search includes nearby hostels and co-located offices', () => {
  const ways = [road(1,15.3901), road(2,15.3898), road(3,15.39,'Lovers Lane')];
  const places = [landmark(3,'Unverified pin',15.3901,73.88,false),
    landmark(2,'Placement Cell',15.39,73.88), landmark(1,'CH-1',15.39,73.88)];
  const labels = labelWalkways(ways, places);
  assert.match(labels[0].label, /north of CH-1/);
  assert.match(labels[1].label, /south of CH-1/);
  assert.equal(labels[2].label, 'Lovers Lane');
  for (const q of ['CH-1','ch1 service','CH 1','Placement Cell','Lovers Lane','3']) assert.ok(matchesWalkway(labels[2], q));
  assert.equal(matchesWalkway(labels[0], 'Unverified'), false);
  assert.equal(labels[0].id, ways[0].id);
  assert.deepEqual(labels[0].coordinates, ways[0].coordinates);
});

test('campus proximity uses real walkway segments and leaves a disconnected gap and an off-campus start unroutable', () => {
  const way = { coordinates: [[[15.39,73.88],[15.39,73.881]], [[15.39,73.884],[15.39,73.885]]] };
  assert.ok(distanceToWalkways([15.39,73.8805],[way]) < 0.01);
  assert.ok(distanceToWalkways([15.39,73.8825],[way]) > 150);
  assert.ok(distanceToWalkways([18,74],[way]) > 100000);
});
