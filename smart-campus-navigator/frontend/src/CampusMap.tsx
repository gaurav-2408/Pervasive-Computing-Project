import { Fragment, useEffect, useRef, useState } from 'react';
import { MapContainer, TileLayer, Circle, CircleMarker, GeoJSON, Pane, Polyline, Popup, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import { latLng } from 'leaflet';
import type { FeatureCollection } from 'geojson';
import type { LabeledWalkway } from './walkwayLabels';
import { Crosshair, Layers, MapPin } from 'lucide-react';
import type { CampusLocation, Coordinate, GPSFix, Route, RouteOption } from './types';
import { distance, formatDistance, freshFix, projectOnRoute, usableFix } from './navigationMath';

function Viewport({routes,focus,reset,fix,plannedFix,walkway,follow,onDrag}:{
  routes:Route[];focus?:CampusLocation;reset:number;fix?:GPSFix|null;plannedFix?:GPSFix|null;
  walkway?:LabeledWalkway;follow:boolean;onDrag:()=>void;
}) {
  const map=useMap();
  useMapEvents({dragstart:onDrag});
  const points = walkway ? walkway.coordinates.flat() : routes.flatMap(route => [...route.coordinates, ...route.route.map(place => [place.latitude, place.longitude] as Coordinate)]);
  if (routes.length && plannedFix) points.push(plannedFix.coordinate);
  const south = Math.min(...points.map(p => p[0])), north = Math.max(...points.map(p => p[0]));
  const west = Math.min(...points.map(p => p[1])), east = Math.max(...points.map(p => p[1]));
  const tracking = !!fix;
  useEffect(()=>{
    if (tracking) return;
    if (focus?.mapped) map.setView([focus.latitude, focus.longitude], 18);
    else if (Number.isFinite(south)) map.fitBounds([[south, west], [north, east]], {padding:[45,45], maxZoom:18, animate:false});
    else if (plannedFix) map.fitBounds(latLng(...plannedFix.coordinate).toBounds(Math.max(50, 2 * plannedFix.accuracy)), {padding:[24,24], maxZoom:18, animate:false});
    else map.setView([15.3918,73.8785],16);
  },[map,south,north,west,east,focus,reset,tracking,plannedFix]);
  useEffect(() => {
    if (!fix || !follow || !freshFix(fix)) return;
    if (usableFix(fix)) map.setView(fix.coordinate, Math.max(map.getZoom(),18), {animate:false});
    else map.fitBounds(latLng(...fix.coordinate).toBounds(2 * fix.accuracy), {padding:[24,24], maxZoom:17, animate:false});
  },[map,fix,follow,reset]);
  useEffect(()=>{const observer=new ResizeObserver(()=>map.invalidateSize());observer.observe(map.getContainer());return()=>observer.disconnect();},[map]);
  return null;
}

// Put each time label on a stretch that distinguishes the route from its neighbours.
function labelPoint(option: RouteOption, choices: RouteOption[]): Coordinate {
  const line = option.route.coordinates;
  const others = choices.filter(other => other.id !== option.id);
  let best = line[0], bestScore = -Infinity;
  let along = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i-1], b = line[i], length = distance(a,b);
    const point: Coordinate = [(a[0]+b[0])/2, (a[1]+b[1])/2];
    const fromStart = along + length / 2;
    const fromEnd = option.route.mappedDistanceMeters - fromStart;
    const separation = Math.min(120, ...others.map(other => projectOnRoute(point, other.route.coordinates).offRouteMeters));
    const score = Math.min(separation, fromStart, fromEnd) + Math.min(fromStart, fromEnd) * .05;
    if (score > bestScore) { best = point; bestScore = score; }
    along += length;
  }
  return best;
}

