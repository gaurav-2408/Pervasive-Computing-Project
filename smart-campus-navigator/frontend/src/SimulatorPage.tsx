import { useState } from 'react';
import { ArrowRight, Clock3, FlaskConical, Search, ShieldCheck, TrafficCone } from 'lucide-react';
import { api } from './api';
import { campusInputTime } from './time';
import type { CampusLocation, Congestion, Edge } from './types';

function PathEditor({ edge, locations, onChange }: { edge: Edge; locations: CampusLocation[]; onChange: (edge: Edge) => void }) {
  const [draft, setDraft] = useState(edge);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const name = (id: number) => locations.find(l => l.id === id)?.name ?? String(id);
  const dirty = draft.blocked !== edge.blocked || draft.congestionLevel !== edge.congestionLevel;
  const save = async () => {
    setBusy(true); setError('');
    try { const updated = await api.updateEdge(draft); setDraft(updated); onChange(updated); setSaved(true); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return <tr><td><div className="path-name"><strong>{name(edge.sourceLocationId)}</strong><span>↔</span><strong>{name(edge.destinationLocationId)}</strong></div><small>Path {String(edge.id).padStart(2, '0')} · {edge.distanceMeters} m · {edge.estimatedWalkingTimeMinutes} min base walk</small>{error && <p className="form-error" role="alert">{error}</p>}</td><td><label className="toggle-label"><input aria-label={`Block path ${edge.id}`} type="checkbox" checked={draft.blocked} disabled={busy} onChange={e => { setDraft({ ...draft, blocked: e.target.checked }); setSaved(false); }} /><span className="toggle-track" /><span className={draft.blocked ? 'blocked-label' : ''}>{draft.blocked ? 'Blocked' : 'Open'}</span></label></td><td><select aria-label={`Congestion for path ${edge.id}`} className={`congestion-select congestion-${draft.congestionLevel.toLowerCase()}`} value={draft.congestionLevel} disabled={busy} onChange={e => { setDraft({ ...draft, congestionLevel: e.target.value as Congestion }); setSaved(false); }}><option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option></select></td><td><button className={`secondary save-path ${dirty ? 'unsaved' : ''}`} disabled={busy || !dirty} onClick={save}>{busy ? 'Saving…' : dirty ? 'Apply' : saved ? 'Saved' : 'Applied'}</button></td></tr>;
}

export default function SimulatorPage({ edges, locations, simulatedAt, onSimulatedAt, onEdgeChange, onNavigate }: {
  edges: Edge[]; locations: CampusLocation[]; simulatedAt: string; onSimulatedAt: (value: string) => void;
  onEdgeChange: (edge: Edge) => void; onNavigate: () => void;
}) {
  const [draftTime, setDraftTime] = useState(simulatedAt || campusInputTime(new Date()));
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('ALL');
  const filtered = edges.filter(e => {
    const names = `${locations.find(l => l.id === e.sourceLocationId)?.name} ${locations.find(l => l.id === e.destinationLocationId)?.name}`;
    return names.toLowerCase().includes(search.toLowerCase()) && (filter === 'ALL' || (filter === 'BLOCKED' ? e.blocked : !e.blocked && e.congestionLevel !== 'LOW'));
  });
  return <>
    <div className="simulator-intro"><FlaskConical size={21} /><p>Conditions here are simulated. Apply a change to update walking routes immediately.</p><button className="text-button" onClick={onNavigate}>View routes <ArrowRight size={15} /></button></div>
    <div className="simulator-top"><section className="panel time-simulator"><div className="section-title"><span className="icon-box"><Clock3 size={18} /></span><h2>Try a different time</h2></div><p>Test which class is next and when you should leave.</p><form onSubmit={e => { e.preventDefault(); onSimulatedAt(draftTime); }}><label htmlFor="simulated-time">Campus date & time · IST</label><div><input id="simulated-time" required type="datetime-local" min="2000-01-01T00:00" max="2100-12-31T23:59" value={draftTime} onChange={e => setDraftTime(e.target.value)} /><button className="primary">Apply time</button></div></form><div className="time-presets"><button onClick={() => { const time = '2026-09-07T13:42'; setDraftTime(time); onSimulatedAt(time); }}>Try Monday, 1:42 PM</button>{simulatedAt && <button onClick={() => { onSimulatedAt(''); setDraftTime(campusInputTime(new Date())); }}>Use current time</button>}</div></section>
      <section className="panel condition-overview"><h2>Campus conditions</h2><div><span className="condition-stat-icon"><ShieldCheck size={22} /></span><strong>{edges.filter(e => !e.blocked).length}</strong><span>open paths</span></div><div><span className="condition-stat-icon amber-icon"><TrafficCone size={22} /></span><strong>{edges.filter(e => e.blocked).length}</strong><span>blocked paths</span></div><p>{edges.filter(e => !e.blocked && e.congestionLevel !== 'LOW').length} open paths have medium or high congestion.</p></section></div>
    <section className="panel paths-panel"><div className="paths-toolbar"><div><h2>Walking paths</h2><p>All connections are walkable in both directions.</p></div><div className="path-filters"><div className="search-field"><Search size={15} /><input aria-label="Search campus paths" placeholder="Find a path…" value={search} onChange={e => setSearch(e.target.value)} /></div><select aria-label="Filter path conditions" value={filter} onChange={e => setFilter(e.target.value)}><option value="ALL">All paths</option><option value="BLOCKED">Blocked</option><option value="CONGESTED">Congested</option></select></div></div><div className="table-scroll"><table className="paths-table"><thead><tr><th>CONNECTION</th><th>PATH STATUS</th><th>CONGESTION</th><th><span className="sr-only">Save change</span></th></tr></thead><tbody>{filtered.map(edge => <PathEditor key={edge.id} edge={edge} locations={locations} onChange={onEdgeChange} />)}</tbody></table>{!filtered.length && <div className="empty-state"><h2>No matching paths.</h2><p>Try a different search or condition.</p></div>}</div></section>
    <div className="info-note"><FlaskConical size={17} /><p>For a rerouting demo, change B-Dome ↔ LT-3 from high to low congestion. Compare the smart route from Library to LT-3 before and after.</p></div>
  </>;
}
