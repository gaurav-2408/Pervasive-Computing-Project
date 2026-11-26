"""Build a reproducible, attributed campus network from an official OSM XML extract.

Usage: python scripts/import-walkways.py input.osm output.json [--downloaded-at TIMESTAMP]
OSM ways connect at shared nodes. Campus-sourced passages use explicit junctions.
"""
import argparse, json, math, xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('input', type=Path)
parser.add_argument('output', type=Path)
parser.add_argument('--downloaded-at', help='Original download timestamp for an existing extract')
parser.add_argument('--campus-passages', type=Path,
                    help='Optional campus walking passages, defaults to campus-passages.json next to the input')
parser.add_argument('--basemap', type=Path, help='Write a local GeoJSON campus basemap for the frontend')
args = parser.parse_args()
downloaded_at = args.downloaded_at or datetime.now(timezone.utc).isoformat()

root = ET.parse(args.input).getroot()
def tags(e): return {t.attrib['k']: t.attrib['v'] for t in e.findall('tag')}
nodes = {int(n.attrib['id']): {'id': int(n.attrib['id']), 'lat': float(n.attrib['lat']), 'lon': float(n.attrib['lon']), 'tags': tags(n)} for n in root.findall('node')}
ways = {int(w.attrib['id']): {'id': int(w.attrib['id']), 'nodes': [int(n.attrib['ref']) for n in w.findall('nd')], 'tags': tags(w)} for w in root.findall('way')}
boundary = [[nodes[n]['lat'], nodes[n]['lon']] for n in ways[124552890]['nodes']]
def inside(lat, lon):
    yes = False
    for (ay, ax), (by, bx) in zip(boundary, boundary[1:]):
        if (ay > lat) != (by > lat) and lon < (bx-ax)*(lat-ay)/(by-ay)+ax: yes = not yes
    return yes
def permitted(t):
    foot = t.get('foot', t.get('access', 'yes'))
    return foot not in ('no', 'private', 'use_sidepath', 'customers', 'delivery', 'agricultural', 'forestry') and not t.get('foot:conditional') and not t.get('access:conditional')
allowed = {'footway', 'path', 'pedestrian', 'corridor', 'steps', 'service', 'residential', 'living_street', 'unclassified', 'track'}
network = []
used = set()
for way in ways.values():
    t = way['tags']
    if t.get('highway') not in allowed or t.get('area') == 'yes' or not permitted(t): continue
    segments = []
    for i, (a,b) in enumerate(zip(way['nodes'], way['nodes'][1:])):
        na, nb = nodes[a], nodes[b]
        if not inside((na['lat']+nb['lat'])/2, (na['lon']+nb['lon'])/2): continue
        if not permitted(na['tags']) or not permitted(nb['tags']): continue
        if any(n['tags'].get('barrier') in ('wall','fence','hedge') for n in [na,nb]): continue
        segments.append([a,b]); used.update([a,b])
    if segments:
        building_passage = t.get('tunnel') == 'building_passage'
        if building_passage:
            default_name = 'Building passage'
        elif t['highway'] == 'corridor':
            default_name = 'Indoor corridor'
        elif t.get('covered') == 'yes' and t['highway'] in ('footway', 'path', 'pedestrian'):
            default_name = 'Covered walkway'
        elif t['highway'] in ('footway', 'path', 'pedestrian'):
            default_name = 'Campus walkway'
        else:
            default_name = 'Campus steps' if t['highway'] == 'steps' else 'Campus road'
        way_data = {'id': way['id'], 'name': t.get('name', default_name), 'highway': t['highway'],
                    'surface': t.get('surface', 'unspecified'), 'footDirection': t.get('oneway:foot', 'no'),
                    'segments': segments}
        if building_passage:
            way_data['buildingPassage'] = True
        network.append(way_data)
# Keep the connected campus network. Tiny unconnected map fragments cannot provide
# entrance guidance; callers receive the measured gap to the connected outdoor path.
adj = {n:set() for n in used}
for way in network:
    for a,b in way['segments']: adj[a].add(b); adj[b].add(a)
remaining = set(used); components = []
while remaining:
    first=min(remaining); queue=[first]; component={first}; remaining.remove(first)
    while queue:
        for nxt in adj[queue.pop()]:
            if nxt in remaining: remaining.remove(nxt); component.add(nxt); queue.append(nxt)
    components.append(component)
used=max(components,key=len)
for way in network: way['segments']=[s for s in way['segments'] if s[0] in used and s[1] in used]
network=[w for w in network if w['segments']]
pois = []
main_gate_way = 1479724986

