import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDownUp, ArrowRight, ArrowUpRight, CalendarDays, Check, ChevronRight, Clock3, Compass, FlaskConical, Footprints, GraduationCap, LayoutGrid, MapPin, Navigation, RefreshCw, Route as RouteIcon, Sparkles, Trees, TriangleAlert, X } from 'lucide-react';
import { api } from './api';
import CampusMap from './CampusMap';
import { clockTime, dayDate } from './time';
import SchedulePage from './SchedulePage';
import LocationsPage from './LocationsPage';
import SimulatorPage from './SimulatorPage';
import { useCampusTools } from './useCampusTools';
import type { AppInfo, CampusLocation, Edge, Recommendation, Route, RoutingMode, Schedule, Student } from './types';

type Page = 'navigation' | 'schedule' | 'locations' | 'simulator';
const modes: { id: RoutingMode; label: string; description: string }[] = [
  { id: 'CONTEXT_AWARE', label: 'Smart route', description: 'Distance, time & campus conditions' },
  { id: 'SHORTEST', label: 'Shortest', description: 'The least walking distance' },
  { id: 'FASTEST', label: 'Fastest', description: 'The lowest estimated travel time' },
];
const pages = [{ id: 'navigation', title: 'Navigation', icon: Navigation }, { id: 'schedule', title: 'My schedule', icon: CalendarDays }, { id: 'locations', title: 'Campus locations', icon: LayoutGrid }, { id: 'simulator', title: 'Context simulator', icon: FlaskConical }] as const;

