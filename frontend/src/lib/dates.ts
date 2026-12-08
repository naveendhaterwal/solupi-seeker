const IST = 'Asia/Kolkata';
const dayKey = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: IST });

/** 2:47 PM */
export function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: IST }).replace('am', 'AM').replace('pm', 'PM');
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Day/month/year in IST, independent of the runtime's locale data. */
function parts(iso: string) {
  const [y, m, d] = dayKey(new Date(iso)).split('-').map(Number);
  return { y, m: MONTHS[m - 1], d };
}

/** 06 Oct 2026 */
export function formatDate(iso: string) {
  const { y, m, d } = parts(iso);
  return `${String(d).padStart(2, '0')} ${m} ${y}`;
}

/** "30 Oct '26" for Activity row date subtitle */
export function formatActivityDate(iso: string) {
  const { y, m, d } = parts(iso);
  const shortYear = String(y).slice(-2);
  return `${d} ${m} '${shortYear}`;
}

/** "Today" · "Yesterday" · "30 Sep" (short form for row subtitles) */
export function relativeDay(iso: string, short = true) {
  const d = new Date(iso);
  const now = new Date();
  const today = dayKey(now);
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (dayKey(d) === today) return 'Today';
  if (dayKey(d) === dayKey(yesterday)) return 'Yesterday';
  const { y, m, d: day } = parts(iso);
  return short ? `${day} ${m}` : `${day} ${m} ${y}`;
}

/** Group header for Activity: Today · Yesterday · 30 Sep 2026 */
export function groupLabel(iso: string) {
  return relativeDay(iso, false);
}

/** "Good morning" · "Good afternoon" · "Good evening", in IST. */
export function greeting(now = new Date()) {
  const h = Number(now.toLocaleTimeString('en-GB', { hour: '2-digit', hour12: false, timeZone: IST }).slice(0, 2));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}