def add_building_place(osm_type, osm_id, name, node_ids, name_source=None):
    if not node_ids or any(node_id not in nodes for node_id in node_ids):
        return
    footprint = [nodes[node_id] for node_id in dict.fromkeys(node_ids)]
    latitude = sum(node['lat'] for node in footprint) / len(footprint)
    longitude = sum(node['lon'] for node in footprint) / len(footprint)
    # The gatehouse straddles the boundary beside the connected entrance road.
    if inside(latitude, longitude) or (osm_type == 'way' and osm_id == main_gate_way):
        place = {'osmType': osm_type, 'osmId': osm_id, 'name': name, 'latitude': latitude, 'longitude': longitude}
        if name_source:
            place['nameSource'] = name_source
        pois.append(place)

# Campus references identify these otherwise unnamed OSM features.
# Entrance map: https://www.bits-pilani.ac.in/wp-content/uploads/2024_11_30_Mhadei_Workshop_2.pdf#page=2
# Virtual tour: https://www.bits-goa.ac.in/bits-goa-campus/index.htm
way_labels = {
    main_gate_way: ('Main Gate', 'BITS Goa campus entrance map'),
    362814500: ('Tennis Court', 'BITS Goa virtual tour and OSM sport tag'),
    1257355134: ('Basketball Court', 'BITS Goa virtual tour and OSM sport tag'),
}
relation_labels = {5571267: ('Medical Centre', 'BITS Goa campus plan and virtual tour')}

for way in ways.values():
    name, name_source = way_labels.get(way['id'], (way['tags'].get('name'), None))
    if name:
        add_building_place('way', way['id'], name, way['nodes'], name_source)

for relation in root.findall('relation'):
    relation_tags = tags(relation)
    relation_id = int(relation.attrib['id'])
    name, name_source = relation_labels.get(relation_id, (relation_tags.get('name'), None))
    if not name or not relation_tags.get('building') or relation_tags.get('type') != 'multipolygon':
        continue
    outer_ids = [int(member.attrib['ref']) for member in relation.findall("member[@type='way'][@role='outer']")]
    if outer_ids and all(way_id in ways for way_id in outer_ids):
        outline = [node_id for way_id in outer_ids for node_id in ways[way_id]['nodes']]
        add_building_place('relation', relation_id, name, outline, name_source)

    # The campus masterplan labels CH-6 (2.15) at the southwest courtyard
    # within the same OSM outline as CH-5 (2.14).
    ch6_courtyard = 360816615
    if (name == 'CH-5' and int(relation.attrib['id']) == 5571271 and ch6_courtyard in ways
            and relation.find(f"member[@type='way'][@role='inner'][@ref='{ch6_courtyard}']") is not None):
        add_building_place('way', ch6_courtyard, 'CH-6', ways[ch6_courtyard]['nodes'],
                           'BITS Goa campus plan, CH-6 (2.15)')

for node in nodes.values():
    if node['tags'].get('name') and inside(node['lat'],node['lon']): pois.append({'osmType':'node','osmId':node['id'],'name':node['tags']['name'],'latitude':node['lat'],'longitude':node['lon']})


def insert_path_junctions(reports):
    """Split only the reviewed OSM segment. Preserve its way ID and walking direction."""
    attachments = {}
    for report in reports:
        for joint in report.get('junctions', []):
            a, b = joint['between']
            key = (joint['way'], min(a, b), max(a, b))
            attachments.setdefault(key, []).append(joint)

    for way in network:
        split = []
        for a, b in way['segments']:
            cuts = []
            for joint in attachments.pop((way['id'], min(a, b), max(a, b)), []):
                node_id = joint['id']
                lat, lon = joint['at']
                na, nb = nodes[a], nodes[b]
                scale = math.cos(math.radians(lat))
                dx, dy = (nb['lon'] - na['lon']) * scale, nb['lat'] - na['lat']
                length_squared = dx*dx + dy*dy
                if not length_squared:
                    raise ValueError(f'Cannot attach a junction to zero-length segment {a}, {b}')
                t = (((lon - na['lon']) * scale) * dx + (lat - na['lat']) * dy) / length_squared
                qlat = na['lat'] + t * dy
                qlon = na['lon'] + t * (nb['lon'] - na['lon'])
                offset = 111195 * math.hypot(qlat - lat, (qlon - lon) * scale)
                if node_id in nodes or node_id <= 0 or not 0 < t < 1 or offset > 5:
                    raise ValueError(f'Check the reported junction {node_id} on way {way["id"]}')
                if any(abs(t - existing) < 1e-8 for existing, _ in cuts):
                    raise ValueError(f'Two reported junctions coincide on segment {a}, {b}. Reuse one node ID.')
                nodes[node_id] = {'id': node_id, 'lat': qlat, 'lon': qlon}
                used.add(node_id)
                cuts.append((t, node_id))
            refs = [a, *(node for _, node in sorted(cuts)), b]
            split.extend([left, right] for left, right in zip(refs, refs[1:]))
        way['segments'] = split
    if attachments:
        raise ValueError(f'Reported junctions need review after a base map change: {list(attachments)}')