export default function App() {
  const [page, setPage] = useState<Page>('navigation');
  const [locations, setLocations] = useState<CampusLocation[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [student, setStudent] = useState<Student | null>(null);
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [sourceId, setSourceId] = useState(1);
  const [destinationId, setDestinationId] = useState(5);
  const [mode, setMode] = useState<RoutingMode>('CONTEXT_AWARE');
  const [routes, setRoutes] = useState<Route[]>([]);
  const [recommendation, setRecommendation] = useState<Recommendation | null>(null);
  const [loading, setLoading] = useState(true);
  const [finding, setFinding] = useState(false);
  const [error, setError] = useState('');
  const [routeError, setRouteError] = useState('');
  const [contextError, setContextError] = useState('');
  const [now, setNow] = useState(new Date());
  const [simulatedAt, setSimulatedAt] = useState('');
  const [contextRevision, setContextRevision] = useState(0);
  const [toast, setToast] = useState('');
  const routeSequence = useRef(0);
  const at = simulatedAt ? `${simulatedAt}:00+05:30` : undefined;
  useCampusTools(at);
  const effectiveNow = at ? new Date(at) : now;
  const route = routes.find(r => r.routingMode === mode) ?? null;

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [l, e, s, u, h] = await Promise.all([api.locations(), api.edges(), api.schedules(), api.student(), api.info()]);
      setLocations(l); setEdges(e); setSchedules(s); setStudent(u); setInfo(h);
    } catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { const timer = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(timer); }, []);
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(''), 5000); return () => clearTimeout(timer); }, [toast]);
  useEffect(() => {
    if (!locations.length) return;
    let active = true;
    api.recommendation(sourceId, at).then(r => { if (active) { setRecommendation(r); setContextError(''); } }).catch(e => { if (active) { setRecommendation(null); setContextError(e.message); } });
    return () => { active = false; };
  }, [sourceId, at, locations.length, schedules, contextRevision, now]);

  const findRoutes = useCallback(async (source = sourceId, destination = destinationId) => {
    const sequence = ++routeSequence.current;
    setFinding(true); setRouteError(''); setRoutes([]);
    try {
      const result = await Promise.all(modes.map(m => api.route(source, destination, m.id, at)));
      if (sequence === routeSequence.current) setRoutes(result);
    } catch (e) { if (sequence === routeSequence.current) setRouteError((e as Error).message); }
    finally { if (sequence === routeSequence.current) setFinding(false); }
  }, [sourceId, destinationId, at]);
  useEffect(() => {
    if (locations.length) void findRoutes();
    return () => { routeSequence.current++; };
  }, [findRoutes, locations.length, contextRevision, now]);

  const navigateTo = (id: number) => { setDestinationId(id); setPage('navigation'); };
  const refreshSchedules = async () => { setSchedules(await api.schedules()); setContextRevision(v => v + 1); };
  const edgeChanged = (updated: Edge) => { setEdges(current => current.map(e => e.id === updated.id ? updated : e)); setContextRevision(v => v + 1); setToast('Path updated. Routes now use the new conditions.'); };
  const nextClass = recommendation?.nextClass;
  const activeConditions = edges.filter(e => e.blocked || e.congestionLevel !== 'LOW').length;
  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="#navigation" onClick={() => setPage('navigation')}><span className="brand-mark"><Compass size={28} strokeWidth={1.5} /></span><span>campus<span className="brand-second">compass</span></span></a>
      <div className="campus-switch"><span className="campus-monogram">B</span><div><strong>BITS Pilani</strong><span>Goa Campus</span></div><ChevronRight size={15} /></div>
      <div className="nav-caption">YOUR CAMPUS</div>
      <nav aria-label="Main navigation">{pages.map(({ id, title, icon: Icon }) => <button key={id} onClick={() => setPage(id)} className={`nav-item ${page === id ? 'selected' : ''}`} aria-current={page === id ? 'page' : undefined}><Icon size={19} /><span>{title}</span>{page === id && <i />}</button>)}</nav>
      <div className="sidebar-bottom"><div className="campus-note"><Trees size={24} strokeWidth={1.4} /><strong>A little less rushing.</strong><p>A better way around campus.</p><span><i className="status-dot" /> Context-aware navigation</span></div><div className="sidebar-profile"><div className="avatar">DS</div><div><strong>{student?.name ?? 'Demo Student'}</strong><span>Student workspace</span></div><GraduationCap size={18} /></div></div>
    </aside>
    <div className="main-shell">
      <header className="topbar"><div><span className="breadcrumb">Campus workspace</span><ChevronRight size={14} /><strong>{pages.find(p => p.id === page)?.title}</strong></div><div className="topbar-right"><span className="demo-pill"><i /> Campus demo</span><span className="top-date">{dayDate(effectiveNow)}</span><div className="small-avatar">DS</div></div></header>
      <main>
        <div className="page-heading"><div><div className="eyebrow">BITS PILANI · K K BIRLA GOA CAMPUS</div><h1>{page === 'navigation' ? 'Find your way around.' : pages.find(p => p.id === page)?.title}</h1><p>{page === 'navigation' ? 'Your next stop, with a little campus context.' : page === 'schedule' ? 'Your week on campus, all in one place.' : page === 'locations' ? 'Get to know the places that make up your campus.' : 'Change campus conditions and see routes adapt.'}</p></div><div className="campus-clock"><Clock3 size={17} /><div><strong>{clockTime(effectiveNow)}</strong><span>{simulatedAt ? 'Simulated time · IST' : 'Campus time · IST'}</span></div></div></div>
        {simulatedAt && <div className="simulation-banner"><FlaskConical size={17} /><span>Using simulated time: {dayDate(effectiveNow)}, {clockTime(effectiveNow)}</span><button onClick={() => setSimulatedAt('')}>Use current time <X size={14} /></button></div>}
        {error ? <div className="error-state" role="alert"><TriangleAlert size={30} /><h2>Campus server is unavailable</h2><p>{error}</p><button className="primary" onClick={load}><RefreshCw size={16} /> Try again</button></div> : loading ? <div className="loading-state" role="status"><Compass size={32} className="spin" /><p>Getting your campus ready…</p></div> : <>
          {page === 'navigation' && <>
            <div className="navigation-grid">
              <div className="journey-panel">
                <section className="panel planner"><div className="section-title"><span className="icon-box"><RouteIcon size={18} /></span><h2>Plan your walk</h2><span className="walking-tag"><Footprints size={13} /> Walking</span></div>
                  <div className="location-fields"><div className="field-connector"><i /><span /><MapPin size={16} /></div><div className="location-inputs"><label htmlFor="source">CURRENT LOCATION</label><select id="source" value={sourceId} onChange={e => setSourceId(Number(e.target.value))}>{locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select><div className="swap-row"><button aria-label="Swap source and destination" title="Swap locations" onClick={() => { setSourceId(destinationId); setDestinationId(sourceId); }}><ArrowDownUp size={15} /></button></div><label htmlFor="destination">WHERE TO?</label><select id="destination" value={destinationId} onChange={e => setDestinationId(Number(e.target.value))}>{locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></div></div>
                  <label className="field-label" htmlFor="routing-mode">ROUTE PREFERENCE</label><select className="mode-select" id="routing-mode" value={mode} onChange={e => setMode(e.target.value as RoutingMode)}>{modes.map(m => <option key={m.id} value={m.id}>{m.label}{m.id === 'CONTEXT_AWARE' ? ' · Recommended' : ''}</option>)}</select>
                  <button className="primary find-button" disabled={finding} onClick={() => findRoutes()}>{finding ? <RefreshCw size={17} className="spin" /> : <Navigation size={17} />} {finding ? 'Finding your route…' : 'Find route'}<ArrowRight size={17} /></button>
                  <div className="planner-note"><Sparkles size={14} /> Adapts to your timetable & path conditions</div>
                </section>
                <section className="next-class-card"><div className="next-class-heading"><span><CalendarDays size={16} /> UP NEXT</span><button title="View your schedule" aria-label="View your schedule" onClick={() => setPage('schedule')}><ArrowUpRight size={19} /></button></div>
                  {contextError ? <p role="alert">{contextError}</p> : nextClass ? <><div className="next-class-course">{nextClass.schedule.courseName}</div><h2>{nextClass.schedule.destination.name}<span>{clockTime(nextClass.startsAt)}</span></h2><p className="class-date">{dayDate(nextClass.startsAt)}</p><div className="departure-details"><div><span>Estimated walk</span><strong>{recommendation.route ? `${recommendation.route.estimatedTimeMinutes} min` : 'No open route'}</strong></div><div><span>Leave by</span><strong>{recommendation.recommendedLeaveTime ? clockTime(recommendation.recommendedLeaveTime) : '—'}</strong></div></div><div className={`departure-message ${recommendation.status === 'LATE' || recommendation.status === 'NO_ROUTE' ? 'warning' : ''}`}><Clock3 size={15} /><span>{recommendation.message}</span></div><button className="next-class-action" onClick={() => navigateTo(nextClass.schedule.destinationLocationId)} disabled={!recommendation.route}>Take me to class <ArrowRight size={16} /></button></> : <><h2>Your day is open.</h2><p>Add your classes to get a timely nudge before your next walk.</p><button className="next-class-action" onClick={() => setPage('schedule')}>Add a class <ArrowRight size={16} /></button></>}
                </section>
              </div>
              <section className="panel map-panel"><div className="map-heading"><div><span className="icon-box"><MapPin size={17} /></span><h2>Around campus</h2></div><button className="condition-link" onClick={() => setPage('simulator')}><i className="status-dot" /> {activeConditions} simulated conditions <ChevronRight size={14} /></button></div><CampusMap locations={locations} edges={edges} route={route} sourceId={sourceId} destinationId={destinationId} onDestination={navigateTo} />
                <div className="route-summary" aria-live="polite">{routeError ? <div className="inline-error"><TriangleAlert size={18} />{routeError}</div> : finding ? <span>Calculating routes with current campus conditions…</span> : route ? <><div className="route-stat"><span className="route-stat-icon"><Footprints size={21} /></span><div><strong>{route.estimatedTimeMinutes}<small> min</small></strong><span>Estimated walk</span></div></div><div className="route-stat"><strong>{route.totalDistanceMeters}<small> m</small></strong><span>Total distance</span></div><div className="route-status"><span><Check size={14} /> {route.urgent ? 'Class-aware route' : 'Open paths only'}</span><small>{route.route.length > 1 ? `${route.route.length - 1} campus paths` : 'Already here'}</small></div></> : <span>Choose your next destination to get walking.</span>}</div>
              </section>
            </div>
            <section className="route-comparison"><div className="section-title"><h2>A route that works for you</h2><span>Compare your options</span></div><div className="comparison-grid">{modes.map(m => { const result = routes.find(r => r.routingMode === m.id); return <button key={m.id} className={`comparison-card ${mode === m.id ? 'chosen' : ''}`} onClick={() => setMode(m.id)} aria-pressed={mode === m.id}><div className="comparison-top"><span>{m.id === 'CONTEXT_AWARE' ? <Sparkles size={17} /> : m.id === 'FASTEST' ? <Clock3 size={17} /> : <RouteIcon size={17} />}<strong>{m.label}</strong></span><i>{mode === m.id && <Check size={11} />}</i></div><p>{m.description}</p><div className="comparison-metrics"><strong>{result ? `${result.estimatedTimeMinutes} min` : '—'}</strong><span>{result ? `${result.totalDistanceMeters} m` : finding ? 'Calculating…' : 'No route'}</span></div></button>; })}</div></section>
            {route && <section className="panel route-detail"><div><span className="icon-box"><Sparkles size={18} /></span><div><h3>Why this route?</h3><p>{route.reason}</p></div></div><ol aria-label="Route stops">{route.route.map((l, i) => <li key={l.id}><span className={i === 0 ? 'first-stop' : ''}>{i + 1}</span>{l.name}{i < route.route.length - 1 && <ChevronRight size={13} />}</li>)}</ol></section>}
          </>}
          {page === 'schedule' && <SchedulePage schedules={schedules} locations={locations} onChange={refreshSchedules} onNavigate={navigateTo} notify={setToast} />}
          {page === 'locations' && <LocationsPage locations={locations} edges={edges} onNavigate={navigateTo} />}
          {page === 'simulator' && <SimulatorPage edges={edges} locations={locations} simulatedAt={simulatedAt} onSimulatedAt={setSimulatedAt} onEdgeChange={edgeChanged} onNavigate={() => setPage('navigation')} />}
        </>}
        <footer><span><Compass size={14} /> Campus Compass</span><span>Approximate map data · Simulated conditions{info ? ` · ${info.database}` : ''}</span><span>BITS Goa, made walkable.</span></footer>
      </main>
    </div>
    {toast && <div className="toast" role="status"><Check size={17} />{toast}<button aria-label="Dismiss notification" onClick={() => setToast('')}><X size={16} /></button></div>}
  </div>;
}
