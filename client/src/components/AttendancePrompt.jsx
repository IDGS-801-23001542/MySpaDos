import { useEffect, useReducer } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Alert, Modal } from './UI.jsx';
import { api, shortDate } from '../lib.js';
import { useAuth } from '../hooks/useAuth.js';
import { attendanceReducer, initialAttendanceState } from '../reducers/attendanceReducer.js';

/** Aviso cuando inicia la cita y confirmación cuando termina.
 * Solo personal autenticado; la decisión de asistencia siempre es explícita. */
export function AttendancePrompt() {
  const { identity } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [state, dispatch] = useReducer(attendanceReducer, initialAttendanceState);
  const canReview = ['ADMIN', 'EMPLEADO'].includes(identity?.user?.role)
    && location.pathname.startsWith('/personal')
    && !location.pathname.startsWith('/personal/servicios');

  useEffect(() => {
    if (!canReview) {
      dispatch({ type: 'CLEAR' });
      return undefined;
    }
    let active = true;
    let latestRequest = 0;
    async function refresh() {
      const request = ++latestRequest;
      try {
        const records = await api('/reservations/attendance-due');
        if (!active || request !== latestRequest) return;
        const now = Date.now();
        const due = records
          .map((item) => ({ ...item, noticeKey: `${item.id}:${item.finished ? 'fin' : 'inicio'}` }))
          .sort((a, b) => Number(b.finished) - Number(a.finished) || new Date(a.startAt || a.endAt) - new Date(b.startAt || b.endAt));
        dispatch({ type: 'SYNC', due, now });
      } catch {
        // La conexión puede estar temporalmente caída en la PWA.
      }
    }
    function reviewNow() { dispatch({ type: 'REARM' }); refresh(); }
    refresh();
    const interval = window.setInterval(refresh, 30_000);
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    window.addEventListener('myspa:reservations-updated', refresh);
    window.addEventListener('myspa:review-attendance', reviewNow);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', refresh);
      window.removeEventListener('myspa:reservations-updated', refresh);
      window.removeEventListener('myspa:review-attendance', reviewNow);
    };
  }, [canReview, identity?.user?.id]);

  if (!canReview) return null;
  const booking = state.due.find((item) => !state.dismissed.includes(item.noticeKey));
  if (!booking) return null;

  function dismiss() {
    if (!state.saving) dispatch({ type: 'DISMISS', id: booking.noticeKey, until: Date.now() + 5 * 60_000 });
  }
  async function confirmAbsence() {
    dispatch({ type: 'START' });
    try {
      await api(`/reservations/${booking.id}/no-show`, { method: 'POST' });
      dispatch({ type: 'DONE', id: booking.id });
      window.dispatchEvent(new Event('myspa:reservations-updated'));
    } catch (error) {
      dispatch({ type: 'ERROR', message: error.message });
    }
  }
  function openService() {
    dismiss();
    navigate(`/personal/servicios?reservacion=${booking.id}`);
  }

  return <Modal
    title={booking.finished ? 'Confirmar asistencia' : 'Es hora de la cita'}
    subtitle={booking.finished
      ? 'El horario terminó y la asistencia requiere confirmación, incluso si fue hace varios días.'
      : 'La reservación ya inició: confirma que el personal esté listo para recibir al cliente.'}
    onClose={dismiss}>
    <div className="form-stack attendance-content">
      <div className="attendance-booking-info">
        <span><strong>Cliente:</strong> {booking.clientName}</span>
        <span><strong>Sala:</strong> {booking.roomName}</span>
        <span><strong>Sucursal:</strong> {booking.branchName}</span>
        <span><strong>Fecha:</strong> {shortDate(booking.date)}</span>
        <span><strong>Horario:</strong> {booking.scheduleText}</span>
      </div>
      <p className="muted">{booking.finished
        ? 'Si se prestó el tratamiento, registra el servicio. Si no acudió, marca la ausencia. La cita seguirá pendiente de revisión hasta que confirmes una opción.'
        : 'Esta es una notificación al personal. La opción «No asistió» aparecerá solo después de que termine el horario.'}</p>
      {booking.attendanceDecision === 'AUTOMATICA' && <Alert type="success">Una versión anterior marcó esta cita como ausencia automática. Confirma o corrige el resultado.</Alert>}
      <p className="attendance-queue-count" role="status">{state.due.filter((item) => !state.dismissed.includes(item.noticeKey)).length} aviso(s) por revisar</p>
      <Alert>{state.error}</Alert>
      <div className="modal-actions">
        <button type="button" className="button button-outline" disabled={state.saving} onClick={dismiss}>Revisar en 5 min</button>
        {booking.finished && <button type="button" className="button button-danger-outline"
          disabled={state.saving} onClick={confirmAbsence}>No asistió</button>}
        <button type="button" className="button button-primary" disabled={state.saving}
          onClick={openService}>Registrar servicio</button>
      </div>
    </div>
  </Modal>;
}
