import { useState } from 'react';
import { ArrowUpRight, BookOpen, Building2, Coffee, Dumbbell, HeartPulse, House, MapPin, Search, Trees } from 'lucide-react';
import CampusMap from './CampusMap';
import type { LabeledWalkway } from './walkwayLabels';
import type { CampusLocation } from './types';

const categories: Record<string, string> = { ALL: 'All places', ACADEMIC: 'Academic', LIBRARY: 'Library', DINING: 'Dining', HOSTEL: 'Hostels', RECREATION: 'Recreation', HEALTH: 'Health', ENTRANCE: 'Entrances', LANDMARK: 'Landmarks', SERVICE: 'Campus services' };
function PlaceIcon({ type }: { type: string }) { const Icon = type === 'LIBRARY' ? BookOpen : type === 'DINING' ? Coffee : type === 'HOSTEL' ? House : type === 'HEALTH' ? HeartPulse : type === 'RECREATION' ? Dumbbell : type === 'LANDMARK' ? Trees : Building2; return <Icon size={23} strokeWidth={1.5} />; }
const searchText = (value: string) => value.toLowerCase().replace(/[\s-]+/g, '');

export default function LocationsPage({ locations, edges, onNavigate }: { locations: CampusLocation[]; edges: LabeledWalkway[]; onNavigate: (id: number) => void }) {
  const [search, setSearch] = useState('');
  const [type, setType] = useState('ALL');
  const [focus, setFocus] = useState<CampusLocation>();
  const query = searchText(search);
  const filtered = locations.filter(l => (type === 'ALL' || l.type === type) && searchText(`${l.name} ${l.description}`).includes(query));
  return <>
    <div className="directory-toolbar"><div className="search-field"><Search size={17} /><input aria-label="Search campus locations" placeholder="Search buildings, hostels, and more…" value={search} onChange={e => setSearch(e.target.value)} /></div><label className="category-select"><span>Category</span><select aria-label="Category" value={type} onChange={e => setType(e.target.value)}>{Object.entries(categories).map(([key, name]) => <option value={key} key={key}>{name}</option>)}</select></label></div>
    <div className="directory-grid"><div><div className="list-heading"><span>EXPLORE CAMPUS</span><span>{filtered.length} places</span></div><div className="location-cards">{filtered.map(l => <article key={l.id} className={`panel location-card ${focus?.id === l.id ? 'focused' : ''}`}><div className="location-card-head"><span className={`place-icon type-${l.type.toLowerCase()}`}><PlaceIcon type={l.type} /></span><span className="place-type">{categories[l.type]}</span></div><h2>{l.name}</h2><p>{l.description}</p>{!l.mapped&&<p className="unverified-note">Unverified demo pin. Navigation awaits a confirmed location.</p>}<div className="location-card-actions"><button className="text-button" disabled={!l.mapped} onClick={() => setFocus(l)}><MapPin size={13} /> Show on map</button><button className="location-go" disabled={!l.mapped} aria-label={`Navigate to ${l.name}`} title={`Navigate to ${l.name}`} onClick={() => onNavigate(l.id)}><ArrowUpRight size={18} /></button></div></article>)}</div>{!filtered.length && <div className="panel empty-state"><Search size={28} /><h2>No matching places.</h2><p>Try a different name or category.</p><button className="secondary" onClick={() => { setSearch(''); setType('ALL'); }}>Clear filters</button></div>}</div><section className="panel directory-map"><div className="map-heading"><div><MapPin size={17} /><h2>{focus?.name ?? 'Campus at a glance'}</h2></div></div><CampusMap locations={locations} edges={edges} route={null} focus={focus} onDestination={onNavigate} /></section></div>
  </>;
}
