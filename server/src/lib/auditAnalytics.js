import { plusDays, spaDayISO } from './dashboardAnalytics.js';

export const AUDIT_PERIODS = ['today', 'yesterday', 'lastWeek', 'last7', 'last30', 'next7'];
export function auditRange(period, now = new Date()) {
  const today = spaDayISO(now);
  let from = today, to = today;
  if (period === 'yesterday') from = to = plusDays(today, -1);
  if (period === 'lastWeek') {
    const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
    const monday = plusDays(today, -((weekday + 6) % 7));
    from = plusDays(monday, -7); to = plusDays(monday, -1);
  }
  if (period === 'last7') { from = plusDays(today, -6); }
  if (period === 'last30') { from = plusDays(today, -29); }
  if (period === 'next7') { from = plusDays(today, 1); to = plusDays(today, 7); }
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
  return { today, from, to, days, previousFrom: plusDays(from, -days), previousTo: plusDays(from, -1) };
}
const statusKey = { PENDIENTE: 'pending', ATENDIDA: 'attended', CANCELADA: 'canceled', NO_ASISTIO: 'noShow' };
const blank = () => ({ total: 0, pending: 0, attended: 0, canceled: 0, noShow: 0, automatic: 0, other: 0, services: 0, cost: 0 });
const round = n => Math.round((n + Number.EPSILON) * 100) / 100;
export function dailyAudit(from, to, bookingGroups, serviceGroups) {
  const map = new Map();
  for (let day = from; day <= to; day = plusDays(day, 1)) map.set(day, { date: day, ...blank() });
  for (const { _id, count, automatic } of bookingGroups) {
    const row = map.get(_id.date);
    if (!row) continue;
    const key = statusKey[_id.status] || 'other';
    row[key] += count; row.total += count; row.automatic += automatic || 0;
  }
  for (const { _id, count, cost } of serviceGroups) {
    const row = map.get(_id);
    if (row) { row.services += count; row.cost = round(row.cost + Number(cost || 0)); }
  }
  return [...map.values()];
}
export function auditTotals(rows) {
  const result = blank();
  for (const row of rows) for (const key of Object.keys(result)) result[key] += row[key] || 0;
  result.cost = round(result.cost);
  return result;
}
