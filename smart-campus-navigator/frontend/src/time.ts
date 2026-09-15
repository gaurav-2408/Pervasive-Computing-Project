export const CAMPUS_ZONE = 'Asia/Kolkata';
export const clockTime = (value: string | Date) => new Intl.DateTimeFormat('en-IN', { timeZone: CAMPUS_ZONE, hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(value));
export const dayDate = (value: string | Date) => new Intl.DateTimeFormat('en-IN', { timeZone: CAMPUS_ZONE, weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(value));
export const localTime = (value: string) => clockTime(`2026-01-01T${value}+05:30`);
export const campusInputTime = (date: Date) => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: CAMPUS_ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date);
  const part = (type: string) => parts.find(p => p.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}`;
};
