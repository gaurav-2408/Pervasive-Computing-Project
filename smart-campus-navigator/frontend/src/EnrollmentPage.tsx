import { useEffect, useState } from 'react';
import { BookOpen, Plus, Search, X } from 'lucide-react';
import { api } from './api';
import { localTime } from './time';
import type { Catalog, Course, Section } from './types';

const componentNames: Record<string, string> = { L: 'Lecture', T: 'Tutorial', P: 'Practical', R: 'Project', I: 'Other' };
type Selection = Record<string, Record<string, string>>;

function groups(course: Course) {
  return Object.keys(componentNames).map(type => [type, course.sections.filter(section => section.component === type)] as const)
    .filter(([, sections]) => sections.length);
}

function initialSelection(sectionIds: string[]): Selection {
  const selected: Selection = {};
  for (const id of sectionIds) {
    const [code, component] = id.split('/');
    (selected[code] ??= {})[component] = id;
  }
  return selected;
}

function sectionDetails(section: Section) {
  if (!section.meetings.length) return 'Time TBA';
  return section.meetings.map(meeting =>
    meeting.dayOfWeek.slice(0, 3) + ' ' + localTime(meeting.startTime.slice(0, 5) + ':00') +
    '–' + localTime(meeting.endTime.slice(0, 5) + ':00') + (meeting.room ? ' · ' + meeting.room : ' · Room TBA')
  ).join(' / ');
}

export default function EnrollmentPage({ sectionIds, onSaved, onCancel }: {
  sectionIds: string[]; onSaved: (sectionIds: string[]) => void; onCancel: () => void;
}) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [selected, setSelected] = useState<Selection>(() => initialSelection(sectionIds));
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    api.catalog().then(data => { if (active) setCatalog(data); })
      .catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, []);

  const picked = (catalog?.courses ?? []).filter(course => Object.hasOwn(selected, course.code));
  const normalize = (value: string) => value.toLowerCase().replace(/\s/g, '');
  const matches = (catalog?.courses ?? []).filter(course => !Object.hasOwn(selected, course.code) &&
    normalize(course.code + ' ' + course.title).includes(normalize(query)));
  const complete = picked.every(course => groups(course).every(([type]) => selected[course.code][type]));

  function add(course: Course) {
    const defaults = Object.fromEntries(groups(course).filter(([, options]) => options.length === 1)
      .map(([type, options]) => [type, options[0].id]));
    setSelected(current => ({ ...current, [course.code]: defaults }));
    setError('');
  }

  function remove(code: string) {
    const next = { ...selected };
    delete next[code];
    setSelected(next);
    setError('');
  }

  async function save() {
    setSaving(true);
    setError('');
    try {
      const ids = picked.flatMap(course => Object.values(selected[course.code]));
      const saved = await api.saveEnrollment(ids);
      onSaved(saved.sectionIds);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return <section className="enrollment-grid">
    <section className="panel enrollment-panel">
      <div className="section-title"><span className="icon-box"><Search size={17} /></span><h2>Find courses</h2></div>
      <label className="search-field">
        <Search size={16} />
        <input aria-label="Search courses" placeholder="Search by course code or title" value={query} onChange={e => setQuery(e.target.value)} disabled={!catalog || saving} />
      </label>
      {catalog && <p className="enrollment-note">{catalog.name} · {matches.length} matches{matches.length > 12 ? ' · Showing 12' : ''}</p>}
      <ul className="course-results">
        {matches.slice(0, 12).map(course => <li key={course.code}>
          <div><strong>{course.code}</strong><span>{course.title}</span></div>
          <button className="secondary" aria-label={'Add ' + course.code} disabled={saving} onClick={() => add(course)}><Plus size={15} /> Add</button>
        </li>)}
      </ul>
      {catalog && matches.length === 0 && <p className="enrollment-note">No matching courses.</p>}
      {!catalog && !error && <p role="status">Loading the semester timetable…</p>}
    </section>
    <section className="panel enrollment-panel">
      <div className="section-title"><span className="icon-box"><BookOpen size={17} /></span><h2>Your selected courses</h2></div>
      <p className="enrollment-note">Choose the lecture, tutorial, and practical sections on your registration. Sections with unannounced times stay in your enrollment.</p>
      {picked.map(course => <article className="enrolled-course" key={course.code}>
        <div className="enrolled-course-head">
          <h3>{course.code} · {course.title}</h3>
          <button className="icon-button" disabled={saving} aria-label={'Remove ' + course.code} onClick={() => remove(course.code)}><X size={17} /></button>
        </div>
        {groups(course).map(([type, options]) => {
          const active = options.find(section => section.id === selected[course.code][type]);
          return <label className="enrollment-section" key={type}>
            {componentNames[type]}
            <select aria-label={course.code + ' ' + componentNames[type]} value={active?.id ?? ''} disabled={saving}
              onChange={e => {
                const id = e.target.value;
                setSelected(current => ({ ...current, [course.code]: { ...current[course.code], [type]: id } }));
                setError('');
              }}>
              <option value="" disabled>Choose a section</option>
              {options.map(section => <option key={section.id} value={section.id}>{type}{section.number} · {sectionDetails(section)}</option>)}
            </select>
            {active && <small>{sectionDetails(active)}</small>}
          </label>;
        })}
      </article>)}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="enrollment-actions">
        <button className="secondary" onClick={onCancel} disabled={saving}>{sectionIds.length ? 'Cancel' : 'Set up later'}</button>
        <button className="primary" onClick={() => void save()}
          disabled={!catalog || !complete || saving || (!picked.length && !sectionIds.length)}>
          {saving ? 'Saving…' : 'Generate weekly timetable'}
        </button>
      </div>
    </section>
  </section>;
}
