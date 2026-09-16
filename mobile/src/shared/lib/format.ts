export function formatDuration(seconds: number) {
  // Round the raw value to a whole second ONCE, up front, before deciding
  // which unit boundary applies. Rounding the seconds-remainder independently
  // (after already flooring minutes) let a remainder >= 59.5s round up to an
  // impossible "60s"/"Xm 60s" instead of carrying into the next unit (F-135).
  const totalSeconds = Math.max(0, Math.round(seconds));
  if (totalSeconds < 60) return `${totalSeconds}s`;

  const totalMinutes = Math.floor(totalSeconds / 60);
  const remainingSeconds = totalSeconds % 60;

  if (totalMinutes < 60) {
    return remainingSeconds > 0 ? `${totalMinutes}m ${remainingSeconds}s` : `${totalMinutes}m`;
  }

  const hours = Math.floor(totalMinutes / 60);
  const remainingMinutes = totalMinutes % 60;
  return remainingMinutes > 0 ? `${hours}h ${remainingMinutes}m` : `${hours}h`;
}
