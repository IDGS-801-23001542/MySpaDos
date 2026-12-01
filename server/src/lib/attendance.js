// El margen libera el horario, pero nunca decide por el personal si alguien asistió.
export const NO_SHOW_GRACE_MINUTES = (() => {
  const number = Number(process.env.MYSPA_NO_SHOW_GRACE_MINUTES || 120);
  return Number.isInteger(number) && number >= 1 && number <= 1440 ? number : 120;
})();

export function noShowCutoff(now = new Date(), graceMinutes = NO_SHOW_GRACE_MINUTES) {
  return new Date(now.getTime() - graceMinutes * 60_000);
}

export function reviewIsDue(booking, now = new Date()) {
  return canReviewAttendance(booking) && booking?.endAt
    && new Date(booking.endAt).getTime() <= now.getTime();
}

// Las ausencias automáticas de versiones anteriores también requieren confirmación.
export function attendanceReviewFilter() {
  return { $or: [{ status: 'PENDIENTE' }, { status: 'NO_ASISTIO', attendanceDecision: 'AUTOMATICA' }] };
}
export function canReviewAttendance(booking) {
  return booking?.status === 'PENDIENTE' || (booking?.status === 'NO_ASISTIO' && booking.attendanceDecision === 'AUTOMATICA');
}
export function dueAttendanceFilter(now = new Date()) {
  return { ...attendanceReviewFilter(), $and: [{ $or: [{ startAt: { $lte: now } }, { endAt: { $lte: now } }] }] };
}
export function overdueAttendanceFilter(now = new Date()) {
  return { ...attendanceReviewFilter(), endAt: { $lte: now } };
}
export function expiredSlotFilter(now = new Date()) {
  return { status: 'PENDIENTE', blocksSlot: true, endAt: { $lte: noShowCutoff(now) } };
}
// No se cambia el estado ni se simula una asistencia. Se conserva la cita para revisión.
export async function reconcileExpiredReservations(now = new Date()) {
  const { col } = await import('./db.js');
  return col('reservations').updateMany(expiredSlotFilter(now), { $set: {
    blocksSlot: false, updatedAt: now,
  } });
}
