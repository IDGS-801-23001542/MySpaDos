import { Router } from 'express';
import { col } from '../lib/db.js';
import { route, assert, idParam } from '../lib/http.js';
import { requireAdmin } from '../lib/security.js';
import { spaInstant } from '../lib/time.js';
import { plusDays } from '../lib/dashboardAnalytics.js';
import { AUDIT_PERIODS, auditRange, dailyAudit, auditTotals } from '../lib/auditAnalytics.js';
import { overdueAttendanceFilter } from '../lib/attendance.js';

const router = Router();
router.use(requireAdmin);
router.get('/', route(async (req, res) => {
  const admin = await col('employees').findOne({ userId: req.user.id, status: 'ACTIVO' });
  assert(admin, 403, 'Cuenta de administrador inactiva');
  const period = req.query.period ?? 'today';
  assert(AUDIT_PERIODS.includes(period), 422, 'Periodo inválido');
  const branches = await col('branches').find({}).project({ _id: 0, id: 1, name: 1 }).sort({ name: 1 }).toArray();
  const scope = {};
  if (req.query.branch !== undefined && req.query.branch !== 'all') {
    const branchId = idParam(req.query.branch);
    assert(branches.some(branch => branch.id === branchId), 422, 'Sucursal inválida');
    scope.branchId = branchId;
  }
  const now = new Date();
  const range = auditRange(period, now);
  const { today, from, to, previousFrom, previousTo } = range;
  const futureFrom = plusDays(today, 1), futureTo = plusDays(today, 7);
  async function report(start, end) {
    const [bookings, services] = await Promise.all([
      col('reservations').aggregate([
        { $match: { ...scope, date: { $gte: start, $lte: end } } },
        { $group: { _id: { date: '$date', status: '$status' }, count: { $sum: 1 },
          automatic: { $sum: { $cond: [{ $and: [{ $eq: ['$status', 'NO_ASISTIO'] }, { $eq: ['$attendanceDecision', 'AUTOMATICA'] }] }, 1, 0] } } } },
      ]).toArray(),
      col('services').aggregate([
        { $match: { ...scope, dateTime: { $gte: spaInstant(start, '00:00'), $lt: spaInstant(plusDays(end, 1), '00:00') } } },
        { $group: { _id: { $dateToString: { date: '$dateTime', format: '%Y-%m-%d', timezone: 'America/Mexico_City' } }, count: { $sum: 1 }, cost: { $sum: '$totalCost' } } },
      ]).toArray(),
    ]);
    const rows = dailyAudit(start, end, bookings, services);
    return { rows, totals: auditTotals(rows) };
  }
  const overdue = { ...scope, ...overdueAttendanceFilter(now) };
  const [current, previous, upcoming, overdueCount, oldAutoCount, upcomingCount, todayRemaining] = await Promise.all([
    report(from, to), report(previousFrom, previousTo), report(futureFrom, futureTo),
    col('reservations').countDocuments(overdue),
    col('reservations').countDocuments({ ...scope, status: 'NO_ASISTIO', attendanceDecision: 'AUTOMATICA', endAt: { $lte: now } }),
    col('reservations').countDocuments({ ...scope, status: 'PENDIENTE', date: { $gte: futureFrom } }),
    col('reservations').countDocuments({ ...scope, status: 'PENDIENTE', date: today, startAt: { $gt: now } }),
  ]);
  res.json({ data: { period, range, branches, current, previous, upcoming, overdueCount, oldAutoCount, upcomingCount, todayRemaining, generatedAt: now.toISOString() } });
}));
export default router;
