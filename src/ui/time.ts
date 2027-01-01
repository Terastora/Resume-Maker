const DAY = 86_400_000;

/** "Today 14:05", "Yesterday 09:12", "12 May 2026". Uses the browser's locale. */
export function formatMoment(at: number): string {
  const d = new Date(at);
  const time = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  const midnight = new Date().setHours(0, 0, 0, 0);
  if (at >= midnight) return `Today ${time}`;
  if (at >= midnight - DAY) return `Yesterday ${time}`;
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}
