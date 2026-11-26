import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownUp, ArrowRight, ArrowUpRight, CalendarDays, Check, ChevronRight, Clock3, Compass, FlaskConical, Footprints, GraduationCap, LayoutGrid, MapPin, Navigation, RefreshCw, Route as RouteIcon, Sparkles, Trees, TriangleAlert, X } from 'lucide-react';
import { api } from './api';
import CampusMap from './CampusMap';
import LiveNavigationPanel from './LiveNavigationPanel';
import { useLiveNavigation } from './useLiveNavigation';
import LiveCongestionSummary from './LiveCongestionSummary';
import { useDetectedLocation } from './useDetectedLocation';
import { campusGpsLimitMeters, distanceToWalkways, formatDistance } from './navigationMath';
import { labelWalkways } from './walkwayLabels';
import { clockTime, dayDate } from './time';
import SchedulePage from './SchedulePage';
import SignIn from './SignIn';
import EnrollmentPage from './EnrollmentPage';
import LocationsPage from './LocationsPage';
import SimulatorPage from './SimulatorPage';
import { useCampusTools } from './useCampusTools';
import type { AppInfo, CampusLocation, GPSFix, Walkway, Recommendation, RouteOption, RoutingMode, Schedule, Student } from './types';

type Page = 'navigation' | 'schedule' | 'locations' | 'simulator' | 'enrollment';
type ClassEstimate = { start: number | GPSFix; at?: string; recommendation: Recommendation | null; error: string };
const modes: { id: RoutingMode; label: string }[] = [
  { id: 'CONTEXT_AWARE', label: 'Smart route' },
  { id: 'SHORTEST', label: 'Shortest' },
  { id: 'FASTEST', label: 'Fastest' },
];
const pages = [{ id: 'navigation', title: 'Navigation', icon: Navigation }, { id: 'schedule', title: 'My schedule', icon: CalendarDays }, { id: 'locations', title: 'Campus locations', icon: LayoutGrid }, { id: 'simulator', title: 'Context simulator', icon: FlaskConical }] as const;

function routingSignature(ways: Walkway[]) {
  return ways.map(w => [w.id, w.blocked, w.effectiveCongestionLevel ?? w.congestionLevel].join('/')).join(',');
}

export default function App() {
  const [student, setStudent] = useState<Student | null>(null);
  const [starting, setStarting] = useState(true);
  const [sessionError, setSessionError] = useState('');
  const restore = useCallback(async () => {
    setStarting(true);
    setSessionError('');
    try {
      setStudent(await api.session() ?? null);
    } catch (e) {
      setSessionError((e as Error).message);
    } finally {
      setStarting(false);
    }
  }, []);
  useEffect(() => { void restore(); }, [restore]);

  if (starting) return <main className="account-screen"><p role="status">Opening Campus Compass…</p></main>;
  if (sessionError) return <main className="account-screen"><div className="error-state" role="alert">
    <p>{sessionError}</p><button className="primary" onClick={() => void restore()}>Try again</button>
  </div></main>;
  if (!student) return <SignIn onStudent={setStudent} />;
  return <CampusApp key={student.id} student={student} onSignOut={async () => {
    if (student.id !== 1) await api.logout();
    setStudent(null);
  }} />;
}