# Join campus-sourced passages and reported footpaths to the connected OSM network.
passages = args.campus_passages or args.input.with_name('campus-passages.json')
if args.campus_passages or passages.is_file():
    reports = json.loads(passages.read_text(encoding='utf-8'))
    insert_path_junctions(reports)
    for passage in reports:
        way_id = passage['id']
        start, end = passage['startNode'], passage['endNode']
        if way_id >= 0 or any(way['id'] == way_id for way in network):
            raise ValueError(f"Invalid or duplicate campus passage {way_id}")
        if start not in used or end not in used or start == end:
            raise ValueError(f"Campus passage {way_id} needs two existing walking-network junctions")
        refs = [start]
        for node_id, (lat, lon) in enumerate(passage['bends'], passage.get('firstNodeId', 0)):
            if node_id in nodes or node_id <= 0 or not inside(lat, lon):
                raise ValueError(f"Invalid campus passage node {node_id}")
            nodes[node_id] = {'id': node_id, 'lat': lat, 'lon': lon}
            refs.append(node_id)
            used.add(node_id)
        refs.append(end)
        if not passage.get('sourceUrl') and not passage.get('sourceNote'):
            raise ValueError(f'Campus path {way_id} needs a source')
        supplemental = {'id': way_id, 'name': passage['name'], 'highway': passage.get('highway', 'corridor'),
                        'surface': 'unspecified', 'footDirection': 'no', 'segments': list(zip(refs, refs[1:]))}
        for field in ('sourceUrl', 'sourceNote'):
            if passage.get(field):
                supplemental[field] = passage[field]
        network.append(supplemental)

data = {'source':'OpenStreetMap contributors','license':'ODbL 1.0','sourceUrl':'https://www.openstreetmap.org/copyright',
    'downloadedAt':downloaded_at,'bounds':[15.386,73.873,15.397,73.885],'campusBoundary':boundary,
    'nodes':[{k:nodes[n][k] for k in ('id','lat','lon')} for n in sorted(used)], 'ways':network,'places':pois}
args.output.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
print(f"Imported {len(used)} nodes, {len(network)} ways, {sum(len(w['segments']) for w in network)} segments")
for p in pois: print(p['name'],round(p['latitude'],7),round(p['longitude'],7),p['osmId'])

# Save lightweight campus outlines for the local map when internet tiles are unavailable.
if args.basemap:
    features = []
    def add_area(kind, outer, holes=()):
        rings = [outer, *holes]
        if any(len(ring) < 4 or ring[0] != ring[-1] or any(n not in nodes for n in ring) for ring in rings):
            return
        if kind != 'campus' and not any(inside(nodes[n]['lat'], nodes[n]['lon']) for n in outer):
            return
        coords = [[[nodes[n]['lon'], nodes[n]['lat']] for n in ring] for ring in rings]
        features.append({'type': 'Feature', 'properties': {'kind': kind},
                         'geometry': {'type': 'Polygon', 'coordinates': coords}})
    add_area('campus', ways[124552890]['nodes'])
    for way in ways.values():
        t = way['tags']
        if t.get('leisure') in ('pitch', 'park', 'garden') or t.get('landuse') in ('grass', 'forest'):
            add_area('green', way['nodes'])
    for way in ways.values():
        if 'building' in way['tags']:
            add_area('building', way['nodes'])
    for relation in root.findall('relation'):
        if tags(relation).get('type') != 'multipolygon' or 'building' not in tags(relation):
            continue
        members = [(m.get('role'), int(m.get('ref'))) for m in relation.findall("member[@type='way']")]
        if any(ref not in ways for _, ref in members):
            continue
        outer = [ways[ref]['nodes'] for role, ref in members if role == 'outer']
        holes = [ways[ref]['nodes'] for role, ref in members if role == 'inner']
        if len(outer) == 1:
            add_area('building', outer[0], holes)
    args.basemap.write_text(json.dumps({'type':'FeatureCollection', 'features':features},
                                       separators=(',',':')), encoding='utf-8')

