"""Locate reported crossings and screen a campus network for long walking detours.

A trace contains OSM landmark IDs and their pixel centres on a north-up screenshot.
Unconfirmed gaps are review candidates only. This tool never writes a routing edge.
"""
import argparse
import heapq
import json
import math
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
NETWORK = ROOT / 'backend/src/main/resources/map/bits-goa-walkways.json'


def mercator(lat, lon):
    radius = 6378137
    return radius * math.radians(lon), -radius * math.asinh(math.tan(math.radians(lat)))


def fit_trace(report, places):
    controls = [(mercator(places[p['osmId']]['latitude'], places[p['osmId']]['longitude']), p['pixel'])
                for p in report['landmarks']]
    if len(controls) < 3:
        raise ValueError('Use at least three landmarks spread across the map')
    mean = lambda values: sum(values) / len(controls)
    cx, cy, px, py = [mean(values) for values in zip(*[(x, y, u, v) for (x, y), (u, v) in controls])]
    spread = sum((x-cx)**2 + (y-cy)**2 for (x, y), _ in controls)
    if not spread:
        raise ValueError('The landmarks coincide')
    scale = sum((x-cx)*(u-px) + (y-cy)*(v-py) for (x, y), (u, v) in controls) / spread
    errors = [math.hypot((x-cx)*scale+px-u, (y-cy)*scale+py-v) for (x, y), (u, v) in controls]
    if scale <= 0 or max(errors) > 4:
        raise ValueError('Check the landmark matches and map orientation before using this trace')
    print(f'{len(controls)} controls, {math.sqrt(mean([e*e for e in errors])):.2f} px RMS registration error')
    return [(cx + (u-px)/scale, cy + (v-py)/scale) for u, v in report['stroke']]


def project(point, start, end):
    dx, dy = end[0]-start[0], end[1]-start[1]
    square = dx*dx + dy*dy
    fraction = max(0, min(1, ((point[0]-start[0])*dx + (point[1]-start[1])*dy) / square)) if square else 0
    projected = (start[0]+fraction*dx, start[1]+fraction*dy)
    return math.dist(point, projected), fraction


def walking_graph(segments, cuts):
    graph = defaultdict(list)
    for i, (a, b, length, way) in enumerate(segments):
        splits = [(0, a), *sorted(cuts.get(i, [])), (1, b)]
        for (t, u), (s, v) in zip(splits, splits[1:]):
            meters = (s-t)*length
            if way['footDirection'] != '-1' or meters == 0:
                graph[u].append((v, meters))
            if way['footDirection'] not in ('yes','1','true') or meters == 0:
                graph[v].append((u, meters))
    return graph


def distances(graph, start):
    costs, queue = {start: 0}, [(0, start)]
    while queue:
        cost, node = heapq.heappop(queue)
        if cost != costs[node]:
            continue
        for other, length in graph[node]:
            value = cost + length
            if value < costs.get(other, math.inf):
                costs[other] = value
                heapq.heappush(queue, (value, other))
    return costs


def check_trace(report, data, points, segments, ground_scale):
    trace = fit_trace(report, {p['osmId']: p for p in data['places']})
    cuts = defaultdict(list)
    for virtual_node, point in [(-1, trace[0]), (-2, trace[-1])]:
        # Match endpoints to base ways so the same trace can be audited before and after a reported link is added.
        (gap, fraction), index = min((project(point, points[a], points[b]), i)
            for i, (a, b, _, way) in enumerate(segments) if way['id'] > 0)
        cuts[index].append((fraction, virtual_node))
        a, b, _, way = segments[index]
        print(f"{way['name']} #{way['id']}, {a} to {b} at {fraction:.3f}, {gap*ground_scale:.1f} m from the mark")
    length = sum(math.dist(a,b)*ground_scale for a,b in zip(trace, trace[1:]))
    graph = walking_graph(segments, cuts)
    walk = distances(graph, -1).get(-2, math.inf)
    print(f'Traced length {length:.1f} m. Graph walk between matched points {walk:.1f} m.')


def screen_gaps(points, segments, ground_scale, radius, min_extra, limit):
    graph = walking_graph(segments, {})
    candidates = []
    ids = list(points)
    for i, start in enumerate(ids):
        costs = distances(graph, start)
        for end in ids[i+1:]:
            line = math.dist(points[start], points[end]) * ground_scale
            if not 12 <= line <= radius or end not in costs:
                continue
            extra = costs[end] - line
            if extra >= min_extra and costs[end] >= 2.5 * line:
                candidates.append((extra, start, end, line, costs[end]))
    # Nearby vertices often describe the same gap. Keep spatially separated examples for review.
    selected = []
    for extra, start, end, line, walk in sorted(candidates, reverse=True):
        mid = tuple((a+b)/2 for a,b in zip(points[start],points[end]))
        if any(math.dist(mid, old)*ground_scale < 40 for old in selected):
            continue
        selected.append(mid)
        if len(selected) <= limit:
            print(f'{start} to {end}: {line:.0f} m apart, {walk:.0f} m mapped walk')
    print(f'{len(candidates)} close node pairs flagged, {len(selected)} separated examples. '
          'Check crossings, barriers, access and levels on site before adding a link.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--network', type=Path, default=NETWORK)
    parser.add_argument('--trace', type=Path, help='Calibrate a marked screenshot from its landmark and stroke coordinates')
    parser.add_argument('--within', type=float, default=65, help='Maximum node separation for campus screening, in metres')
    parser.add_argument('--min-extra', type=float, default=100, help='Minimum excess walking distance, in metres')
    parser.add_argument('--limit', type=int, default=10, help='Number of examples to print')
    args = parser.parse_args()
    data = json.loads(args.network.read_text(encoding='utf-8'))
    points = {n['id']: mercator(n['lat'], n['lon']) for n in data['nodes']}
    ground_scale = math.cos(math.radians(sum(n['lat'] for n in data['nodes'])/len(points)))
    segments = [(a,b,math.dist(points[a],points[b])*ground_scale,way)
                for way in data['ways'] for a,b in way['segments']]
    if args.trace:
        check_trace(json.loads(args.trace.read_text(encoding='utf-8')), data, points, segments, ground_scale)
    else:
        screen_gaps(points, segments, ground_scale, args.within, args.min_extra, args.limit)


if __name__ == '__main__':
    main()
