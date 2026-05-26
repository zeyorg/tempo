export function todayKey() {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
}

export function todayKeyFromTime(time: number) {
  const date = new Date(time);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function formatClock(secs: number) {
  const minutes = Math.floor(secs / 60);
  const seconds = secs % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatDurationLabel(minutes: number) {
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (mins === 0) return `${hours}h`;
  if (mins === 30) return `${hours}.5h`;
  return `${hours}h ${mins}m`;
}

export function formatBreakingPoint(minute: number | null) {
  if (minute === null) return null;
  if (minute <= 1) return 'in the first minute';
  return `around minute ${minute}`;
}

export function formatProfileBreakingPoint(minute: number | null) {
  if (minute === null) return '-';
  if (minute <= 1) return 'First min';
  return `${minute}m`;
}

export function formatFirstUrge(minute: number | null) {
  if (minute === null) return 'No urge logged';
  if (minute <= 1) return 'First minute';
  return `Minute ${minute}`;
}