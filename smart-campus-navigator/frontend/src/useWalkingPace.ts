import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import { distance, projectOnRoute, usableFix } from './navigationMath';
import type { GPSFix, Walkway } from './types';

export interface PaceSample { wayId: number; metersPerSecond: number; observedAt: number }

// A GPS fix at a junction or between parallel paths cannot identify the walked way reliably.
function matchWay(fix: GPSFix, ways: Walkway[]): Walkway | null {
  let nearest: Walkway | null = null, best = Infinity, second = Infinity;
  for (const way of ways) {
    let gap = Infinity;
    for (const segment of way.coordinates) {
      gap = Math.min(gap, projectOnRoute(fix.coordinate, segment).offRouteMeters);
    }
    if (gap < best) {
      second = best;
      best = gap;
      nearest = way;
    } else if (gap < second) {
      second = gap;
    }
  }
  if (!nearest || nearest.blocked || best > Math.min(12, Math.max(4, fix.accuracy))
      || second - best < Math.max(3, fix.accuracy / 2)) return null;
  return nearest;
}

export class WalkingPaceSampler {
  private anchor: { fix: GPSFix; wayId: number } | null = null;
  private latestTimestamp = 0;

  observe(fix: GPSFix | null, ways: Walkway[], now = Date.now()): PaceSample | null {
    if (!fix || !usableFix(fix, now) || fix.accuracy > 15) {
      this.anchor = null;
      return null;
    }
    if (fix.timestamp <= this.latestTimestamp) return null;
    this.latestTimestamp = fix.timestamp;
    const way = matchWay(fix, ways);
    if (!way) {
      this.anchor = null;
      return null;
    }
    const previous = this.anchor;
    const elapsed = previous ? (fix.timestamp - previous.fix.timestamp) / 1000 : 0;
    if (!previous || previous.wayId !== way.id || elapsed > 45) {
      this.anchor = { fix, wayId: way.id };
      return null;
    }
    if (elapsed < 10) return null;
    const moved = distance(previous.fix.coordinate, fix.coordinate);
    const uncertainty = Math.max(previous.fix.accuracy, fix.accuracy);
    if (moved > elapsed * 3 + uncertainty) {
      this.anchor = { fix, wayId: way.id };
      return null;
    }
    const sensor = fix.speed;
    if (moved < 1.5 || (sensor == null && moved < Math.max(3, uncertainty))) return null;
    const speed = sensor ?? moved / elapsed;
    this.anchor = { fix, wayId: way.id };
    if (!Number.isFinite(speed) || speed < .15 || speed > 3) return null;
    return { wayId: way.id, metersPerSecond: Math.round(speed * 100) / 100, observedAt: fix.timestamp };
  }
}

export function useWalkingPace(enabled: boolean, fix: GPSFix | null, ways: Walkway[]) {
  const [status, setStatus] = useState('');
  const session = useRef<{ sampler: WalkingPaceSampler; since: number; pending: AbortController | null } | null>(null);

  useEffect(() => {
    if (!enabled) { setStatus(''); return; }
    const walk = { sampler: new WalkingPaceSampler(), since: Date.now(), pending: null as AbortController | null };
    session.current = walk;
    setStatus('Waiting for accurate walking pace on a mapped path.');
    return () => { walk.pending?.abort(); session.current = null; };
  }, [enabled]);

  useEffect(() => {
    const walk = session.current;
    if (!enabled || !walk || (fix && fix.timestamp < walk.since)) return;
    const sample = walk.sampler.observe(fix, ways);
    if (!sample || walk.pending) return;
    const controller = new AbortController();
    walk.pending = controller;
    const timeout = setTimeout(() => controller.abort(), 8000);
    api.sharePace(sample.wayId, sample.metersPerSecond, sample.observedAt, controller.signal)
      .then(() => { if (session.current === walk) setStatus('Latest walking pace sample sent.'); })
      .catch(() => { if (session.current === walk) setStatus('Pace update unavailable. Will retry while you walk.'); })
      .finally(() => { clearTimeout(timeout); walk.pending = null; });
  }, [enabled, fix, ways]);
  return status;
}
