import type { Coordinate, GPSFix, Route, RouteOption, Walkway } from './types';

export function distance(a: Coordinate, b: Coordinate): number {
  const rad = Math.PI / 180;
  const h = Math.sin((b[0]-a[0])*rad/2)**2 + Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin((b[1]-a[1])*rad/2)**2;
  return 6371000 * 2 * Math.asin(Math.sqrt(Math.min(1,h)));
}

/** Project onto every real polyline segment, not just its landmark endpoints. */
export function projectOnRoute(point: Coordinate, coordinates: Coordinate[]) {
  let best = { offRouteMeters: Infinity, alongMeters: 0, totalMeters: 0, segmentIndex: 0, coordinate: coordinates[0] ?? point };
  let along = 0;
  for (let i=0;i<coordinates.length-1;i++) {
    const a=coordinates[i], b=coordinates[i+1], scale=Math.cos(point[0]*Math.PI/180);
    const dx=(b[1]-a[1])*scale,dy=b[0]-a[0],denom=dx*dx+dy*dy;
    const t=denom ? Math.max(0,Math.min(1,((point[1]-a[1])*scale*dx+(point[0]-a[0])*dy)/denom)) : 0;
    const q: Coordinate=[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])];
    const length=distance(a,b), off=distance(point,q);
    if(off<best.offRouteMeters) best={...best,offRouteMeters:off,alongMeters:along+t*length,segmentIndex:i,coordinate:q};
    along+=length;
  }
  if(coordinates.length===1) best.offRouteMeters=distance(point,coordinates[0]);
  return {...best,totalMeters:along,remainingMeters:Math.max(0,along-best.alongMeters)};
}
export function gpsFix(position: GeolocationPosition): GPSFix {
  const { latitude, longitude, accuracy, heading, speed } = position.coords;
  return { coordinate: [latitude, longitude], accuracy, heading, speed, timestamp: position.timestamp };
}

export const campusGpsLimitMeters = 40;

export function freshFix(fix: GPSFix, now = Date.now()) {
  const [lat, lon] = fix.coordinate;
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 &&
    Number.isFinite(fix.accuracy) && fix.accuracy >= 0 &&
    now - fix.timestamp <= 15000 && fix.timestamp <= now + 2000;
}

export function usableFix(fix: GPSFix, now = Date.now()) {
  return freshFix(fix, now) && fix.accuracy <= campusGpsLimitMeters;
}

export function distanceToWalkways(point: Coordinate, ways: Walkway[]) {
  let nearest = Infinity;
  for (const way of ways) {
    for (const line of way.coordinates) {
      if (line.length >= 2) nearest = Math.min(nearest, projectOnRoute(point, line).offRouteMeters);
    }
  }
  return nearest;
}

export function formatDistance(meters: number) {
  return meters < 1000 ? Math.round(meters) + ' m' :
    (meters / 1000).toLocaleString(undefined, { maximumFractionDigits: 1 }) + ' km';
}
export function navigationProgress(route: Route,fix: GPSFix) {
  const projected=projectOnRoute(fix.coordinate,route.coordinates);
  const offRoute=projected.offRouteMeters>Math.max(25,fix.accuracy*1.5);
  const endpoint=route.coordinates.at(-1)!;
  const arrived=fix.accuracy<=20 && projected.remainingMeters<=18 && distance(fix.coordinate,endpoint)<=18 && !offRoute;
  // Keep a turn visible as the walker approaches and crosses it; advance only after passing it.
  const next=route.steps.find(s=>s.maneuver!=='DEPART'&&s.distanceFromStartMeters>=projected.alongMeters-5)??route.steps.at(-1)!;
  const remaining=projected.remainingMeters+route.destinationAccessDistanceMeters;
  const ratio=route.mappedDistanceMeters>0?projected.remainingMeters/route.mappedDistanceMeters:0;
  const mappedMinutes=Math.max(0,route.estimatedTimeMinutes-(route.startAccessDistanceMeters+route.destinationAccessDistanceMeters)/75);
  return {...projected,offRoute,arrived,next,distanceToTurn:Math.max(0,next.distanceFromStartMeters-projected.alongMeters),
    distanceRemaining:Math.round(remaining),minutesRemaining:Math.max(0,mappedMinutes*ratio+route.destinationAccessDistanceMeters/75)};
}

/** Match the remaining planned walk to freshly routed, open GPS options. */
export function matchingWalk(planned: Route, options: RouteOption[], fix: GPSFix): RouteOption | null {
  const position = projectOnRoute(fix.coordinate, planned.coordinates);
  if (position.offRouteMeters > Math.max(40, fix.accuracy * 1.5)) return null;
  const remaining = [position.coordinate, ...planned.coordinates.slice(position.segmentIndex + 1)];
  function matchedFraction(line: Coordinate[], other: Coordinate[]) {
    let total = 0, matched = 0;
    for (let i = 1; i < line.length; i++) {
      const a = line[i-1], b = line[i];
      const length = distance(a, b);
      const middle: Coordinate = [(a[0]+b[0])/2, (a[1]+b[1])/2];
      total += length;
      if (projectOnRoute(middle, other).offRouteMeters <= 6) matched += length;
    }
    return total > 0 ? matched / total : 1;
  }
  let best: RouteOption | null = null, highest = .75;
  for (const option of options) {
    const line = option.route.coordinates;
    const match = Math.min(matchedFraction(line, remaining), matchedFraction(remaining, line));
    if (match > highest) { best = option; highest = match; }
  }
  return best;
}

