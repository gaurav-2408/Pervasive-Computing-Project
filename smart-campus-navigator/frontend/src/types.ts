export type RoutingMode = 'SHORTEST' | 'FASTEST' | 'CONTEXT_AWARE';
export type Congestion = 'LOW' | 'MEDIUM' | 'HIGH';
export type Day = 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY';
export interface CampusLocation { id: number; name: string; latitude: number; longitude: number; type: string; description: string }
export interface Edge { id: number; sourceLocationId: number; destinationLocationId: number; distanceMeters: number; estimatedWalkingTimeMinutes: number; blocked: boolean; congestionLevel: Congestion }
export interface Route { route: CampusLocation[]; edges: Edge[]; totalDistanceMeters: number; estimatedTimeMinutes: number; reason: string; coordinates: [number, number][]; routingMode: RoutingMode; score: number; urgent: boolean }
export interface ScheduleInput { studentId: number; dayOfWeek: Day; startTime: string; endTime: string; destinationLocationId: number; courseName: string }
export interface Schedule extends ScheduleInput { id: number; destination: CampusLocation }
export interface NextClass { schedule: Schedule; startsAt: string; endsAt: string; minutesUntilStart: number }
export interface Recommendation { nextClass: NextClass | null; route: Route | null; recommendedLeaveTime: string | null; estimatedArrivalTime: string | null; safetyBufferMinutes: number; status: string; message: string; currentTime: string }
export interface AppInfo { status: string; database: string; timezone: string; currentTime: string }
export interface Student { id: number; name: string; program: string }
