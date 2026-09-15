import type { AppInfo, CampusLocation, Edge, Recommendation, Route, RoutingMode, Schedule, ScheduleInput, Student } from './types';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...init?.headers }, signal: AbortSignal.timeout(15000) });
  } catch {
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
export const api = {
  info: () => request<AppInfo>('/health'),
  student: () => request<Student>('/students/1'),
  locations: () => request<CampusLocation[]>('/locations'),
  edges: () => request<Edge[]>('/edges'),
  schedules: () => request<Schedule[]>('/schedules/student/1'),
  route: (sourceId: number, destinationId: number, routingMode: RoutingMode, at?: string) => request<Route>('/routes', { method: 'POST', body: JSON.stringify({ sourceId, destinationId, routingMode, studentId: 1, at }) }),
  recommendation: (currentLocationId: number, at?: string) => request<Recommendation>(`/context/recommendation/1?${new URLSearchParams({ currentLocationId: String(currentLocationId), ...(at ? { at } : {}) })}`),
  saveSchedule: (input: ScheduleInput, id?: number) => request<Schedule>(`/schedules${id ? `/${id}` : ''}`, { method: id ? 'PUT' : 'POST', body: JSON.stringify(input) }),
  deleteSchedule: (id: number) => request<void>(`/schedules/${id}`, { method: 'DELETE' }),
  updateEdge: (edge: Edge) => request<Edge>(`/edges/${edge.id}/context`, { method: 'PUT', body: JSON.stringify({ blocked: edge.blocked, congestionLevel: edge.congestionLevel }) }),
};
