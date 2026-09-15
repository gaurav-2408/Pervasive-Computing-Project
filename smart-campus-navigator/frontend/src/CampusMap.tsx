import { useEffect, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Polyline, Popup, Tooltip, useMap } from 'react-leaflet';
import { Crosshair, Layers, MapPin } from 'lucide-react';
import type { CampusLocation, Edge, Route } from './types';

function Viewport({ route, focus, reset }: { route: Route | null; focus?: CampusLocation; reset: number }) {
  const map = useMap();
  useEffect(() => {
    if (focus) map.setView([focus.latitude, focus.longitude], 18);
    else if (route && route.coordinates.length > 1) map.fitBounds(route.coordinates, { padding: [70, 70], maxZoom: 18 });
    else map.setView([15.3918, 73.8785], 16);
  }, [map, route, focus, reset]);
  useEffect(() => { const observer = new ResizeObserver(() => map.invalidateSize()); observer.observe(map.getContainer()); return () => observer.disconnect(); }, [map]);
  return null;
}

export default function CampusMap({ locations, edges, route, sourceId, destinationId, onDestination, focus }: {
  locations: CampusLocation[]; edges: Edge[]; route: Route | null; sourceId?: number; destinationId?: number;
  onDestination?: (id: number) => void; focus?: CampusLocation;
}) {
  const [showPaths, setShowPaths] = useState(true);
  const [reset, setReset] = useState(0);
  const [tileError, setTileError] = useState(false);
  return <div className="map-wrap">
    <MapContainer center={[15.3918, 73.8785]} zoom={16} scrollWheelZoom className="campus-map" aria-label="Interactive BITS Goa campus map">
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} eventHandlers={{ tileerror: () => setTileError(true), tileload: () => setTileError(false) }} />
      <Viewport route={route} focus={focus} reset={reset} />
      {showPaths && edges.map(edge => {
        const a = locations.find(l => l.id === edge.sourceLocationId); const b = locations.find(l => l.id === edge.destinationLocationId);
        if (!a || !b) return null;
        return <Polyline key={edge.id} positions={[[a.latitude, a.longitude], [b.latitude, b.longitude]]} pathOptions={{ color: edge.blocked ? '#cc5850' : edge.congestionLevel === 'HIGH' ? '#d28935' : edge.congestionLevel === 'MEDIUM' ? '#c8ab67' : '#768f80', weight: edge.blocked ? 4 : 3, opacity: edge.blocked || edge.congestionLevel === 'HIGH' ? 0.85 : 0.4, dashArray: edge.blocked ? '7 7' : undefined }}><Tooltip>{a.name} ↔ {b.name} · {edge.blocked ? 'Blocked' : `${edge.congestionLevel.toLowerCase()} congestion`}</Tooltip></Polyline>;
      })}
      {route && <><Polyline positions={route.coordinates} pathOptions={{ color: 'white', weight: 10, opacity: 0.9 }} /><Polyline positions={route.coordinates} pathOptions={{ color: '#216c50', weight: 5, opacity: 1 }} /></>}
      {locations.map(location => {
        const source = sourceId === location.id; const destination = destinationId === location.id;
        return <CircleMarker key={location.id} center={[location.latitude, location.longitude]} radius={source || destination ? 9 : 5} pathOptions={{ color: 'white', fillColor: destination ? '#d08944' : source ? '#216c50' : '#567567', weight: 3, fillOpacity: 1 }}>
          <Tooltip permanent={source || destination || focus?.id === location.id} direction="top" offset={[0, -9]} className="location-label">{source ? 'You · ' : ''}{location.name}</Tooltip>
          <Popup><strong>{location.name}</strong><p>{location.description}</p>{onDestination && <button className="map-popup-button" onClick={() => onDestination(location.id)}>Navigate here →</button>}</Popup>
        </CircleMarker>;
      })}
    </MapContainer>
    <div className="map-tools"><button title="Recenter map" aria-label="Recenter map" onClick={() => setReset(r => r + 1)}><Crosshair size={18} /></button><button title="Toggle campus paths" aria-label="Toggle campus paths" aria-pressed={showPaths} onClick={() => setShowPaths(!showPaths)} className={showPaths ? 'active' : ''}><Layers size={18} /></button></div>
    {tileError && <div className="map-notice">Map tiles are unavailable. Campus paths and locations are still shown.</div>}
    <div className="map-legend"><span><i className="legend-line green" />Recommended</span><span><i className="legend-line amber" />Congested</span><span><i className="legend-line red" />Blocked</span></div>
    <div className="map-footnote"><MapPin size={12} /> Approximate campus paths · for demonstration</div>
  </div>;
}