export default function CampusMap({locations,edges,route,options=[],selectedId,onSelectOption,sourceId,destinationId,onDestination,focus,fix,plannedFix,onWalkwaySelect,selectedWayId}: {
  locations:CampusLocation[];edges:LabeledWalkway[];route:Route|null;sourceId?:number;destinationId?:number;
  options?:RouteOption[];selectedId?:string;onSelectOption?:(id:string)=>void;
  onDestination?:(id:number)=>void;focus?:CampusLocation;fix?:GPSFix|null;plannedFix?:GPSFix|null;onWalkwaySelect?:(id:number)=>void;selectedWayId?:number;
}) {
  const [showPaths,setShowPaths]=useState(true),[reset,setReset]=useState(0),[tileError,setTileError]=useState(false),[follow,setFollow]=useState(true);
  const [base, setBase] = useState<FeatureCollection | null>(null);
  const missingTiles = useRef(new Set<HTMLElement>());
  function clearTile(tile: HTMLElement) {
    if (missingTiles.current.delete(tile)) setTileError(missingTiles.current.size > 0);
  }
  useEffect(() => {
    if (!tileError || base) return;
    let active = true;
    import('./campus-base.json').then(module => {
      if (active) setBase(module.default as FeatureCollection);
    }).catch(() => {});
    return () => { active = false; };
  }, [tileError, base]);
  const projection=route&&fix&&usableFix(fix)?projectOnRoute(fix.coordinate,route.coordinates):null;
  const traveled:Coordinate[]=projection&&route?[...route.coordinates.slice(0,projection.segmentIndex+1),projection.coordinate]:[];
  const reportedPath = edges.find(edge => edge.sourceNote && route?.wayIds.includes(edge.id));
  const best = options[0];
  const alternativeSelected = !!best && selectedId !== best.id;
  const rankLabel = best?.route.routingMode === 'SHORTEST' ? 'Shortest' : best?.route.routingMode === 'FASTEST' ? 'Fastest' : 'Recommended';
  const start = route?.coordinates[0];
  const end=route?.coordinates.at(-1);
  const position = fix ?? plannedFix;
  const markerGroups = new Map<string, CampusLocation[]>();
  for (const location of locations.filter(place => place.mapped)) {
    const key = `${location.latitude},${location.longitude}`;
    const group = markerGroups.get(key) ?? [];
    group.push(location);
    markerGroups.set(key, group);
  }
  return <div className="map-wrap">
    {/* Leaflet can finish an animated zoom after this page has removed the map. */}
    <MapContainer center={[15.3918,73.8785]} zoom={16} scrollWheelZoom zoomAnimation={false} className="campus-map" aria-label="Interactive BITS Goa walking map">
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} eventHandlers={{
        tileerror:event=>{missingTiles.current.add(event.tile);setTileError(true);},
        tileload:event=>clearTile(event.tile), tileunload:event=>clearTile(event.tile),
      }}/>
      {base && <Pane name="local-campus-base" style={{zIndex:190, pointerEvents:'none'}}>
        <GeoJSON data={base} interactive={false} style={feature => {
          const kind = feature?.properties?.kind;
          return {color:kind === 'building' ? '#b7b1a5' : '#adc3a3',weight:1,
            fillColor:kind === 'building' ? '#dcd6ca' : kind === 'green' ? '#d3e4c8' : '#f2f2e7',fillOpacity:1};
        }}/>
      </Pane>}
      <Viewport routes={options.length ? options.map(option => option.route) : route ? [route] : []} focus={focus} reset={reset} fix={fix} plannedFix={plannedFix} walkway={selectedWayId !== undefined ? edges.find(edge => edge.id === selectedWayId) : undefined} follow={follow} onDrag={()=>setFollow(false)}/>
      <Pane name="campus-paths" style={{zIndex:370}}>{edges.filter(edge => showPaths || edge.id === selectedWayId).map(edge => {
        const selected = edge.id === selectedWayId;
        const level = edge.effectiveCongestionLevel ?? edge.congestionLevel;
        const crowded = level !== 'LOW';
        const live = edge.liveCongestionLevel;
        let color = live ? '#478878' : '#6a8f80';
        if (crowded) color = level === 'HIGH' ? '#bc5b28' : '#c39437';
        if (edge.blocked) color = '#cc5850';
        if (selected) color = '#126eb0';
        const weight = selected ? 8 : edge.blocked ? 6 : crowded ? 13 : 3;
        return <Polyline key={edge.id} positions={edge.coordinates}
          pathOptions={{color, weight, opacity: selected || edge.blocked ? .95 : crowded ? .8 : live ? .75 : .4,
            dashArray: edge.blocked ? '7 7' : (edge.sourceUrl || edge.sourceNote) && !crowded ? '4 5' : undefined}}
          eventHandlers={{click:()=>onWalkwaySelect?.(edge.id)}}>
          <Tooltip sticky>{edge.label} · {Math.round(edge.distanceMeters)} m<br/>{edge.sourceNote ? 'Student-reported footpath' : edge.pathType} · #{edge.id}
            <br/>{edge.blocked ? 'Reported closed' : live ? 'Live congestion · ' + live.toLowerCase() : 'Live congestion unavailable'}
            {edge.congestionLevel !== 'LOW' && <><br/>Reported congestion · {edge.congestionLevel.toLowerCase()}</>}
          </Tooltip>
        </Polyline>;
      })}</Pane>
      <Pane name="campus-alternatives" style={{zIndex:380}}>
        {options.filter(option => option.id !== selectedId).map(option =>
          <Fragment key={option.id}>
            <Polyline positions={option.route.coordinates} interactive={false} pathOptions={{color:'white',weight:9,opacity:.95}}/>
            <Polyline positions={option.route.coordinates} pathOptions={{color:'#637d9a',weight:5,opacity:1}}/>
            <Polyline positions={option.route.coordinates} className="alternative-hit" pathOptions={{color:'transparent',weight:16}}
              eventHandlers={{click:()=>onSelectOption?.(option.id)}}><Tooltip sticky>{option.label} · {option.route.estimatedTimeMinutes} min</Tooltip></Polyline>
          </Fragment>)}
      </Pane>
      <Pane name="campus-selected-route" style={{zIndex:390}}>
        {route && route.coordinates.length > 1 && <>
          <Polyline positions={route.coordinates} interactive={false} pathOptions={{color:'white',weight:9,opacity:.95}}/>
          <Polyline positions={route.coordinates} interactive={false} pathOptions={{color:'#216c50',weight:5,opacity:1}}/>
          {options.length > 1 && <Polyline positions={route.coordinates} bubblingMouseEvents={false}
            className="selected-walk-hit" pathOptions={{color:'transparent',weight:16}}>
            <Tooltip sticky>{alternativeSelected ? 'Selected alternative' : rankLabel} · {route.estimatedTimeMinutes} min</Tooltip>
          </Polyline>}
          {traveled.length>1 && <Polyline positions={traveled} interactive={false} pathOptions={{color:'#9caaa0',weight:5}}/>}
        </>}
      </Pane>
      {options.length > 1 && options.map(option => <CircleMarker key={option.id} center={labelPoint(option,options)} radius={0} interactive={false}>
        <Tooltip permanent interactive direction="center" className="route-time-pill">
          <button type="button" aria-pressed={selectedId === option.id} aria-label={`Show ${option.label}, ${option.route.estimatedTimeMinutes} minutes`}
            onClick={() => onSelectOption?.(option.id)}>{option.route.estimatedTimeMinutes} min</button>
        </Tooltip>
      </CircleMarker>)}
      {start && route && !fix && route.startAccessDistanceMeters > 8 &&
        <CircleMarker center={start} radius={7} pathOptions={{color:'#216c50',fillColor:'white',fillOpacity:1,weight:3}}>
          <Tooltip>Join the mapped path here · approach about {Math.round(route.startAccessDistanceMeters)} m</Tooltip>
        </CircleMarker>}
      {end&&route&&route.destinationAccessDistanceMeters>8&&<CircleMarker center={end} radius={7} pathOptions={{color:'#a76721',fillColor:'white',fillOpacity:1,weight:3}}><Tooltip>Mapped arrival point · entrance approach about {Math.round(route.destinationAccessDistanceMeters)} m</Tooltip></CircleMarker>}
      {Array.from(markerGroups, ([key, group]) => {
        const source = !fix ? group.find(place => place.id === sourceId) : undefined;
        const destination = group.find(place => place.id === destinationId);
        const focused = group.find(place => place.id === focus?.id);
        const selected = destination ?? source ?? focused ?? group[0];
        const showLabel = Boolean(source || destination || focused);
        return <CircleMarker key={key} center={[selected.latitude, selected.longitude]} radius={source || destination ? 9 : 5} pathOptions={{color:'white',fillColor:destination?'#d08944':source?'#216c50':'#567567',weight:3,fillOpacity:1}}>
          <Tooltip key={`${selected.id}-${showLabel}`} permanent={showLabel} direction="top" offset={[0,-9]} className="location-label">{source && !destination ? 'Start · ' : ''}{selected.name}</Tooltip>
          <Popup>{group.map(place => <div key={place.id}>
            <strong>{place.name}</strong>
            <p>{place.description}</p>
            {onDestination && <button className="map-popup-button" aria-label={`Navigate to ${place.name}`} onClick={() => onDestination(place.id)}>Navigate here →</button>}
          </div>)}</Popup>
        </CircleMarker>;
      })}
      {position && <>
        <Circle center={position.coordinate} radius={position.accuracy} pathOptions={{color:'#207dc1',weight:1,fillOpacity:.1}}/>
        <CircleMarker center={position.coordinate} radius={8} pathOptions={{color:'white',weight:3,fillColor:'#1683d8',fillOpacity:1}}>
          <Tooltip direction="top" permanent>{fix ? 'GPS' : 'Detected location'} ±{formatDistance(position.accuracy)}{fix?.heading != null && <span className="gps-heading" style={{transform:`rotate(${fix.heading}deg)`}}>↑</span>}</Tooltip>
        </CircleMarker>
      </>}
    </MapContainer>
    <div className="map-tools"><button title={fix ? 'Follow my GPS position' : selectedWayId !== undefined ? 'Fit selected path' : plannedFix && !route ? 'Show detected location' : 'Fit route'} aria-label="Recenter map" onClick={()=>{setFollow(true);setReset(r=>r+1);}}><Crosshair size={18}/></button><button title="Toggle mapped paths" aria-label="Toggle mapped paths" aria-pressed={showPaths} onClick={()=>setShowPaths(!showPaths)} className={showPaths?'active':''}><Layers size={18}/></button></div>
    {tileError&&<div className="map-notice">Some map tiles are unavailable. {base ? 'Showing saved campus outlines.' : 'Showing mapped paths.'}</div>}
    <div className="map-legend"><span><i className="legend-line green"/>{alternativeSelected ? 'Selected alternative' : best ? rankLabel : 'Route'}</span>{options.length > 1 && <span><i className="legend-line alternative"/>Alternative</span>}<span><i className="legend-line amber"/>Congestion</span><span><i className="legend-line red"/>Closure</span></div>
    {alternativeSelected && <button type="button" className="restore-recommended" onClick={() => onSelectOption?.(best.id)}>
      Use {rankLabel.toLowerCase()} · {Math.round(best.route.totalDistanceMeters)} m
    </button>}
    <div className="map-footnote"><MapPin size={12}/> {reportedPath ? reportedPath.name + ' · student-reported' : route?.geometrySource === 'OSM_AND_CAMPUS_WALKING_NETWORK' ? 'B-Dome passage · approximate alignment' : 'Mapped walking paths · entrances may be unmapped'}</div>
  </div>;
}
