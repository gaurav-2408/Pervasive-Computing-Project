import type { AppInfo, Catalog, Enrollment, CampusLocation, Edge, GPSFix, Walkway, Recommendation, Route, RouteOption, RoutingMode, Schedule, ScheduleInput, Student } from './types';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...init?.headers }, signal: init?.signal ?? AbortSignal.timeout(15000) });
  } catch (e) {
    if (init?.signal?.aborted) throw e;
    throw new Error('Cannot connect to the campus server. Check that the backend is running and try again.');
  }
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    const fields = error?.errors ? Object.values(error.errors).join(' ') : '';
    throw new Error(error?.message ? `${error.message} ${fields}`.trim() : 'The campus server is unavailable. Please try again.');
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
const gpsPosition = (fix: GPSFix) => ({
  latitude: fix.coordinate[0], longitude: fix.coordinate[1], accuracyMeters: fix.accuracy,
});

export const api = {
  info: () => request<AppInfo>('/health'),
  student: (id: number) => request<Student>('/students/' + id),
  session: () => request<Student | undefined>('/session'),
  login: (email: string, password: string) => request<Student>('/session/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  register: (name: string, email: string, password: string) => request<Student>('/session/register', { method: 'POST', body: JSON.stringify({ name, email, password }) }),
  logout: () => request<void>('/session/logout', { method: 'POST' }),
  catalog: () => request<Catalog>('/timetable/catalog'),
  enrollment: () => request<Enrollment>('/enrollments'),
  saveEnrollment: (sectionIds: string[]) => request<Enrollment>('/enrollments', { method: 'PUT', body: JSON.stringify({ sectionIds }) }),
  locations: () => request<CampusLocation[]>('/locations'),
  edges: () => request<Edge[]>('/edges'),
  walkways: () => request<Walkway[]>('/walkways', { cache: 'no-store' }),
  updateWalkway: (edge: Walkway) => request<Walkway>(`/walkways/${edge.id}/context`, { method: 'PUT', body: JSON.stringify({ blocked: edge.blocked, congestionLevel: edge.congestionLevel }) }),
  sharePace: (wayId: number, metersPerSecond: number, observedAt: number, signal: AbortSignal) =>
    request<void>(`/walkways/${wayId}/observations`, { method: 'POST', signal, body: JSON.stringify({ metersPerSecond, observedAt }) }),
  liveRoute: (fix: GPSFix, destinationId: number, routingMode: RoutingMode, signal?: AbortSignal, studentId = 1) => request<Route>('/routes/live', { method: 'POST', signal, body: JSON.stringify({ ...gpsPosition(fix), destinationId, routingMode, studentId }) }),
  schedules: (id: number) => request<Schedule[]>('/schedules/student/' + id),
  route: (start: number | GPSFix, destinationId: number, routingMode: RoutingMode, at?: string, studentId = 1) =>
    request<Route>(typeof start === 'number' ? '/routes' : '/routes/from-position', { method: 'POST', body: JSON.stringify({
      ...(typeof start === 'number' ? { sourceId: start } : { position: gpsPosition(start) }),
      destinationId, routingMode, studentId, at,
    }) }),
  routeOptions: (start: number | GPSFix, destinationId: number, routingMode: RoutingMode, at?: string, studentId = 1, signal?: AbortSignal) =>
    request<RouteOption[]>(typeof start === 'number' ? '/routes/options' : '/routes/from-position/options', {
      method: 'POST', signal, body: JSON.stringify({
        ...(typeof start === 'number' ? { sourceId: start } : { position: gpsPosition(start) }),
        destinationId, routingMode, studentId, at,
      }),
    }),
  recommendation: (start: number | GPSFix, at: string | undefined, studentId: number) => {
    const path = `/context/recommendation/${studentId}`;
    const params = new URLSearchParams(at ? { at } : {});
    if (typeof start === 'number') {
      params.set('currentLocationId', String(start));
      return request<Recommendation>(`${path}?${params}`);
    }
    return request<Recommendation>(at ? `${path}?${params}` : path, {
      method: 'POST', body: JSON.stringify(gpsPosition(start)),
    });
  },
  saveSchedule: (input: ScheduleInput, id?: number) => request<Schedule>(`/schedules${id ? `/${id}` : ''}`, { method: id ? 'PUT' : 'POST', body: JSON.stringify(input) }),
  deleteSchedule: (id: number) => request<void>(`/schedules/${id}`, { method: 'DELETE' }),
  updateEdge: (edge: Edge) => request<Edge>(`/edges/${edge.id}/context`, { method: 'PUT', body: JSON.stringify({ blocked: edge.blocked, congestionLevel: edge.congestionLevel }) }),
};
