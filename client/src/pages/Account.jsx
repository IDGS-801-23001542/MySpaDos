import { useEffect, useState } from 'react';
import { CalendarDays, Clock3, Compass, History, KeyRound, TicketCheck, UserRound } from 'lucide-react';
import { api, dateLabel, money, shortDate } from '../lib.js';
import { useAuth } from '../hooks/useAuth.js';
import { ImageUpload } from '../components/ImageUpload.jsx';
import { ProfileAvatar } from '../components/ProfileAvatar.jsx';
import { Alert, Brand, Empty, Field, PageHeader, PrimaryButton, StatusBadge, Modal } from '../components/UI.jsx';

const sections = {
  bookings: [
    ['reservas', CalendarDays, 'Próximas citas'],
    ['anteriores', History, 'Historial de experiencias'],
  ],
  profile: [
    ['perfil', UserRound, 'Mis datos'],
    ['clave', KeyRound, 'Contraseña'],
  ],
};

export default function AccountPage({ mode = 'bookings' }) {
  const { identity, refresh } = useAuth();
  const isStaff = identity?.user?.role !== 'CLIENTE';
  const [tab, setTab] = useState(mode === 'profile' ? 'perfil' : 'reservas');
  const [reservations, setReservations] = useState([]);
  const [services, setServices] = useState([]);
  const [treatments, setTreatments] = useState([]);
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [profile, setProfile] = useState({});
  const [passwords, setPasswords] = useState({ current: '', password: '' });

  useEffect(() => {
    setTab(mode === 'profile' ? 'perfil' : 'reservas');
    setError('');
    setMessage('');
  }, [mode]);

  useEffect(() => { setProfile(identity?.profile || {}); }, [identity]);
  useEffect(() => {
    if (mode !== 'bookings') return;
    api('/reservations').then(setReservations).catch((failure) => setError(failure.message));
    api('/services').then(setServices).catch((failure) => setError(failure.message));
    api('/public/treatments').then(setTreatments).catch(() => {});
  }, [mode]);

  const upcoming = item => item.status === 'PENDIENTE' && (!item.endAt || new Date(item.endAt) > new Date());
  const visibleReservations = reservations.filter(item => tab === 'reservas' ? upcoming(item) : !upcoming(item));
  // Services without a visible reservation remain accessible, including older records.
  const standaloneServices = services.filter(service => !reservations.some(item => service.reservationId != null && String(item.id) === String(service.reservationId)));
  const related = item => services.filter(service => service.reservationId != null && String(service.reservationId) === String(item.id));
  const requested = id => treatments.find(t => String(t.id) === String(id))?.name || `Tratamiento #${id}`;
  const fullname = [identity?.profile?.name, identity?.profile?.lastName].filter(Boolean).join(' ');

  async function cancelBooking(id) {
    if (!window.confirm('¿Cancelar esta reservación?')) return;
    setBusy(true);
    setError('');
    try {
      await api(`/reservations/${id}/cancel`, { method: 'POST' });
      setReservations(await api('/reservations'));
      setMessage('Reservación cancelada correctamente.');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveProfile(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/auth/profile', {
        method: 'PATCH',
        body: {
          name: profile.name,
          lastName: profile.lastName,
          secondLastName: profile.secondLastName || '',
          address: profile.address || '',
          phone: profile.phone || '',
          gender: profile.gender || 'OTRO',
          rfc: profile.rfc || '',
          email: profile.email,
          username: profile.username,
          photoUrl: profile.photoUrl || '',
        },
      });
      await refresh();
      setMessage('Tu perfil se actualizó correctamente.');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/auth/change-password', { method: 'POST', body: passwords });
      window.location.assign('/acceso');
    } catch (failure) {
      setError(failure.message);
      setBusy(false);
    }
  }

  return (
    <div className="container view-page account-page">
      <PageHeader
        eyebrow={mode === 'bookings' ? 'TU HISTORIAL DE BIENESTAR' : 'CONFIGURACIÓN PERSONAL'}
        title={mode === 'bookings' ? 'Mis reservaciones' : 'Mi perfil'}
        subtitle={mode === 'bookings'
          ? 'Consulta y cancela tus reservaciones. Revisa también los tratamientos que has recibido.'
          : 'Actualiza tus datos, tu fotografía y la contraseña de acceso.'}
      />

      <div className="account-hello">
        <ProfileAvatar
          className="account-avatar"
          photoUrl={profile.photoUrl}
          name={fullname || identity?.user?.username || 'usuario'}
          iconSize={37}
        />
        <div>
          <h3>{fullname || identity?.user?.username}</h3>
          <p>{isStaff
            ? `${identity?.user?.role === 'ADMIN' ? 'Administrador' : 'Empleado'} · ${identity?.profile?.position || 'MySpa2'}`
            : `Cliente MySpa2 · ${identity?.profile?.clientNumber || ''}`}</p>
        </div>
      </div>

      <div className="tabs" role="tablist" aria-label={mode === 'bookings' ? 'Reservaciones e historial' : 'Datos personales y acceso'}>
        {sections[mode].map(([key, Icon, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className={tab === key ? 'tab active' : 'tab'}
            onClick={() => { setTab(key); setError(''); setMessage(''); }}
          >
            <Icon size={17} /> {label}
          </button>
        ))}
      </div>
      <Alert>{error}</Alert>
      {message && <Alert type="success">{message}</Alert>}

      {mode === 'bookings' && ['reservas', 'anteriores'].includes(tab) && (
        <div className="experience-grid">
          {visibleReservations.map(item => <article className="experience-card" key={item.id}>
            <div className="experience-top"><span><CalendarDays size={18}/> {shortDate(item.date)}</span><StatusBadge value={item.status}/></div>
            <div className="experience-body"><h3>{item.roomName}</h3><p>{item.branchName}</p><p className="experience-time"><Clock3 size={17}/> {item.scheduleText} · {item.partySize || 1} persona(s)</p>
              {related(item).length > 0 && <p className="experience-note">{related(item).reduce((sum, service) => sum + (service.treatments || []).length, 0)} tratamiento(s) realizado(s)</p>}
            </div><div className="experience-actions"><button type="button" className="button button-outline" onClick={() => setDetail({ booking: item })}>Ver experiencia</button>{upcoming(item) && <button className="text-link cancel-experience" disabled={busy} onClick={() => cancelBooking(item.id)}>Cancelar</button>}</div>
          </article>)}
        {tab === 'anteriores' && standaloneServices.map(service => <article className="experience-card" key={`service-${service.id}`}>
          <div className="experience-top"><span><CalendarDays size={18}/> {dateLabel(service.dateTime)}</span></div><div className="experience-body"><h3>{service.roomName}</h3><p>{service.branchName}</p><p>Atendió: {service.employeeName}</p><p className="experience-note">{(service.treatments || []).length} tratamiento(s) · {money(service.totalCost)} en insumos</p></div><div className="experience-actions"><button type="button" className="button button-outline" onClick={() => setDetail({ service })}>Ver experiencia</button></div>
        </article>)}
        {!(visibleReservations.length || (tab === 'anteriores' && standaloneServices.length)) && <div className="experience-empty"><Empty icon={Compass} title={tab === 'reservas' ? 'No tienes próximas citas' : 'Todavía no hay experiencias anteriores'} description="Aquí podrás consultar los detalles de cada visita."/></div>}
        </div>
      )}
      {detail && <Modal wide title={detail.booking?.roomName || detail.service?.roomName || 'Detalle de experiencia'} subtitle={detail.booking ? `${shortDate(detail.booking.date)} · ${detail.booking.scheduleText}` : dateLabel(detail.service.dateTime)} onClose={() => setDetail(null)}>
        {detail.booking && <><div className="experience-summary"><div><h3>{detail.booking.branchName}</h3><p>{detail.booking.partySize || 1} persona(s)</p></div><StatusBadge value={detail.booking.status}/></div>
          <section className="experience-detail-section"><h3>Tratamientos solicitados</h3>{detail.booking.guests?.length ? detail.booking.guests.map((guest, i) => <div className="experience-detail-row" key={i}><strong>{guest.name}</strong><span>{(guest.treatmentIds || []).map(requested).join(' · ') || 'Sin preferencias registradas'}</span></div>) : <p>Sin información de asistentes.</p>}</section></>}
        <section className="experience-detail-section"><h3>Tratamientos realizados</h3>{(detail.service ? [detail.service] : related(detail.booking)).length ? (detail.service ? [detail.service] : related(detail.booking)).map(service => <div className="experience-service" key={service.id}><div className="experience-detail-row"><strong>{service.employeeName}</strong><span>{dateLabel(service.dateTime)}</span></div>{(service.treatments || []).map((line, i) => <details className="service-expand" key={i}><summary><span>{line.guestName ? `${line.guestName} · ` : ''}{line.name}</span><strong>{money(line.totalCost)}</strong></summary><ul className="experience-products">{(line.products || []).map((product,j) => <li key={j}>{product.name} · {product.quantity} × {money(product.unitCost)} = {money(product.totalCost)}</li>)}</ul></details>)}<div className="experience-detail-row"><span>Costo registrado de insumos</span><strong>{money(service.totalCost)}</strong></div></div>) : <p className="muted">Todavía no hay servicios relacionados con esta reservación.</p>}</section>
        <div className="modal-actions"><button type="button" className="button button-outline" onClick={() => setDetail(null)}>Cerrar</button></div>
      </Modal>}

      {mode === 'profile' && tab === 'perfil' && (
        <form className="surface-card form-grid" onSubmit={saveProfile}>
          <div className="field-full inline-form-heading"><Brand symbolOnly /><div><h2>Datos de mi cuenta</h2><p>Mantén tu información de contacto actualizada.</p></div></div>
          <div className="field-full">
            <Field label="Mi fotografía" hint="Puedes agregar o cambiar tu foto de perfil.">
              <ImageUpload
                value={profile.photoUrl || ''}
                onChange={(photoUrl) => setProfile((old) => ({ ...old, photoUrl }))}
                label="Elegir fotografía"
              />
            </Field>
          </div>
          <Field label="Nombre"><input required value={profile.name || ''} onChange={(e) => setProfile({ ...profile, name: e.target.value })} /></Field>
          <Field label="Apellido paterno"><input required value={profile.lastName || ''} onChange={(e) => setProfile({ ...profile, lastName: e.target.value })} /></Field>
          <Field label="Apellido materno"><input value={profile.secondLastName || ''} onChange={(e) => setProfile({ ...profile, secondLastName: e.target.value })} /></Field>
          <Field label="Teléfono"><input value={profile.phone || ''} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} /></Field>
          <Field label="Domicilio" full><input value={profile.address || ''} onChange={(e) => setProfile({ ...profile, address: e.target.value })} /></Field>
          <Field label="Género">
            <select value={profile.gender || 'OTRO'} onChange={(e) => setProfile({ ...profile, gender: e.target.value })}>
              <option value="FEMENINO">Femenino</option>
              <option value="MASCULINO">Masculino</option>
              <option value="OTRO">Otro</option>
            </select>
          </Field>
          <Field label="RFC (opcional para clientes)">
            <input value={profile.rfc || ''} onChange={(e) => setProfile({ ...profile, rfc: e.target.value })} />
          </Field>
          <Field label="Correo"><input required type="email" value={profile.email || ''} onChange={(e) => setProfile({ ...profile, email: e.target.value })} /></Field>
          <Field label="Nombre de usuario"><input required minLength={4} value={profile.username || ''} onChange={(e) => setProfile({ ...profile, username: e.target.value })} /></Field>
          <div className="field-full"><PrimaryButton type="submit" busy={busy}>Guardar mis cambios</PrimaryButton></div>
        </form>
      )}

      {mode === 'profile' && tab === 'clave' && (
        <form className="surface-card form-stack narrow-form" onSubmit={changePassword}>
          <div className="inline-form-heading"><Brand symbolOnly /><div><h2>Protege tu cuenta</h2><p>Actualiza tu contraseña de acceso.</p></div></div>
          <Field label="Contraseña actual">
            <input type="password" required autoComplete="current-password" value={passwords.current} onChange={(e) => setPasswords({ ...passwords, current: e.target.value })} />
          </Field>
          <Field label="Contraseña nueva" hint="Al menos 10 caracteres, mayúscula, minúscula y número">
            <input type="password" minLength={10} required autoComplete="new-password" value={passwords.password} onChange={(e) => setPasswords({ ...passwords, password: e.target.value })} />
          </Field>
          <PrimaryButton busy={busy} type="submit">Cambiar contraseña</PrimaryButton>
        </form>
      )}
    </div>
  );
}
