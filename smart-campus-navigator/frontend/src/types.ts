export type RoutingMode = 'SHORTEST' | 'FASTEST' | 'CONTEXT_AWARE';
export type Congestion = 'LOW' | 'MEDIUM' | 'HIGH';
export type Day = 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY';
export interface CampusLocation { id: number; name: string; latitude: number; longitude: number; type: string; description: string; mapped: boolean; mapSource: string }
export interface Edge { id: number; sourceLocationId: number; destinationLocationId: number; distanceMeters: number; estimatedWalkingTimeMinutes: number; blocked: boolean; congestionLevel: Congestion }
export type Coordinate = [number, number];
export interface Walkway { id: number; name: string; highway: string; surface: string; coordinates: Coordinate[][]; distanceMeters: number; blocked: boolean; congestionLevel: Congestion; sourceUrl?: string | null; sourceNote?: string | null; liveCongestionLevel?: Congestion | null; effectiveCongestionLevel?: Congestion }
export interface RouteStep { maneuver: 'DEPART' | 'CONTINUE' | 'LEFT' | 'RIGHT' | 'UTURN' | 'ARRIVE'; instruction: string; distanceFromStartMeters: number; distanceMeters: number; coordinate: Coordinate; wayId: number | null }
export interface Route { route: CampusLocation[]; edges: Edge[]; totalDistanceMeters: number; estimatedTimeMinutes: number; reason: string; coordinates: Coordinate[]; routingMode: RoutingMode; score: number; urgent: boolean; steps: RouteStep[]; wayIds: number[]; mappedDistanceMeters: number; startAccessDistanceMeters: number; destinationAccessDistanceMeters: number; warnings: string[]; geometrySource: string; mapUpdatedAt: string }
export interface RouteOption { id: string; label: string; route: Route }
export interface GPSFix { coordinate: Coordinate; accuracy: number; timestamp: number; heading: number | null; speed: number | null }
export interface ScheduleInput { studentId: number; dayOfWeek: Day; startTime: string; endTime: string; destinationLocationId: number; courseName: string }
export interface Schedule extends Omit<ScheduleInput, 'destinationLocationId'> {
  id: number;
  destinationLocationId: number | null;
  destination: CampusLocation | null;
  room: string | null;
  section: string | null;
}
export interface Meeting { id: number; dayOfWeek: Day; startTime: string; endTime: string; room: string | null }
export interface Section { id: string; component: string; number: string; meetings: Meeting[] }
export interface Course { code: string; title: string; sections: Section[] }
export interface Catalog { name: string; startsOn: string; endsOn: string; courses: Course[] }
export interface Enrollment { sectionIds: string[] }
export interface NextClass { schedule: Schedule; startsAt: string; endsAt: string; minutesUntilStart: number }
export interface Recommendation { nextClass: NextClass | null; route: Route | null; recommendedLeaveTime: string | null; estimatedArrivalTime: string | null; safetyBufferMinutes: number; status: string; message: string; currentTime: string }
export interface AppInfo { status: string; database: string; timezone: string; currentTime: string }
export interface Student { id: number; name: string; program: string }
