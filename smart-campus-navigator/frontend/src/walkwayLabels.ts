import { distance, projectOnRoute } from './navigationMath';
import type { CampusLocation, Coordinate, Walkway } from './types';

export interface LabeledWalkway extends Walkway {
  label: string;
  pathType: string;
  searchText: string;
}

const unnamed = new Set(['Campus road', 'Campus walkway', 'Campus steps', 'Covered walkway', 'Building passage', 'Indoor corridor']);
const types: Record<string, string> = { service: 'Service road', track: 'Track', unclassified: 'Local road',
  footway: 'Footpath', path: 'Footpath', steps: 'Steps', pedestrian: 'Pedestrian street', corridor: 'Indoor passage' };
const directions = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];

function searchWords(text: string) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\b(ch|ah|dh|lt|dlt|dgt)\s+(\d+)\b/g, '$1$2').trim();
}

export function matchesWalkway(way: LabeledWalkway, query: string) {
  return searchWords(query).split(/\s+/).every(word => way.searchText.includes(word));
}

// Sample the middle by walking distance. Disconnected pieces never create a line across a gap.
function midpoint(lines: Coordinate[][]) {
  const segments = lines.flatMap(line => line.slice(1).map((b, i) => ({ a: line[i], b, length: distance(line[i], b) })));
  let remaining = segments.reduce((sum, segment) => sum + segment.length, 0) / 2;
  for (const { a, b, length } of segments) {
    if (remaining <= length && length > 0) {
      const fraction = remaining / length;
      return [a[0] + (b[0] - a[0]) * fraction, a[1] + (b[1] - a[1]) * fraction] as Coordinate;
    }
    remaining -= length;
  }
  return lines[0]?.[0];
}

function nearestLandmark(point: Coordinate, places: CampusLocation[]) {
  let nearest: CampusLocation | undefined;
  let meters = Infinity;
  for (const place of places) {
    const gap = distance(point, [place.latitude, place.longitude]);
    if (gap < meters) { nearest = place; meters = gap; }
  }
  return nearest && { place: nearest, meters };
}

function relativeTo(point: Coordinate, place: CampusLocation, gap: number) {
  if (gap < 5) return 'by ' + place.name;
  const east = (point[1] - place.longitude) * Math.cos(point[0] * Math.PI / 180);
  const north = point[0] - place.latitude;
  const direction = directions[(Math.round(Math.atan2(east, north) / (Math.PI / 4)) + 8) % 8];
  return Math.round(gap / 5) * 5 + ' m ' + direction + ' of ' + place.name;
}

export function labelWalkways(ways: Walkway[], locations: CampusLocation[]): LabeledWalkway[] {
  // A building can host several offices at the same pin. Use a stable primary name and index all aliases.
  const places = locations.filter(p => p.mapped && Number.isFinite(p.latitude) && Number.isFinite(p.longitude)).sort((a, b) => a.id - b.id);
  const labels = ways.map(way => {
    const lines = way.coordinates.filter(line => line.length > 0);
    const middle = midpoint(lines);
    const nearby = places.filter(place => lines.some(line =>
      projectOnRoute([place.latitude, place.longitude], line).offRouteMeters <= 65));
    const pathType = ['Covered walkway', 'Building passage', 'Indoor corridor'].includes(way.name)
      ? way.name : types[way.highway] ?? 'Campus path';
    const center = middle && nearestLandmark(middle, places);
    let label = way.name;
    let preciseLabel = label;
    if (unnamed.has(way.name) && middle && center) {
      const ends = [lines[0][0], lines[lines.length - 1].at(-1)!].map(point => nearestLandmark(point, places)!);
      const names = [...new Set(ends.filter(end => end.meters <= 90).map(end => end.place.name))];
      preciseLabel = pathType + ' ' + relativeTo(middle, center.place, center.meters);
      if (way.distanceMeters >= 65 && names.length === 2) label = pathType + ' near ' + names.join(' and ');
      else if (center.meters <= 90) label = pathType + ' near ' + center.place.name;
      else label = preciseLabel;
    }
    return { way, pathType, label, preciseLabel, nearby };
  });

  const counts = new Map<string, number>();
  for (const { label } of labels) counts.set(label, (counts.get(label) ?? 0) + 1);
  return labels.map(({ way, pathType, label, preciseLabel, nearby }) => {
    const title = counts.get(label)! > 1 ? preciseLabel : label;
    const searchText = searchWords([title, pathType, way.name, way.highway, way.id, ...nearby.map(p => p.name)].join(' '));
    return { ...way, label: title, pathType, searchText };
  });
}
