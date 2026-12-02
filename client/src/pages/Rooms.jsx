import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, ArrowUpRight, CalendarDays, Clock3,
  MapPin, Search, ShieldCheck, WifiOff,
} from 'lucide-react';
import { api, localDateISO } from '../lib.js';
import { useBookingDraft } from '../context/BookingDraftContext.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useOnlineStatus } from '../hooks/useOnlineStatus.js';
import { useDebounce } from '../hooks/useDebounce.js';
import BookingGuests, { initialGuests, resizeGuests } from '../components/BookingGuests.jsx';
import { Alert, Brand, Empty, Field, PageHeader, PrimaryButton, Spinner, Modal } from '../components/UI.jsx';

import RoomArtwork from '../components/RoomArtwork.jsx';

export default function RoomsPage() {
  const online = useOnlineStatus();
  const [rooms, setRooms] = useState([]);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [branchId, setBranchId] = useState('');
  const [error, setError] = useState('');
  const debounced = useDebounce(q);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    Promise.all([api('/public/branches'), api('/public/rooms')])
      .then(([b, r]) => { if (!cancelled) { setBranches(b); setRooms(r); } })
      .catch((reason) => { if (!cancelled) setError(reason.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [online]);

  // A visit to the public catalogue prepares room details for offline reading.
  useEffect(() => {
    if (!online || !rooms.length || !import.meta.env.PROD || !('serviceWorker' in navigator)) return undefined;
    let cancelled = false;
    let triggered = false;
    const prepare = () => {
      if (cancelled || triggered || !navigator.serviceWorker.controller) return;
      triggered = true;
      Promise.allSettled(rooms.slice(0, 30).map((room) => fetch(`/api/public/rooms/${room.id}`, {
        credentials: 'same-origin',
      }))).catch(() => {});
    };
    navigator.serviceWorker.addEventListener('controllerchange', prepare);
    navigator.serviceWorker.ready.then(prepare).catch(() => {});
    prepare();
    return () => {
      cancelled = true;
      navigator.serviceWorker.removeEventListener('controllerchange', prepare);
    };
  }, [rooms, online]);

  const filtered = useMemo(() => rooms.filter((room) => {
    if (branchId && room.branchId !== Number(branchId)) return false;
    const target = `${room.name} ${room.description}`.toLocaleLowerCase('es');
    return target.includes(debounced.trim().toLocaleLowerCase('es'));
  }), [rooms, branchId, debounced]);

  return <div className="container view-page">
    <PageHeader eyebrow="EXPLORA MYSPA2" title="Un espacio para cada momento"
      subtitle="Descubre salas diseñadas para brindarte una pausa especial." />
    {!online && <div className="myspa-offline-note" role="status">
      Estás sin conexión. Puedes consultar las salas visitadas o guardadas, pero no reservar ni revisar horarios.
    </div>}
    <div className="filter-bar">
      <div className="search-field"><Search size={18} />
        <input aria-label="Buscar salas" value={q} onChange={(event) => setQ(event.target.value)}
          placeholder="Buscar por nombre o descripción" />
      </div>
      <select aria-label="Filtrar sucursal" value={branchId} onChange={(event) => setBranchId(event.target.value)}>
        <option value="">Todas las sucursales</option>
        {branches.map((branch) => <option value={branch.id} key={branch.id}>{branch.name}</option>)}
      </select>
    </div>
    <Alert>{error}</Alert>
    {loading ? <Spinner /> : filtered.length ? <div className="room-grid">
      {filtered.map((room, index) => <Link key={room.id} to={`/salas/${room.id}`}
        className={`room-card room-card-${index % 4}`}>
        <div className="room-card-image"><RoomArtwork room={room} online={online} />
          <span className="room-card-overline"><MapPin size={14} /> {room.branchName}</span>
        </div>
        <div className="room-card-body"><div><h3>{room.name}</h3><p>{room.description}</p></div>
          <span className="room-arrow"><ArrowUpRight size={20} /></span>
        </div>
      </Link>)}
    </div> : <Empty title={error ? 'No pudimos cargar las salas' : 'No encontramos salas'}
      description={error ? 'Conéctate y vuelve a intentarlo.' : 'Prueba con otro nombre o sucursal.'} />}
  </div>;
}

export function RoomPage() {
  const { id } = useParams();
  return <RoomBooking key={id} id={id} />;
}

function RoomBooking({ id }) {
  const draft = useBookingDraft();
  const location = useLocation();
  const navigate = useNavigate();
  const [restored] = useState(() => location.state?.restoreBooking && String(draft.current?.roomId) === id ? draft.current : null);
  const [bookingOpen, setBookingOpen] = useState(Boolean(restored));
  const { identity } = useAuth();
  const online = useOnlineStatus();
  const [room, setRoom] = useState(null);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState(restored?.date || '');
  const [slots, setSlots] = useState([]);
  const [scheduleId, setScheduleId] = useState(restored?.scheduleId || '');
  const [partySize, setPartySize] = useState(restored?.partySize || 1);
  const [guests, setGuests] = useState(() => restored?.guests || initialGuests(identity?.profile));
  const [treatments, setTreatments] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const today = localDateISO();

  useEffect(() => {
    let cancelled = false;
    setRoom(null);
    setError('');
    setSuccess('');
    setLoading(true);
    api(`/public/rooms/${id}`)
      .then((value) => { if (!cancelled) { setRoom(value); if ((value.capacity || 1) < 2) { setPartySize(1); setGuests(current => resizeGuests(current, 1)); } } })
      .catch((reason) => { if (!cancelled) setError(reason.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [id, online]);

  useEffect(() => {
    if (restored) draft.current = null;
  }, [restored, draft]);
  useEffect(() => {
    if (!identity?.profile) return;
    const titular = initialGuests(identity.profile)[0];
    setGuests(current => current.map((guest, i) => i === 0 ? { ...guest, name: guest.name || titular.name, phone: guest.phone || titular.phone } : guest));
  }, [identity?.profile]);
  useEffect(() => {
    if (!online) { setTreatments([]); return undefined; }
    let cancelled = false;
    api('/public/treatments').then((data) => {
      if (!cancelled) setTreatments(data);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [online]);

  useEffect(() => {
    if (!online || !date) { setSlots([]); return undefined; }
    let cancelled = false;
    setSlots([]);
    api(`/public/availability?roomId=${id}&date=${date}`)
      .then((data) => { if (!cancelled) {
        setSlots(data);
        setScheduleId(current => current && data.some(slot => String(slot.id) === String(current) && slot.available) ? current : '');
      } })
      .catch((reason) => { if (!cancelled) setError(reason.message); });
    return () => { cancelled = true; };
  }, [id, date, online]);

  function changeSize(value) {
    const size = Number(value);
    setPartySize(size);
    setGuests((current) => resizeGuests(current, size));
  }

  async function reserve(event) {
    event.preventDefault();
    if (!online || !scheduleId || !slots.some(slot => String(slot.id) === String(scheduleId) && slot.available)) return;
    if (!identity) {
      draft.current = { roomId: id, date, scheduleId, partySize, guests: guests.map(guest => ({ ...guest, treatmentIds: [...(guest.treatmentIds || [])] })) };
      navigate('/acceso', { state: { resumeBooking: true } });
      return;
    }
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await api('/reservations', { method: 'POST', body: {
        roomId: Number(id), date, scheduleId: Number(scheduleId), partySize,
        guests: guests.slice(0, partySize).map((guest) => ({
          name: guest.name.trim(), phone: (guest.phone || '').trim(),
          treatmentIds: guest.treatmentIds || [],
        })),
      } });
      setSuccess('Reservación confirmada. El personal revisará los tratamientos solicitados durante tu visita.');
      setSlots((current) => current.map((slot) => slot.id === Number(scheduleId)
        ? { ...slot, available: false } : slot));
      setScheduleId('');
    } catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  }

  const validCoords = room && room.branch &&
    Number.isFinite(Number(room.branch.latitude)) &&
    Number.isFinite(Number(room.branch.longitude));
  const coords = validCoords ? `${room.branch.latitude},${room.branch.longitude}` : '';

  return <div className="container view-page">
    <Link className="back-link" to="/salas"><ArrowLeft size={16} /> Volver a salas</Link>
    {!online && <div className="myspa-offline-note" role="status">
      Vista informativa sin conexión. No se muestran horarios ni se pueden hacer reservaciones.
    </div>}
    {!bookingOpen && <Alert>{error}</Alert>}
    {loading && <Spinner />}
    {!loading && !room && <Empty title="No tenemos guardada esta sala"
      description="Abre Experiencias con internet para cargar los detalles antes de desconectarte." />}
    {room && <div className="room-detail-grid room-detail-solo">
      <div>
        <div className="room-detail-art"><RoomArtwork room={room} online={online} large /></div>
        <div className="room-detail-copy">
          <span className="eyebrow">UNA PAUSA A TU MEDIDA</span>
          <h1>{room.name}</h1>
          <p>{room.description}</p>
          <div className="room-detail-facts">
            <span><MapPin size={18} /> {room.branch.name}</span>
            <span><ShieldCheck size={18} /> Espacio privado · hasta {room.capacity || 1}
              {(room.capacity || 1) === 1 ? ' persona' : ' personas'}</span>
          </div>
          <div className="room-reserve-action"><button className="button button-primary" type="button" disabled={!online || ['ADMIN','EMPLEADO'].includes(identity?.user?.role)} onClick={() => setBookingOpen(true)}><CalendarDays size={20}/> Reservar experiencia <ArrowUpRight size={18}/></button>{['ADMIN','EMPLEADO'].includes(identity?.user?.role) && <p>Reserva en nombre de un cliente desde el panel del personal.</p>}</div>
          <h3>Ubicación de la sucursal</h3>
          <p>{room.branch.address || 'Consulta la ubicación en el mapa.'}</p>
          {room.branch.municipality && <p>{[room.branch.municipality, room.branch.stateName,
            room.branch.postalCode].filter(Boolean).join(', ')}</p>}
          {online && validCoords ? <div className="map-frame">
            <iframe title={`Mapa de ${room.branch.name}`} loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              src={`https://maps.google.com/maps?q=${encodeURIComponent(coords)}&z=14&output=embed`} />
          </div> : <div className="myspa-offline-map" role="status">
            {online ? <MapPin size={22} /> : <WifiOff size={22} />}
            <span>{online ? 'No hay coordenadas para esta sucursal.' : 'El mapa necesita conexión a internet.'}</span>
          </div>}
        </div>
      </div>
      {bookingOpen && <Modal wide title="Reserva tu espacio" subtitle={`${room.name} · ${room.branch.name}`} onClose={() => { if (!busy) setBookingOpen(false); }}>
        <div className="room-booking-modal">
        {!online ? <div className="myspa-offline-note">
          Conéctate para consultar horarios, indicar asistentes y confirmar la reservación.
        </div> : ['ADMIN', 'EMPLEADO'].includes(identity?.user?.role) ? <p>
          Utiliza el panel del personal para reservar en nombre de un cliente.
        </p> : <>
          <p>Selecciona un horario disponible. Una reserva ocupa la sala completa incluso cuando es para dos personas.</p>
          <form onSubmit={reserve} className="form-stack"><Alert>{error}</Alert>
            <Field label="Personas">
              <select value={partySize} onChange={(event) => changeSize(event.target.value)}>
                <option value={1}>1 persona</option>
                {(room.capacity || 1) >= 2 && <option value={2}>2 personas · experiencia en pareja</option>}
              </select>
            </Field>
            <BookingGuests guests={guests} onChange={setGuests}
              partySize={partySize} treatments={treatments} requireName={Boolean(identity)} />
            <Field label="Fecha de la visita">
              <input type="date" min={today} required value={date}
                onChange={(event) => { setDate(event.target.value); setScheduleId(''); setSlots([]); }} />
            </Field>
            <Field label="Horario disponible">
              <select required disabled={!date} value={scheduleId}
                onChange={(event) => setScheduleId(event.target.value)}>
                <option value="">Selecciona una hora</option>
                {slots.map((slot) => <option key={slot.id} value={slot.id}
                  disabled={!slot.available}>{slot.start} – {slot.end}{!slot.available && ' · Ocupado'}</option>)}
              </select>
            </Field>
            {success && <Alert type="success">{success}</Alert>}
            {restored && !success && <p className="field-hint" role="status">Recuperamos tu reservación. Revisa que el horario siga disponible.</p>}
            {!identity ? <button type="button" className="button button-primary button-center" onClick={() => {
              draft.current = { roomId: id, date, scheduleId, partySize, guests: guests.map(guest => ({ ...guest, treatmentIds: [...(guest.treatmentIds || [])] })) };
              navigate('/acceso', { state: { resumeBooking: true } });
            }}>Inicia sesión para reservar <ArrowUpRight size={18} /></button> : <PrimaryButton busy={busy} type="submit" disabled={!slots.some(slot => String(slot.id) === String(scheduleId) && slot.available)}>
              <CalendarDays size={17} /> Confirmar reservación
            </PrimaryButton>}
          </form>
        </>}
        <div className="booking-help"><Clock3 size={18} />
          <span>Los tratamientos son preferencias, no cobros. El servicio real y los consumos se registran después.</span>
        </div>
      </div></Modal>}
    </div>}
  </div>;
}
