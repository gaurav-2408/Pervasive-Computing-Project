import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Clock3, FlaskConical, MapPin, Search, ShieldCheck, TrafficCone } from 'lucide-react';
import { matchesWalkway, type LabeledWalkway } from './walkwayLabels';
import LiveCongestionSummary from './LiveCongestionSummary';
import { api } from './api';
import { campusInputTime } from './time';
import CampusMap from './CampusMap';
import type { CampusLocation, Congestion, Walkway } from './types';

function PathEditor({ edge, onChange, onShow }: {
  edge: LabeledWalkway; onChange: (edge: Walkway) => void; onShow: (id: number) => void;
}) {
  const [draft, setDraft] = useState<Walkway>(edge);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => setDraft(previous => ({ ...previous, blocked: edge.blocked, congestionLevel: edge.congestionLevel })), [edge.blocked, edge.congestionLevel]);
  const dirty = draft.blocked !== edge.blocked || draft.congestionLevel !== edge.congestionLevel;
  async function save() {
    setBusy(true);
    setError('');
    try {
      const updated = await api.updateWalkway(draft);
      setDraft(updated);
      onChange(updated);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  return <tr>
    <td>
      <div className="path-name"><strong>{edge.label}</strong></div>
      <small>{edge.sourceNote ? 'Student-reported footpath' : edge.pathType} · {Math.round(edge.distanceMeters)} m · #{edge.id}</small>
      <small>{edge.liveCongestionLevel ? 'Live pace · ' + edge.liveCongestionLevel.toLowerCase() : 'Live pace unavailable'}</small>
      <button type="button" className="text-button path-preview" aria-label={'Show ' + edge.label + ' on map'} onClick={() => onShow(edge.id)}><MapPin size={13}/> Show on map</button>
      {error && <p className="form-error" role="alert">{error}</p>}
    </td>
    <td><label className="toggle-label"><input aria-label={`Close mapped way ${edge.id}`} type="checkbox" checked={draft.blocked} disabled={busy} onChange={e=>setDraft({...draft,blocked:e.target.checked})}/><span className="toggle-track"/><span>{draft.blocked?'Closed':'Open'}</span></label></td>
    <td><select aria-label={`Congestion for way ${edge.id}`} value={draft.congestionLevel} disabled={busy} onChange={e=>setDraft({...draft,congestionLevel:e.target.value as Congestion})}><option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option></select></td>
    <td><button className="secondary" disabled={busy||!dirty} onClick={save}>{busy?'Saving…':dirty?'Apply':'Applied'}</button></td>
  </tr>;
}
export default function SimulatorPage({edges,locations,simulatedAt,onSimulatedAt,onEdgeChange,onNavigate,liveUnavailable}:{
  edges:LabeledWalkway[];liveUnavailable:boolean;locations:CampusLocation[];simulatedAt:string;onSimulatedAt:(value:string)=>void;onEdgeChange:(edge:Walkway)=>void;onNavigate:()=>void;
}) {
  const [draftTime,setDraftTime]=useState(simulatedAt||campusInputTime(new Date())),[search,setSearch]=useState(''),[filter,setFilter]=useState('ALL'),[selected,setSelected]=useState<number>();
  const mapSection = useRef<HTMLElement>(null);
  const selectedWay = edges.find(edge => edge.id === selected);
  const filtered = edges.filter(edge =>
    (selected === undefined || edge.id === selected) && matchesWalkway(edge, search) &&
    (filter === 'ALL' || (filter === 'BLOCKED' ? edge.blocked : !edge.blocked && (edge.effectiveCongestionLevel ?? edge.congestionLevel) !== 'LOW'))
  ).sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }) || a.id - b.id);
  function selectWay(id: number) {
    setSelected(id);
    setSearch('');
    setFilter('ALL');
  }
  function previewWay(id: number) {
    selectWay(id);
    mapSection.current?.scrollIntoView({ block: 'center' });
  }
  return <>
    <div className="simulator-intro"><FlaskConical size={21}/><p>Manually report conditions on actual mapped ways. Every routing mode avoids closed ways. Other open sessions refresh reports every 15 seconds.</p><button className="text-button" onClick={onNavigate}>View routes <ArrowRight size={15}/></button></div>
    <div className="simulator-top"><section className="panel time-simulator"><div className="section-title"><span className="icon-box"><Clock3 size={18}/></span><h2>Try a different time</h2></div><p>Time simulation applies to planned journeys. Live GPS navigation always uses the current time.</p><form onSubmit={e=>{e.preventDefault();onSimulatedAt(draftTime);}}><label htmlFor="simulated-time">Campus date & time · IST</label><div><input id="simulated-time" required type="datetime-local" min="2000-01-01T00:00" max="2100-12-31T23:59" value={draftTime} onChange={e=>setDraftTime(e.target.value)}/><button className="primary">Apply time</button></div></form><div className="time-presets"><button onClick={()=>{const time='2026-09-07T13:42';setDraftTime(time);onSimulatedAt(time);}}>Try Monday, 1:42 PM</button>{simulatedAt&&<button onClick={()=>{onSimulatedAt('');setDraftTime(campusInputTime(new Date()));}}>Use current time</button>}</div></section>
    <section className="panel condition-overview"><h2>Mapped walking network</h2><div><span className="condition-stat-icon"><ShieldCheck size={22}/></span><strong>{edges.filter(e=>!e.blocked).length}</strong><span>open mapped ways</span></div><div><span className="condition-stat-icon amber-icon"><TrafficCone size={22}/></span><strong>{edges.filter(e=>e.blocked).length}</strong><span>reported closures</span></div><LiveCongestionSummary ways={edges} unavailable={liveUnavailable}/></section></div>
    <p className="navigation-help">Select a line on the map or use Show on map beside a path. Unnamed paths are described by nearby campus landmarks. A closure applies to the whole highlighted line.</p>
    <section className="panel walkway-map" ref={mapSection} aria-label="Simulator path map">{selectedWay && <div className="path-map-heading"><MapPin size={16}/><strong>{selectedWay.label}</strong><span>{Math.round(selectedWay.distanceMeters)} m</span></div>}<CampusMap locations={locations} edges={edges} route={null} selectedWayId={selected} onWalkwaySelect={selectWay}/></section>
    <section className="panel paths-panel"><div className="paths-toolbar"><div><h2>Mapped paths & campus roads</h2><p>{selectedWay ? selectedWay.label + ' · #' + selectedWay.id : filtered.length + ' of ' + edges.length + ' mapped paths'}</p>{selectedWay&&<button className="text-button" onClick={()=>setSelected(undefined)}>Show all paths</button>}</div><div className="path-filters"><div className="search-field"><Search size={15}/><input aria-label="Search mapped paths" placeholder="Landmark, path type or ID…" value={search} onChange={e=>{setSelected(undefined);setSearch(e.target.value);}}/></div><select aria-label="Filter path conditions" value={filter} onChange={e=>{setSelected(undefined);setFilter(e.target.value);}}><option value="ALL">All paths</option><option value="BLOCKED">Closed</option><option value="CONGESTED">Congested</option></select></div></div>
    <div className="table-scroll"><table className="paths-table"><thead><tr><th>MAPPED WAY</th><th>PATH STATUS</th><th>REPORTED CONGESTION</th><th>UPDATE</th></tr></thead><tbody>{filtered.map(edge=><PathEditor key={edge.id} edge={edge} onChange={onEdgeChange} onShow={previewWay}/>)}</tbody></table>{!filtered.length&&<div className="empty-state"><h2>No matching paths.</h2></div>}</div></section>
  </>;
}
