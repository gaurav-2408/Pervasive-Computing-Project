import { useState } from 'react';
import { ArrowUpRight, BookOpen, Building2, Coffee, Dumbbell, HeartPulse, House, MapPin, Search, Trees } from 'lucide-react';
import CampusMap from './CampusMap';
import type { CampusLocation, Edge } from './types';

const categories: Record<string, string> = { ALL: 'All places', ACADEMIC: 'Academic', LIBRARY: 'Library', DINING: 'Dining', HOSTEL: 'Hostels', RECREATION: 'Recreation', HEALTH: 'Health', ENTRANCE: 'Entrances', LANDMARK: 'Landmarks' };
function PlaceIcon({ type }: { type: string }) { const Icon = type === 'LIBRARY' ? BookOpen : type === 'DINING' ? Coffee : type === 'HOSTEL' ? House : type === 'HEALTH' ? HeartPulse : type === 'RECREATION' ? Dumbbell : type === 'LANDMARK' ? Trees : Building2; return <Icon size={23} strokeWidth={1.5} />; }
export default function LocationsPage({ locations, edges, onNavigate }: { locations: CampusLocation[]; edges: Edge[]; onNavigate: (id: number) => void }) {
  const [search, setSearch] = useState('');
  const [type, setType] = useState('ALL');
  const [focus, setFocus] = useState<CampusLocation>();
  const filtered = locations.filter(l => (type === 'ALL' || l.type === type) && `${l.name} ${l.description}`.toLowerCase().includes(search.toLowerCase().trim()));
  return <>
    <div className="directory-toolbar"><div className="search-field"><Search size={17} /><input aria-label="Search campus locations" placeholder="Search buildings, hostels, and more…" value={search} onChange={e => setSearch(e.target.value)} /></div><label className="category-select"><span>Category</span><select value={type} onChange={e => setType(e.target.value)}>{Object.entries(categories).map(([key, name]) => <option value={key} key={key}>{name}</option>)}</select></label></div>
    <div className="directory-grid"><div><div className="list-heading"><span>EXPLORE CAMPUS</span><span>{filtered.length} places</span></div><div className="location-cards">{filtered.map(l => <article key={l.id} className={`panel location-card ${focus?.id === l.id ? 'focused' : ''}`}><div className="location-card-head"><span className={`place-icon type-${l.type.toLowerCase()}`}><PlaceIcon type={l.type} /></span><span className="place-type">{categories[l.type]}</span></div><h2>{l.name}</h2><p>{l.description}</p><div className="location-card-actions"><button className="text-button" onClick={() => setFocus(l)}><MapPin size={13} /> Show on map</button><button className="location-go" aria-label={`Navigate to ${l.name}`} title={`Navigate to ${l.name}`} onClick={() => onNavigate(l.id)}><ArrowUpRight size={18} /></button></div></article>)}</div>{!filtered.length && <div className="panel empty-state"><Search size={28} /><h2>No matching places.</h2><p>Try a different name or category.</p><button className="secondary" onClick={() => { setSearch(''); setType('ALL'); }}>Clear filters</button></div>}</div><section className="panel directory-map"><div className="map-heading"><div><MapPin size={17} /><h2>{focus?.name ?? 'Campus at a glance'}</h2></div></div><CampusMap locations={locations} edges={edges} route={null} focus={focus} onDestination={onNavigate} /></section></div>
  </>;
}
