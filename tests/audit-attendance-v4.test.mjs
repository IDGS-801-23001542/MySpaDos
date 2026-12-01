import test from 'node:test';
import assert from 'node:assert/strict';
import { auditRange, dailyAudit, auditTotals } from '../server/src/lib/auditAnalytics.js';
import { attendanceReviewFilter, canReviewAttendance, dueAttendanceFilter, overdueAttendanceFilter, expiredSlotFilter } from '../server/src/lib/attendance.js';
import { attendanceReducer, initialAttendanceState } from '../client/src/reducers/attendanceReducer.js';
const now = new Date('2026-12-01T19:00:00Z');
test('hoy, ayer y semana pasada (lunes a domingo) en hora de León', () => {
  assert.deepEqual(auditRange('today', now), {today:'2026-12-01',from:'2026-12-01',to:'2026-12-01',days:1,previousFrom:'2026-11-30',previousTo:'2026-11-30'});
  assert.equal(auditRange('yesterday', now).from, '2026-11-30');
  assert.equal(auditRange('lastWeek', now).from, '2026-11-23');
  assert.equal(auditRange('lastWeek', now).to, '2026-11-29');
  assert.equal(auditRange('last7', now).from, '2026-11-25');
  assert.equal(auditRange('last30', now).days, 30);
  assert.equal(auditRange('today', new Date('2026-12-01T03:00:00Z')).from, '2026-11-30');
});
test('agenda futura empieza mañana y atraviesa cambio de año', () => {
  const range = auditRange('next7', new Date('2026-12-30T18:00Z'));
  assert.equal(range.from, '2026-12-31'); assert.equal(range.to, '2027-01-06');
  assert.equal(range.days, 7);
});
test('gráficas conservan días vacíos, estados y costo separado del número de servicios', () => {
  const rows = dailyAudit('2026-11-25','2026-11-27', [
    {_id:{date:'2026-11-25',status:'ATENDIDA'},count:3},
    {_id:{date:'2026-11-25',status:'NO_ASISTIO'},count:2,automatic:1},
    {_id:{date:'2026-11-27',status:'PENDIENTE'},count:4},
  ], [{_id:'2026-11-25',count:2,cost:100.25},{_id:'2026-11-27',count:1,cost:20.2}]);
  assert.equal(rows.length,3); assert.equal(rows[1].total,0); assert.equal(rows[1].cost,0);
  assert.deepEqual(auditTotals(rows),{total:9,pending:4,attended:3,canceled:0,noShow:2,automatic:1,other:0,services:3,cost:120.45});
});
test('una cita de hace seis días no queda excluida por antigüedad', () => {
  const booking = { status:'PENDIENTE', blocksSlot:true, startAt:new Date('2026-11-25T23:00Z'), endAt:new Date('2026-11-26T00:00Z') };
  const filter = dueAttendanceFilter(now);
  assert.equal(canReviewAttendance(booking),true);
  assert(booking.startAt <= filter.$and[0].$or[0].startAt.$lte);
  assert(booking.endAt <= overdueAttendanceFilter(now).endAt.$lte);
  assert(booking.endAt <= expiredSlotFilter(now).endAt.$lte);
  assert.equal(expiredSlotFilter(now).status,'PENDIENTE');
  assert.equal(expiredSlotFilter(now).blocksSlot,true);
  assert.equal(Object.keys(expiredSlotFilter(now).endAt).length,1);
});
test('ausencias automáticas sí; canceladas, atendidas y ausencias manuales no', () => {
  assert.equal(canReviewAttendance({status:'NO_ASISTIO',attendanceDecision:'AUTOMATICA'}),true);
  for (const status of ['CANCELADA','ATENDIDA','NO_ASISTIO']) assert.equal(canReviewAttendance({status,attendanceDecision:'MANUAL'}),false);
  assert.deepEqual(attendanceReviewFilter().$or,[{status:'PENDIENTE'},{status:'NO_ASISTIO',attendanceDecision:'AUTOMATICA'}]);
});
test('posponer un aviso no lo pierde; reaparece al cumplirse el plazo o al pasar de inicio a fin', () => {
  const first = {id:42,noticeKey:'42:inicio'};
  const final = {id:42,noticeKey:'42:fin'};
  let state=attendanceReducer(initialAttendanceState,{type:'SYNC',due:[first],now:1000});
  state=attendanceReducer(state,{type:'DISMISS',id:first.noticeKey,until:301000});
  assert.deepEqual(attendanceReducer(state,{type:'SYNC',due:[first],now:2000}).dismissed,[first.noticeKey]);
  assert.deepEqual(attendanceReducer(state,{type:'SYNC',due:[first],now:301000}).dismissed,[]);
  assert.deepEqual(attendanceReducer(state,{type:'SYNC',due:[final],now:2000}).dismissed,[]);
  assert.deepEqual(attendanceReducer(state,{type:'REARM'}).dismissed,[]);
  assert.equal(attendanceReducer(state,{type:'DONE',id:42}).due.length,0);
});
