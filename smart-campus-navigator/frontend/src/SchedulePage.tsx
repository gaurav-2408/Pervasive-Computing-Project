import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, CalendarDays, Clock3, MapPin, Pencil, Plus, Trash2, X } from 'lucide-react';
import { api } from './api';
import { CAMPUS_ZONE, localTime } from './time';
import type { CampusLocation, Day, Schedule, ScheduleInput } from './types';

const days: Day[] = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];
const titleCase = (s: string) => s[0] + s.slice(1).toLowerCase();
export default function SchedulePage({ studentId, schedules, locations, onChange, onNavigate, notify, onEnrollment }: {
  studentId: number; schedules: Schedule[]; locations: CampusLocation[]; onChange: () => Promise<void>;
  onNavigate: (id: number) => void; notify: (message: string) => void; onEnrollment?: () => void;
}) {
  const [day, setDay] = useState<Day>(new Intl.DateTimeFormat('en-US', { timeZone: CAMPUS_ZONE, weekday: 'long' }).format(new Date()).toUpperCase() as Day);
  const [editing, setEditing] = useState<Schedule | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Schedule | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const [form, setForm] = useState<ScheduleInput>({ studentId, dayOfWeek: day, startTime: '10:00', endTime: '10:50', destinationLocationId: 5, courseName: '' });
  useEffect(() => { if (editing || deleting) dialog.current?.showModal(); else dialog.current?.close(); }, [editing, deleting]);
  const openEditor = (entry?: Schedule) => {
    setError(''); setEditing(entry ?? 'new');
    setForm(entry ? { studentId, dayOfWeek: entry.dayOfWeek, startTime: entry.startTime.slice(0, 5), endTime: entry.endTime.slice(0, 5), destinationLocationId: entry.destinationLocationId ?? 5, courseName: entry.courseName } : { studentId, dayOfWeek: day, startTime: '10:00', endTime: '10:50', destinationLocationId: 5, courseName: '' });
  };
  const close = () => { if (busy) return; setEditing(null); setDeleting(null); setError(''); };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError('');
    let message: string;
    try {
      if (deleting) { await api.deleteSchedule(deleting.id); message = 'Class removed from your timetable.'; }
      else {
        if (form.endTime <= form.startTime) throw new Error('End time must be after start time on the same day.');
        await api.saveSchedule({ ...form, courseName: form.courseName.trim() }, editing && editing !== 'new' ? editing.id : undefined);
        message = editing === 'new' ? 'Class added to your timetable.' : 'Class updated.';
        setDay(form.dayOfWeek);
      }
      setEditing(null); setDeleting(null); notify(message);
      try { await onChange(); } catch { notify('Your change was saved. Refresh the page to load the latest timetable.'); }
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const entries = schedules.filter(s => s.dayOfWeek === day);
  return <>
    <div className="page-toolbar"><div><h2>Weekly timetable</h2><p>{schedules.length} classes · Repeats every week · All times in IST</p></div><div className="schedule-actions">
      {onEnrollment && <button className="secondary" onClick={onEnrollment}>Manage enrollment</button>}
      <button className="primary" onClick={() => openEditor()}><Plus size={16} /> Add class</button>
    </div></div>
    <div className="day-tabs" role="tablist" aria-label="Timetable day">{days.map(d => <button key={d} id={`tab-${d}`} role="tab" aria-selected={day === d} aria-controls="day-schedule" className={day === d ? 'active' : ''} onClick={() => setDay(d)}><span>{titleCase(d).slice(0, 3)}</span><strong>{schedules.filter(s => s.dayOfWeek === d).length}</strong><small>classes</small></button>)}</div>
    <section id="day-schedule" role="tabpanel" aria-labelledby={`tab-${day}`} className="schedule-list">
      <div className="list-heading"><span>{titleCase(day)}</span><span>{entries.length} {entries.length === 1 ? 'class' : 'classes'}</span></div>
      {entries.length ? entries.map(entry => {
        const destination = entry.destination;
        const classroom = entry.room ?? destination?.name ?? 'Room TBA';
        return <article className="panel schedule-row" key={entry.id}><div className="class-time"><strong>{localTime(entry.startTime)}</strong><span>{localTime(entry.endTime)}</span></div><div className="class-line" /><div className="class-info"><span className="course-label">{entry.section ? 'SECTION ' + entry.section : 'CLASS'}</span><h3>{entry.courseName}</h3><p><MapPin size={13} /> {classroom}<span>·</span><Clock3 size={13} /> {Math.round((Date.parse(`2000-01-01T${entry.endTime}`) - Date.parse(`2000-01-01T${entry.startTime}`)) / 60000)} min</p></div><div className="class-actions">{destination?.mapped ? <button className="subtle-button" title={'Walk to ' + destination.name} onClick={() => onNavigate(destination.id)}>Navigate <ArrowUpRight size={15} /></button> : <span className="class-location-note">{entry.section ? 'Navigation unavailable' : 'Unverified location'}</span>}{!entry.section && <><button className="icon-button" aria-label={`Edit ${entry.courseName}`} title="Edit class" onClick={() => openEditor(entry)}><Pencil size={16} /></button><button className="icon-button danger" aria-label={`Delete ${entry.courseName}`} title="Delete class" onClick={() => { setDeleting(entry); setError(''); }}><Trash2 size={16} /></button></>}</div></article>;
      }) : <div className="panel empty-state"><CalendarDays size={32} strokeWidth={1.3} /><h2>No classes on {titleCase(day)}.</h2><p>Add a class here to include it in your next-destination recommendations.</p><button className="primary" onClick={() => openEditor()}><Plus size={15} /> Add a class</button></div>}
    </section>
    <div className="info-note"><Clock3 size={17} /><p>Your next class is detected automatically, including across weekends. Overlapping classes cannot be added.</p></div>
    <dialog ref={dialog} className="app-dialog" onCancel={event => { event.preventDefault(); close(); }} aria-labelledby="schedule-dialog-title">
      <form onSubmit={submit}><div className="dialog-heading"><div><span className="eyebrow">MY SCHEDULE</span><h2 id="schedule-dialog-title">{deleting ? 'Remove this class?' : editing === 'new' ? 'Add a class' : 'Edit class'}</h2></div><button type="button" className="icon-button" aria-label="Close dialog" onClick={close} disabled={busy}><X size={19} /></button></div>
        {deleting ? <p className="delete-copy">Remove <strong>{deleting.courseName}</strong> from your weekly timetable? You can add it again later.</p> : <div className="form-grid"><label className="wide">Course name<input autoFocus required maxLength={120} placeholder="e.g. CS F372 · Operating Systems" value={form.courseName} onChange={e => setForm({ ...form, courseName: e.target.value })} /></label><label className="wide">Day of the week<select value={form.dayOfWeek} onChange={e => setForm({ ...form, dayOfWeek: e.target.value as Day })}>{days.map(d => <option key={d}>{d}</option>)}</select></label><label>Start time · IST<input type="time" required value={form.startTime} onChange={e => setForm({ ...form, startTime: e.target.value })} /></label><label>End time · IST<input type="time" required value={form.endTime} onChange={e => setForm({ ...form, endTime: e.target.value })} /></label><label className="wide">Class location<select value={form.destinationLocationId} onChange={e => setForm({ ...form, destinationLocationId: Number(e.target.value) })}>{locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label></div>}
        {error && <p className="form-error" role="alert">{error}</p>}<div className="dialog-actions"><button type="button" className="secondary" onClick={close} disabled={busy}>Cancel</button><button className={`primary ${deleting ? 'delete-button' : ''}`} disabled={busy}>{busy ? 'Saving…' : deleting ? 'Remove class' : 'Save class'}</button></div>
      </form>
    </dialog>
  </>;
}