function CampusApp({ student, onSignOut }: { student: Student; onSignOut: () => Promise<void> }) {
  const [page, setPage] = useState<Page>('navigation');
  const [locations, setLocations] = useState<CampusLocation[]>([]);
  const [edges, setEdges] = useState<Walkway[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [sectionIds, setSectionIds] = useState<string[]>([]);
  const enrollmentChecked = useRef(false);
  const isDemo = student.id === 1;
  const initials = student.name.split(/\s+/).slice(0, 2).map(word => word[0]?.toUpperCase()).join('');
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [sourceId, setSourceId] = useState(1);
  const { detection, chooseManual, detect } = useDetectedLocation();
  const detectedFix = detection && 'fix' in detection ? detection.fix : null;
  const preciseFix = detection?.status === 'ready' ? detection.fix : null;
  const pathDistance = useMemo(() => preciseFix ? distanceToWalkways(preciseFix.coordinate, edges) : Infinity, [preciseFix, edges]);
  const start = detection ? (pathDistance <= campusGpsLimitMeters ? preciseFix : null) : sourceId;
  const [destinationId, setDestinationId] = useState(5);
  const [mode, setMode] = useState<RoutingMode>('CONTEXT_AWARE');
  const [plan, setPlan] = useState<{ key: string; options: RouteOption[] } | null>(null);
  const [choice, setChoice] = useState<{ key: string; id: string } | null>(null);
  const [classEstimate, setClassEstimate] = useState<ClassEstimate | null>(null);
  const [loading, setLoading] = useState(true);
  const [finding, setFinding] = useState(false);
  const [error, setError] = useState('');
  const [routeError, setRouteError] = useState('');
  const [conditionsError,setConditionsError]=useState('');
  const conditionsSignature=useRef('');
  const routingConditions = useRef('');
  const [now, setNow] = useState(new Date());
  const [simulatedAt, setSimulatedAt] = useState('');
  const [contextRevision, setContextRevision] = useState(0);
  const [toast, setToast] = useState('');
  const routeSequence = useRef(0);
  const at = simulatedAt ? `${simulatedAt}:00+05:30` : undefined;
  useCampusTools(at, student.id);
  const effectiveNow = at ? new Date(at) : now;
  const live=useLiveNavigation(destinationId,mode,contextRevision,student.id);
  const tripKey = JSON.stringify([start, destinationId, mode, at]);
  const planKey = JSON.stringify([tripKey, contextRevision]);
  const options = !live.active && plan?.key === planKey ? plan.options : [];
  const selected = (choice?.key === tripKey && options.find(option => option.id === choice.id)) || options[0];
  const route = live.active ? live.route : selected?.route ?? null;
  const selectOption = (id: string) => setChoice({ key: tripKey, id });
  const next = classEstimate?.start === start && classEstimate.at === at ? classEstimate.recommendation?.nextClass : null;
  const urgent = next?.schedule.destinationLocationId === destinationId && next.minutesUntilStart <= 30;

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [l, e, s, h, enrollment] = await Promise.all([
        api.locations(), api.walkways(), api.schedules(student.id), api.info(),
        isDemo ? Promise.resolve({ sectionIds: [] }) : api.enrollment(),
      ]);
      routingConditions.current = routingSignature(e);
      conditionsSignature.current=JSON.stringify(e); setLocations(l); setEdges(e); setSchedules(s); setInfo(h);
      setSectionIds(enrollment.sectionIds);
      if (!enrollmentChecked.current && !isDemo && !enrollment.sectionIds.length) setPage('enrollment');
      enrollmentChecked.current = true;
    } catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  }, [student.id, isDemo]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { const timer = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(timer); }, []);
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(''), 5000); return () => clearTimeout(timer); }, [toast]);
  useEffect(() => {
    if (!locations.length || start === null || live.active) return;
    let active = true;
    api.recommendation(start, at, student.id).then(recommendation => {
      if (active) setClassEstimate({ start, at, recommendation, error: '' });
    }).catch((error: Error) => {
      if (active) setClassEstimate({ start, at, recommendation: null, error: error.message });
    });
    return () => { active = false; };
  }, [start, at, locations.length, schedules, contextRevision, now, student.id, live.active]);

  const findRoutes = useCallback(async () => {
    const sequence = ++routeSequence.current;
    setRouteError('');
    if (live.active || start === null) {
      setFinding(false);
      return;
    }
    setFinding(true);
    try {
      const result = await api.routeOptions(start, destinationId, mode, at, student.id);
      if (sequence !== routeSequence.current) return;
      setPlan({ key: planKey, options: result });
      setChoice(previous => previous?.key === tripKey && result.some(option => option.id === previous.id) ? previous : null);
    } catch (e) { if (sequence === routeSequence.current) { setPlan(null); setRouteError((e as Error).message); } }
    finally { if (sequence === routeSequence.current) setFinding(false); }
  }, [start, destinationId, mode, at, live.active, student.id, planKey, tripKey]);
  useEffect(() => {
    if (locations.length) void findRoutes();
    return () => { routeSequence.current++; };
  }, [findRoutes, locations.length, urgent]);

  const navigateTo = (id: number | null) => {
    if (id === null) return;
    setDestinationId(id);
    setPage('navigation');
  };
  const refreshSchedules = async () => { setSchedules(await api.schedules(student.id)); setContextRevision(v => v + 1); };
  const enrollmentSaved = (ids: string[]) => {
    setSectionIds(ids);
    setPage('schedule');
    void refreshSchedules().then(() => setToast('Your weekly timetable is ready.'))
      .catch((e: Error) => setError(e.message));
  };
  const edgeChanged = (updated: Walkway) => {
    const current=edges.map(e=>e.id===updated.id?updated:e);
    routingConditions.current = routingSignature(current);
    conditionsSignature.current=JSON.stringify(current);
    setEdges(current);setContextRevision(v=>v+1);
    setToast('Mapped path updated. Routes now use the new conditions.');
  };
  useEffect(()=>{
    if(!locations.length)return;
    let active=true;
    let refreshing=false;
    const refresh=async()=>{
      if(refreshing)return;
      refreshing=true;
      try {const current=await api.walkways();if(!active)return;setConditionsError('');
        const signature=JSON.stringify(current);
        if(signature!==conditionsSignature.current){
          conditionsSignature.current=signature;
          setEdges(current);
          const costs = routingSignature(current);
          if(costs !== routingConditions.current){routingConditions.current=costs;setContextRevision(v=>v+1);}
        }
      }catch{if(active)setConditionsError('Path conditions could not refresh. Showing the last downloaded reports.');}
      finally{refreshing=false;}
    };
    const onVisible = () => { if (!document.hidden) void refresh(); };
    document.addEventListener('visibilitychange',onVisible);
    const timer=setInterval(()=>void refresh(),15000);
    return()=>{active=false;clearInterval(timer);document.removeEventListener('visibilitychange',onVisible);};
  },[locations.length,contextRevision]);
  const title = page === 'enrollment' ? 'Course enrollment' : pages.find(p => p.id === page)?.title;
  const estimate = classEstimate?.start === start && classEstimate.at === at ? classEstimate : null;
  const recommendation = estimate?.recommendation;
  const contextError = estimate?.error;
  const nextClass = recommendation?.nextClass;
  const labeledWays = useMemo(() => labelWalkways(edges, locations), [edges, locations]);
  const mapWays = conditionsError ? labeledWays.map(way => ({...way, liveCongestionLevel:null, effectiveCongestionLevel:way.congestionLevel})) : labeledWays;
  const activeConditions = edges.filter(e => e.blocked || e.congestionLevel !== 'LOW').length;
  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="#navigation" onClick={() => setPage('navigation')}><span className="brand-mark"><Compass size={28} strokeWidth={1.5} /></span><span>campus<span className="brand-second">compass</span></span></a>
      <div className="campus-switch"><span className="campus-monogram">B</span><div><strong>BITS Pilani</strong><span>Goa Campus</span></div><ChevronRight size={15} /></div>
      <div className="nav-caption">YOUR CAMPUS</div>
      <nav aria-label="Main navigation">{pages.map(({ id, title, icon: Icon }) => <button key={id} onClick={() => setPage(id)} className={`nav-item ${page === id ? 'selected' : ''}`} aria-current={page === id ? 'page' : undefined}><Icon size={19} /><span>{title}</span>{page === id && <i />}</button>)}</nav>
      <div className="sidebar-bottom"><div className="campus-note"><Trees size={24} strokeWidth={1.4} /><strong>A little less rushing.</strong><p>A better way around campus.</p><span><i className="status-dot" /> Context-aware navigation</span></div><div className="sidebar-profile"><div className="avatar">{initials}</div><div><strong>{student.name}</strong><span>Student workspace</span></div><GraduationCap size={18} /></div></div>
    </aside>
    <div className="main-shell">
      <header className="topbar"><div><span className="breadcrumb">Campus workspace</span><ChevronRight size={14} /><strong>{title}</strong></div><div className="topbar-right"><span className="demo-pill"><i /> Walking navigator</span><span className="top-date">{dayDate(effectiveNow)}</span><button className="account-sign-out" onClick={() => { void onSignOut().catch((e: Error) => setToast(e.message)); }}>{isDemo ? 'Exit demo' : 'Sign out'}</button><div className="small-avatar">{initials}</div></div></header>
      <main>
        <div className="page-heading"><div><div className="eyebrow">BITS PILANI · K K BIRLA GOA CAMPUS</div><h1>{page === 'navigation' ? 'Find your way around.' : title}</h1><p>{page === 'navigation' ? 'Your next stop, with a little campus context.' : page === 'schedule' ? 'Your week on campus, all in one place.' : page === 'locations' ? 'Get to know the places that make up your campus.' : page === 'enrollment' ? 'Choose the courses and sections you registered for.' : 'Change campus conditions and see routes adapt.'}</p></div><div className="campus-clock"><Clock3 size={17} /><div><strong>{clockTime(effectiveNow)}</strong><span>{simulatedAt ? 'Simulated time · IST' : 'Campus time · IST'}</span></div></div></div>
        {simulatedAt && <div className="simulation-banner"><FlaskConical size={17} /><span>Using simulated time: {dayDate(effectiveNow)}, {clockTime(effectiveNow)}</span><button onClick={() => setSimulatedAt('')}>Use current time <X size={14} /></button></div>}
        {error ? <div className="error-state" role="alert"><TriangleAlert size={30} /><h2>Campus server is unavailable</h2><p>{error}</p><button className="primary" onClick={load}><RefreshCw size={16} /> Try again</button></div> : loading ? <div className="loading-state" role="status"><Compass size={32} className="spin" /><p>Getting your campus ready…</p></div> : <>
          {page === 'navigation' && <>
            <LiveNavigationPanel live={live} ways={edges} available={detection?.status !== 'locating' && !!locations.find(l=>l.id===destinationId)?.mapped} onStart={()=>{setSimulatedAt('');live.start(selected && selected.id !== options[0]?.id ? selected.route : undefined);}}/>
            {conditionsError&&<p className="live-message live-warning" role="status">{conditionsError}</p>}
            <div className={`navigation-grid ${live.active?'live-grid':''}`}>
              <div className="journey-panel">
                <section className="panel planner"><div className="section-title"><span className="icon-box"><RouteIcon size={18} /></span><h2>Plan your walk</h2><span className="walking-tag"><Footprints size={13} /> Walking</span></div>
                  <div className="location-fields">
                    <div className="location-inputs">
                      <fieldset className="source-picker">
                        <legend className="field-label">Current location</legend>
                        {live.active ? <p className="source-feedback">Using live device location.</p> : <>
                          <div className="source-options">
                            <label><input type="radio" name="starting-location" checked={!detection} onChange={chooseManual} /><span>Choose manually</span></label>
                            <label><input type="radio" name="starting-location" checked={!!detection} onChange={detect} /><span>Detect my location</span></label>
                          </div>
                          {!detection && <select id="source" aria-label="Starting campus location" value={sourceId} onChange={e => setSourceId(Number(e.target.value))}>
                            {locations.map(l => <option key={l.id} value={l.id} disabled={!l.mapped}>{l.name}{!l.mapped?' · unverified pin':''}</option>)}
                          </select>}
                          {detection && detection.status !== 'error' && <div className="source-feedback" role="status">
                            {detectedFix && <strong>{preciseFix ? 'Location detected' : 'Approximate location'} · accuracy ±{formatDistance(detectedFix.accuracy)}</strong>}
                            {detection.status === 'locating' && <span>{detection.message}</span>}
                            {detection.status === 'approximate' && <span>Campus routing needs accuracy within {campusGpsLimitMeters} m. Enable precise location and retry, or choose a campus starting place manually.</span>}
                            {preciseFix && start === null && <span>{Number.isFinite(pathDistance) ? 'The nearest mapped campus path is ' + formatDistance(pathDistance) + ' away.' : 'No mapped campus path is available here.'} Move within {campusGpsLimitMeters} m of a path or choose a campus starting place manually.</span>}
                          </div>}
                          {detection?.status === 'error' && <p role="alert" className="source-feedback source-error">{detection.message}</p>}
                          {detection && detection.status !== 'locating' && <button type="button" className="text-button source-refresh" onClick={detect}>
                            <RefreshCw size={13} /> {detectedFix ? 'Refresh location' : 'Try again'}
                          </button>}
                        </>}
                      </fieldset>
                      {!detection && !live.active && <div className="swap-row"><button aria-label="Swap source and destination" title="Swap locations" onClick={() => { setSourceId(destinationId); setDestinationId(sourceId); }}><ArrowDownUp size={15} /></button></div>}
                      <label htmlFor="destination">WHERE TO?</label>
                      <select id="destination" value={destinationId} onChange={e => setDestinationId(Number(e.target.value))}>
                        {locations.map(l => <option key={l.id} value={l.id} disabled={!l.mapped}>{l.name}{!l.mapped?' · unverified pin':''}</option>)}
                      </select>
                    </div>
                  </div>
                  <label className="field-label" htmlFor="routing-mode">ROUTE PREFERENCE</label><select className="mode-select" id="routing-mode" value={mode} onChange={e => setMode(e.target.value as RoutingMode)}>{modes.map(m => <option key={m.id} value={m.id}>{m.label}{m.id === 'CONTEXT_AWARE' ? ' · Recommended' : ''}</option>)}</select>
                  <button className="primary find-button" disabled={finding || live.active || start === null} onClick={() => { setChoice(null); void findRoutes(); }}>{finding ? <RefreshCw size={17} className="spin" /> : <Navigation size={17} />} {finding ? 'Finding your route…' : 'Find route'}<ArrowRight size={17} /></button>
                  <div className="planner-note"><Sparkles size={14} /> Adapts to your timetable & path conditions</div>
                </section>
                {!live.active&&<section className="next-class-card"><div className="next-class-heading"><span><CalendarDays size={16} /> UP NEXT</span><button title="View your schedule" aria-label="View your schedule" onClick={() => setPage('schedule')}><ArrowUpRight size={19} /></button></div>
                  {start === null ? <p className="class-date">Set your current location to see when to leave.</p> : !estimate ? <p role="status" className="class-date">Checking your next class…</p> : contextError ? <p role="alert">{contextError}</p> : nextClass ? <><div className="next-class-course">{nextClass.schedule.courseName}</div><h2>{nextClass.schedule.room ?? nextClass.schedule.destination?.name ?? 'Room TBA'}<span>{clockTime(nextClass.startsAt)}</span></h2><p className="class-date">{dayDate(nextClass.startsAt)}</p><div className="departure-details"><div><span>Estimated walk</span><strong>{recommendation.route ? `${recommendation.route.estimatedTimeMinutes} min` : 'No open route'}</strong></div><div><span>Leave by</span><strong>{recommendation.recommendedLeaveTime ? clockTime(recommendation.recommendedLeaveTime) : '—'}</strong></div></div><div className={`departure-message ${recommendation.status === 'LATE' || recommendation.status === 'NO_ROUTE' ? 'warning' : ''}`}><Clock3 size={15} /><span>{recommendation.message}</span></div><button className="next-class-action" onClick={() => navigateTo(nextClass.schedule.destinationLocationId)} disabled={!recommendation.route}>Take me to class <ArrowRight size={16} /></button></> : <><h2>Your day is open.</h2><p>Add your classes to get a timely nudge before your next walk.</p><button className="next-class-action" onClick={() => setPage('schedule')}>Add a class <ArrowRight size={16} /></button></>}
                </section>}
              </div>
              <section className="panel map-panel"><div className="map-heading"><div><span className="icon-box"><MapPin size={17} /></span><h2>Around campus</h2></div><button className="condition-link" onClick={() => setPage('simulator')}><i className="status-dot" /> {activeConditions} reported conditions <ChevronRight size={14} /></button></div><CampusMap locations={locations} edges={mapWays} route={route} options={options} selectedId={selected?.id} onSelectOption={selectOption} sourceId={live.active || detection ? undefined : sourceId} destinationId={destinationId} onDestination={navigateTo} fix={live.active ? live.fix : null} plannedFix={live.active ? null : detectedFix} />
                <LiveCongestionSummary ways={mapWays} unavailable={!!conditionsError}/>
                {options.length > 0 && route && route.mappedDistanceMeters > 0 && <section className="walk-options" aria-label="Walking route options">
                  <h3>{options.length === 1 ? 'One mapped route' : 'Choose your walk'}</h3>
                  {options.map((option, index) => <button type="button" key={option.id} aria-pressed={selected.id === option.id}
                    className="walk-option" onClick={() => selectOption(option.id)}>
                    <span className="walk-swatch" aria-hidden="true" />
                    <span className="walk-option-name"><strong>{option.label}</strong>
                      <small>{index === 0 ? (mode === 'SHORTEST' ? 'Shortest distance' : mode === 'FASTEST' ? 'Fastest walk' : 'Recommended') : 'Alternative ' + index}</small></span>
                    <span className="walk-option-time"><strong>{option.route.estimatedTimeMinutes} min</strong>
                      <small>{Math.round(option.route.totalDistanceMeters)} m</small></span>
                  </button>)}
                </section>}
                <div className="route-summary" aria-live="polite">{(live.active?live.status==='error':routeError) ? <div className="inline-error"><TriangleAlert size={18} />{live.active?live.message:routeError}</div> : !live.active&&finding ? <span>Calculating routes with current campus conditions…</span> : route ? <><div className="route-stat"><span className="route-stat-icon"><Footprints size={21} /></span><div><strong>{route.estimatedTimeMinutes}<small> min</small></strong><span>Estimated walk</span></div></div><div className="route-stat"><strong>{route.totalDistanceMeters}<small> m</small></strong><span>Total distance</span></div><div className="route-status"><span><Check size={14} /> {route.urgent ? 'Class-aware route' : 'Mapped walking route'}</span><small>{route.route.length > 1 ? `${route.wayIds.length} mapped ways` : 'Already here'}</small></div></> : <span>{start === null ? 'Set your current location to find a route.' : 'Choose your next destination to get walking.'}</span>}</div>
              </section>
            </div>
            {route && <section className="panel route-detail"><div><span className="icon-box"><Sparkles size={18} /></span><div><h3>Why this route?</h3><p>{route.reason}</p></div></div><ol aria-label="Route stops">{route.route.map((l, i) => <li key={l.id}><span className={i === 0 ? 'first-stop' : ''}>{i + 1}</span>{l.name}{i < route.route.length - 1 && <ChevronRight size={13} />}</li>)}</ol><ol className="directions-list" aria-label="Walking directions">{route.steps.map((step,i)=><li key={i}><span>{i+1}</span>{step.instruction}<small>{Math.round(step.distanceMeters)} m</small></li>)}</ol><ul className="route-caveats">{route.warnings.map(w=><li key={w}>{w}</li>)}</ul><p className="map-source">{route.geometrySource === 'OSM_AND_CAMPUS_WALKING_NETWORK'
                ? 'OpenStreetMap and campus walking sources'
                : 'OpenStreetMap walking network'} · distance and ETA include estimated access approaches.</p></section>}
          </>}
          {page === 'schedule' && <SchedulePage studentId={student.id} schedules={schedules} locations={locations}
            onChange={refreshSchedules} onNavigate={navigateTo} notify={setToast}
            onEnrollment={isDemo ? undefined : () => setPage('enrollment')} />}
          {page === 'enrollment' && !isDemo && <EnrollmentPage sectionIds={sectionIds}
            onSaved={enrollmentSaved} onCancel={() => setPage('schedule')} />}
          {page === 'locations' && <LocationsPage locations={locations} edges={mapWays} onNavigate={navigateTo} />}
          {page === 'simulator' && <SimulatorPage edges={mapWays} liveUnavailable={!!conditionsError} locations={locations} simulatedAt={simulatedAt} onSimulatedAt={setSimulatedAt} onEdgeChange={edgeChanged} onNavigate={() => setPage('navigation')} />}
        </>}
        <footer><span><Compass size={14} /> Campus Compass</span><span>OpenStreetMap paths · GPS navigation{info ? ` · ${info.database}` : ''}</span><span>BITS Goa, made walkable.</span></footer>
      </main>
    </div>
    {toast && <div className="toast" role="status"><Check size={17} />{toast}<button aria-label="Dismiss notification" onClick={() => setToast('')}><X size={16} /></button></div>}
  </div>;
}
