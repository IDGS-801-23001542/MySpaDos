import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarDays, MapPin, UserRound, Eye, ClipboardList, ChevronLeft, ChevronRight, Edit3, Plus, PlusCircle, ReceiptText, Search, Trash2, X } from 'lucide-react';
import { api, dateLabel, money, shortDate, localDateTimeInput } from '../lib.js';
import { useAuth } from '../hooks/useAuth.js';
import { useDebounce } from '../hooks/useDebounce.js';
import { Alert, Empty, Field, Modal, PageHeader, PrimaryButton, Spinner } from '../components/UI.jsx';

let nextEditorLine = 0;
const editorLineId = () => ++nextEditorLine;
const newLine = (guestIndex = 0) => ({ editorKey: editorLineId(), guestIndex, treatmentId: '', products: [{ productId: '', quantity: 1 }] });

function suggestedLines(booking, treatments) {
  const lines = (booking?.guests || []).flatMap((guest, guestIndex) =>
    (guest.treatmentIds || []).map((treatmentId) => {
      const treatment = treatments.find((item) => item.id === treatmentId);
      if (!treatment) return null;
      return {
        editorKey: editorLineId(), guestIndex, treatmentId,
        products: treatment.defaultProducts?.length
          ? treatment.defaultProducts.map((entry) => ({ productId: entry.productId, quantity: entry.quantity }))
          : [{ productId: '', quantity: 1 }],
      };
    }).filter(Boolean));
  return lines.length ? lines : [newLine()];
}
const base = { reservationId: '', employeeId: '', dateTime: '', treatments: [newLine()] };

export default function ServicesPage() {
  const { identity } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [history, setHistory] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState('');
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const [page, setPage] = useState(1);
  const [reservations, setReservations] = useState([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [reservationContext, setReservationContext] = useState(null);
  const [contextLoading, setContextLoading] = useState(false);
  const [contextError, setContextError] = useState('');
  const [contextAttempt, setContextAttempt] = useState(0);
  const [catalogReady, setCatalogReady] = useState(false);
  const [catalogError, setCatalogError] = useState('');
  const [catalogAttempt, setCatalogAttempt] = useState(0);
  const [products, setProducts] = useState([]);
  const [treatments, setTreatments] = useState([]);
  const [edit, setEdit] = useState(null);
  const [view, setView] = useState(null);
  const [form, setForm] = useState(base);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const suggestedFor = useRef(null);
  const dateSuggestedFor = useRef(null);

  async function load() {
    setHistoryRefresh((value) => value + 1);
    setListLoading(true); setListError('');
    try {
      const [allReservations, due] = await Promise.all([api('/reservations?status=PENDIENTE'), api('/reservations/attendance-due')]);
      setReservations([...new Map([...due, ...allReservations].map((r) => [r.id, r])).values()]);
    } catch (e) { setListError(e.message); }
    finally { setListLoading(false); }
  }
  useEffect(() => { load(); }, []);
  useEffect(() => {
    let active = true;
    setHistoryLoading(true); setHistoryError('');
    const params = new URLSearchParams({ page: String(page), q: debouncedQuery });
    api(`/services/history?${params}`).then((data) => {
      if (active) setHistory(data);
    }).catch((e) => { if (active) { setHistory(null); setHistoryError(e.message); } })
      .finally(() => { if (active) setHistoryLoading(false); });
    return () => { active = false; };
  }, [page, debouncedQuery, historyRefresh]);
  useEffect(() => {
    let active = true;
    setCatalogReady(false); setCatalogError('');
    Promise.all([api('/manage/products?status=ACTIVO'), api('/manage/treatments?status=ACTIVO')])
      .then(([allProducts, allTreatments]) => {
        if (!active) return;
        setProducts(allProducts); setTreatments(allTreatments); setCatalogReady(true);
      }).catch((e) => { if (active) setCatalogError(e.message); });
    return () => { active = false; };
  }, [catalogAttempt]);

  const reservationId = Number(form.reservationId);
  const contextMatches = reservationContext?.booking?.id === reservationId;
  const selectedBooking = contextMatches ? reservationContext.booking : null;
  const myEmployees = contextMatches ? reservationContext.employees : [];
  const availableReservations = reservations.filter((r) => r.status === 'PENDIENTE' || (r.status === 'NO_ASISTIO' && r.attendanceDecision === 'AUTOMATICA'));

  useEffect(() => {
    const id = Number(searchParams.get('reservacion'));
    if (!Number.isSafeInteger(id) || id <= 0) return;
    suggestedFor.current = null; dateSuggestedFor.current = null;
    setEdit('new'); setError(''); setReservationContext(null);
    setForm({ ...base, reservationId: id, dateTime: localDateTimeInput(), treatments: [newLine()] });
    setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    setReservationContext(null); setContextError('');
    if (!edit || !reservationId) { setContextLoading(false); return; }
    let active = true;
    setContextLoading(true);
    api(`/services/reservation/${reservationId}`).then((data) => {
      if (!active) return;
      setReservationContext(data);
      const suggestDate = edit === 'new' && dateSuggestedFor.current !== reservationId;
      const serviceDate = data.booking?.startAt && new Date(data.booking.startAt) <= new Date() ? data.booking.startAt : new Date();
      if (edit === 'new') dateSuggestedFor.current = reservationId;
      setForm((old) => Number(old.reservationId) !== reservationId ? old : {
        ...old, ...(suggestDate ? { dateTime: localDateTimeInput(serviceDate) } : {}), employeeId: data.employees.some((e) => e.id === Number(old.employeeId)) ? old.employeeId : '',
      });
    }).catch((e) => { if (active) setContextError(e.message); })
      .finally(() => { if (active) setContextLoading(false); });
    return () => { active = false; };
  }, [edit, reservationId, contextAttempt]);

  useEffect(() => {
    if (edit !== 'new' || !selectedBooking || !catalogReady || suggestedFor.current === selectedBooking.id) return;
    suggestedFor.current = selectedBooking.id;
    setForm((old) => Number(old.reservationId) !== selectedBooking.id ? old : {
      ...old, treatments: suggestedLines(selectedBooking, treatments),
    });
  }, [edit, selectedBooking, catalogReady, treatments]);

  const bookingGuests = selectedBooking?.guests || edit?.guests || [];
  const guestCount = Math.max(1, selectedBooking?.partySize || edit?.partySize || 1, ...form.treatments.map(line => Number(line.guestIndex || 0) + 1));
  const guestList = Array.from({length: guestCount}, (_, index) => ({ index, name: bookingGuests[index]?.name || (index === 0 ? 'Titular' : `Acompañante ${index}`) }));
  const bookingUnavailable = edit === 'new' && selectedBooking && !(selectedBooking.status === 'PENDIENTE' || (selectedBooking.status === 'NO_ASISTIO' && selectedBooking.attendanceDecision === 'AUTOMATICA'));
  const employeeValid = myEmployees.some((employee) => employee.id === Number(form.employeeId));
  const canSave = catalogReady && treatments.length > 0 && products.length > 0 && contextMatches && !contextLoading && !contextError && !bookingUnavailable && employeeValid;

  const preview = useMemo(() => {
    let sum = 0;
    const breakdown = form.treatments.map((line) => {
      const cost = line.products.reduce((acc, p) => {
        const product = products.find((item) => item.id === Number(p.productId));
        return acc + (product?.usePrice || 0) * Number(p.quantity || 0);
      }, 0);
      sum += cost;
      return { treatment: treatments.find((t) => t.id === Number(line.treatmentId))?.name || 'Tratamiento por seleccionar', cost };
    });
    return { total: sum, breakdown };
  }, [form.treatments, products, treatments]);

  function newService() {
    suggestedFor.current = null; dateSuggestedFor.current = null;
    setEdit('new'); setError('');
    setReservationContext(null);
    setForm({ ...base,
      dateTime: localDateTimeInput(), treatments: [newLine()] });
  }
  function editService(service) {
    setEdit(service); setError('');
    setForm({
      reservationId: service.reservationId, employeeId: service.employeeId,
      dateTime: localDateTimeInput(service.dateTime),
      treatments: service.treatments.map((line) => ({ editorKey: editorLineId(), guestIndex: line.guestIndex || 0, treatmentId: line.treatmentId,
        products: line.products.map((p) => ({ productId: p.productId, quantity: p.quantity })) })),
    });
  }
  function updateLine(index, updater) {
    setForm((old) => ({ ...old, treatments: old.treatments.map((line, i) => i === index ? updater(line) : line) }));
  }
  function updateProduct(lineIndex, productIndex, changes) {
    updateLine(lineIndex, (line) => ({ ...line, products: line.products.map((p, i) => i === productIndex ? { ...p, ...changes } : p) }));
  }
  async function save(event) {
    event.preventDefault();
    if (!canSave) { setError('Selecciona una reservación disponible y un empleado activo de su sucursal.'); return; }
    setBusy(true); setError('');
    try {
      const body = {
        ...form, dateTime: new Date(form.dateTime).toISOString(),
        reservationId: Number(form.reservationId), employeeId: Number(form.employeeId),
        treatments: form.treatments.map((line) => ({ guestIndex: Number(line.guestIndex || 0), treatmentId: Number(line.treatmentId),
          products: line.products.map((p) => ({ productId: Number(p.productId), quantity: Number(p.quantity) })) })),
      };
      await api(edit === 'new' ? '/services' : `/services/${edit.id}`, {
        method: edit === 'new' ? 'POST' : 'PATCH', body,
      });
      setEdit(null); setMessage('Servicio guardado. Costos calculados y reservación actualizada.'); await load();
      window.dispatchEvent(new Event('myspa:reservations-updated'));
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  async function remove(item) {
    if (!window.confirm('¿Eliminar físicamente este servicio? Esta operación no se puede deshacer.')) return;
    setBusy(true); setError('');
    try { await api(`/services/${item.id}`, { method: 'DELETE' }); await load(); setMessage('Servicio eliminado.'); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  return <div className="staff-view">
    <PageHeader eyebrow="EXPERIENCIAS REALIZADAS" title="Servicios e historial" subtitle={identity.user.role === 'ADMIN' ? 'Consulta todos los servicios registrados de todas las sucursales, o registra una nueva atención.' : 'Consulta el historial de tu sucursal o registra una nueva atención.'} actions={<button className="button button-primary" onClick={newService}><Plus size={18} /> Registrar servicio</button>} />
    <Alert>{error}</Alert>{message && <Alert type="success">{message}</Alert>}
    {listError && <div><Alert>No fue posible cargar las reservaciones pendientes: {listError}</Alert><button type="button" className="button button-outline" onClick={load}>Actualizar lista</button></div>}
    <section className="history-heading" aria-labelledby="service-history-title">
      <div><span className="eyebrow">REGISTRO DE ATENCIONES</span><h2 id="service-history-title">Historial completo</h2>
        <p>{identity.user.role === 'ADMIN' ? 'Todas las sucursales' : 'Tu sucursal'} · Sin límite de antigüedad</p></div>
      <div className="history-search"><div className="search-field"><Search size={18} /><input aria-label="Buscar en todo el historial" placeholder="Cliente, empleado, sala, producto o folio" maxLength={80} value={query} onChange={(e) => { setPage(1); setQuery(e.target.value); }} /></div>
        <button type="button" className="button button-outline" disabled={historyLoading} onClick={() => setHistoryRefresh((n) => n + 1)}>Actualizar</button></div>
    </section>
    {historyError ? <Alert>No se pudo cargar el historial: {historyError}</Alert> : historyLoading || query !== debouncedQuery ? <Spinner text="Consultando historial..." /> : history && <>
      <p className="history-count" role="status">{history.total} {history.total === 1 ? 'servicio' : 'servicios'} {query.trim() ? 'encontrados' : 'registrados'} · Más recientes primero</p>
      {history.items.length ? <div className="service-admin-list history-cards">{history.items.map((service) => <article className="surface-card history-service-card" key={service.id}>
        <div className="lux-service-card-head"><div><span className="lux-overline">Atención realizada</span><h3>{service.clientName}</h3></div><div className="lux-service-cost"><small>Costo de insumos</small><strong>{money(service.totalCost)}</strong></div></div>
        <div className="lux-service-facts"><div className="lux-fact"><CalendarDays size={19}/><span>{dateLabel(service.dateTime)}</span></div><div className="lux-fact"><MapPin size={19}/><span>{service.roomName} · {service.branchName}</span></div><div className="lux-fact"><UserRound size={19}/><span>Atendió: {service.employeeName}</span></div><div className="lux-fact"><ClipboardList size={19}/><span>{(service.treatments || []).length} tratamiento(s)</span></div></div>
        <footer className="lux-record-actions"><button type="button" className="lux-view-action" onClick={() => setView(service)}><Eye size={18}/> Ver detalles</button><div className="lux-icon-actions"><button type="button" title="Editar" aria-label="Editar servicio" onClick={() => editService(service)}><Edit3 size={18}/></button><button type="button" title="Eliminar" aria-label="Eliminar servicio" disabled={busy} onClick={() => remove(service)}><Trash2 size={18}/></button></div></footer>
      </article>)}</div> : <Empty title={query.trim() ? 'No hay coincidencias' : 'Aún no hay servicios registrados'} description={query.trim() ? 'Cambia el texto de búsqueda para consultar otros servicios.' : 'Registra un servicio asociado a una reservación pendiente.'} />}
      {history.pages > 1 && <nav className="history-pagination" aria-label="Páginas del historial">
        <button type="button" className="button button-outline" disabled={history.page <= 1} onClick={() => setPage(history.page - 1)}><ChevronLeft size={18} /> Anterior</button>
        <span>Página {history.page} de {history.pages}</span>
        <button type="button" className="button button-outline" disabled={history.page >= history.pages} onClick={() => setPage(history.page + 1)}>Siguiente <ChevronRight size={18} /></button>
      </nav>}
    </>}

    {view && <Modal wide title="Detalle del servicio" onClose={() => setView(null)}><div className="lux-detail-hero"><div><h3>{view.clientName}</h3><p>{view.roomName} · {view.branchName}</p></div><div className="lux-service-cost"><small>Costo de insumos</small><strong>{money(view.totalCost)}</strong></div></div><div className="lux-service-facts"><div className="lux-fact"><CalendarDays size={19}/>{dateLabel(view.dateTime)}</div><div className="lux-fact"><UserRound size={19}/>Atendió: {view.employeeName}</div></div><section className="lux-detail-section"><h3>Tratamientos realizados</h3>{(view.treatments || []).map((line,i) => <div className="lux-service-treatment" key={i}><div><h4>{line.name}</h4><p>{line.guestName || 'Asistente'}</p></div><strong>{money(line.totalCost)}</strong><ul className="lux-recipe-list">{(line.products || []).map((product,j)=><li key={j}><span>{product.name}{product.brand ? ` · ${product.brand}` : ''}<small>{product.quantity} × {money(product.unitCost)}</small></span><strong>{money(product.totalCost)}</strong></li>)}</ul></div>)}</section><details className="lux-technical"><summary>Referencias de registro</summary><p>Servicio: {view.id} · Reservación: {view.reservationId}</p></details><div className="modal-actions"><button type="button" className="button button-outline" onClick={() => setView(null)}>Cerrar</button><button type="button" className="button button-primary" onClick={() => {editService(view);setView(null);}}>Editar servicio</button></div></Modal>}
    {edit && <Modal wide title={edit === 'new' ? 'Registrar servicio' : 'Editar servicio'} subtitle="Revisa las aplicaciones y los productos utilizados." onClose={() => setEdit(null)}>
      <form onSubmit={save} className="form-stack service-editor-form lux-service-editor" onInvalidCapture={event => { const panel = event.target.closest('details'); if (panel) panel.open = true; }}><Alert>{error}</Alert>
        <section className="service-form-step">
          <h3 className="lux-section-heading">Datos de la cita</h3>
          {edit === 'new' && <Field label="Seleccionar cita"><select required value={form.reservationId} disabled={edit !== 'new'} onChange={(e) => {
            suggestedFor.current = null; dateSuggestedFor.current = null;
            setReservationContext(null); setContextError(''); setError('');
            setForm({ ...form, reservationId: e.target.value, employeeId: '', treatments: [newLine()] });
          }}><option value="">{listLoading ? 'Cargando reservaciones…' : 'Elige una reservación pendiente'}</option>
            {availableReservations.map((r) => <option key={r.id} value={r.id}>{r.clientName} · {r.roomName} · {r.branchName} · {shortDate(r.date)} · {r.scheduleText}</option>)}
            {reservationId > 0 && !availableReservations.some((r) => r.id === reservationId) && <option value={reservationId}>{selectedBooking ? `${selectedBooking.clientName} · ${selectedBooking.roomName}` : 'Reservación seleccionada'}</option>}
          </select></Field>}
          {edit === 'new' && !reservationId && !listLoading && !availableReservations.length && <p className="field-hint">{listError ? 'No se pudo cargar la lista de reservaciones.' : 'No hay reservaciones pendientes.'} <button type="button" className="text-link" onClick={load}>Actualizar lista</button></p>}
          {selectedBooking && <div className="service-booking-summary">
            <div className="service-booking-title"><h3>{selectedBooking.clientName}</h3></div>
            <div><span>Sala</span><strong>{selectedBooking.roomName}</strong></div>
            <div><span>Sucursal</span><strong>{selectedBooking.branchName}</strong></div>
            <div><span>Fecha</span><strong>{shortDate(selectedBooking.date)}</strong></div>
            <div><span>Horario de cita</span><strong>{selectedBooking.scheduleText}</strong></div>
          <div className="form-grid lux-service-summary-fields">
            <Field label="Atendido por">
              <select required disabled={!contextMatches || contextLoading || !myEmployees.length || Boolean(bookingUnavailable)} value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })}>
                <option value="">{contextLoading ? 'Consultando personal…' : !reservationId ? 'Primero elige una reservación' : !contextMatches ? 'Personal no disponible' : !myEmployees.length ? 'Sin empleados activos' : 'Seleccionar empleado'}</option>
                {myEmployees.map((e) => <option key={e.id} value={e.id}>{[e.name, e.lastName, e.secondLastName].filter(Boolean).join(' ')} · {e.position}</option>)}
              </select>
            </Field>
            <Field label="Fecha real del servicio"><input required type="datetime-local" value={form.dateTime} onChange={(e) => setForm({ ...form, dateTime: e.target.value })} /></Field>
          </div>
          </div>}
          {selectedBooking?.attendanceDecision === 'AUTOMATICA' && edit === 'new' && <Alert type="success">Cita marcada automáticamente como ausencia por una versión anterior. Guarda el servicio solo si realmente se atendió.</Alert>}
          {bookingUnavailable && <Alert>Esta reservación ya no está pendiente. Selecciona otra para registrar un servicio.</Alert>}
          {contextError && <div><Alert>No fue posible consultar la cita y su personal: {contextError}</Alert><button type="button" className="button button-outline" onClick={() => setContextAttempt((n) => n + 1)}>Reintentar consulta</button></div>}
          {contextMatches && !contextLoading && !myEmployees.length && <div className="service-no-employees" role="status">
            <strong>No hay empleados activos en {selectedBooking.branchName}.</strong><p>El servicio debe quedar asociado a quien realmente atendió en esa sucursal.</p>
            {identity.user.role === 'ADMIN' ? <p>Revisa la sucursal y el estatus del personal en <Link className="text-link" to="/personal/empleados" target="_blank" rel="noopener">Empleados (abre otra pestaña)</Link>. Después vuelve aquí y actualiza la lista.</p> : <p>Solicita al administrador que revise el personal asignado.</p>}
            <button type="button" className="button button-outline" onClick={() => setContextAttempt((n) => n + 1)}>Actualizar empleados</button>
          </div>}
          {catalogError && <div><Alert>No fue posible cargar tratamientos y productos: {catalogError}</Alert><button type="button" className="button button-outline" onClick={() => setCatalogAttempt((n) => n + 1)}>Reintentar catálogos</button></div>}
          {!catalogReady && !catalogError && <p role="status" className="muted">Cargando tratamientos y productos…</p>}
          {catalogReady && (!treatments.length || !products.length) && <Alert>Para registrar servicios debe existir al menos un tratamiento y un producto activo.</Alert>}
        </section>
        <div className="form-section-title"><div><h3>Tratamientos realizados</h3><p className="muted">Abre cada tratamiento para ajustar los productos.</p></div></div>
        {guestList.map(guest => <section className="service-guest-group" key={guest.index}>
          <header className="service-guest-heading"><div><h3>{guest.name}</h3></div><button type="button" className="button button-outline" onClick={() => { const line = newLine(guest.index); setForm(old => ({ ...old, treatments: [...old.treatments, line] })); }}><PlusCircle size={17}/> Agregar</button></header>
          {bookingGuests[guest.index]?.treatmentIds?.length > 0 && <p className="muted">Solicitados: {bookingGuests[guest.index].treatmentIds.map(id => treatments.find(t => String(t.id) === String(id))?.name || `Tratamiento no disponible`).join(' · ')}</p>}
          {!form.treatments.some(line => Number(line.guestIndex || 0) === guest.index) && <p className="muted">Sin aplicaciones registradas.</p>}
          {form.treatments.map((line,i) => Number(line.guestIndex || 0) === guest.index && <details className="treatment-disclosure" key={line.editorKey}>
            <summary><span><strong>{preview.breakdown[i]?.treatment}</strong><small>{line.products.length} producto(s)</small></span><strong>{money(preview.breakdown[i]?.cost)}</strong></summary>
            <div className="treatment-body"><div className="treatment-editor-head"><span>Aplicación y consumo</span>{form.treatments.length > 1 && <button type="button" className="lux-remove-treatment" aria-label="Quitar tratamiento" onClick={() => { if (window.confirm(`¿Quitar ${preview.breakdown[i]?.treatment} de este servicio?`)) setForm(old => ({ ...old, treatments: old.treatments.filter((_, idx) => idx !== i) })); }}><Trash2 size={16}/> Quitar tratamiento</button>}</div>
            {guestList.length > 1 && <Field label="Asistente"><select value={line.guestIndex || 0} onChange={e => updateLine(i, old => ({...old, guestIndex: Number(e.target.value)}))}>{guestList.map(g => <option key={g.index} value={g.index}>{g.name}</option>)}</select></Field>}
          <Field label="Tratamiento"><select required value={line.treatmentId} onChange={(e) => updateLine(i, () => {
            const treatment = treatments.find((item) => item.id === Number(e.target.value));
            return {
              editorKey: line.editorKey, guestIndex: line.guestIndex || 0, treatmentId: e.target.value,
              products: treatment?.defaultProducts?.length
                ? treatment.defaultProducts.map((product) => ({ productId: product.productId, quantity: product.quantity }))
                : [{ productId: '', quantity: 1 }],
            };
          })}><option value="">Selecciona un tratamiento</option>{treatments.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
          
          {line.products.map((p, j) => <div className="product-line-editor" key={j}>
            <Field label="Producto utilizado"><select required value={p.productId} onChange={(e) => updateProduct(i, j, { productId: e.target.value })}><option value="">Seleccionar producto</option>{products.map((prod) => <option key={prod.id} value={prod.id}>{prod.name} · {money(prod.usePrice)} · stock: {prod.stock ?? 0}</option>)}</select></Field>
            <Field label="Cantidad"><input type="number" required min="1" max="500" value={p.quantity} onChange={(e) => updateProduct(i, j, { quantity: e.target.value })} /></Field>
            <button type="button" className="icon-button" aria-label="Quitar producto" disabled={line.products.length === 1} onClick={() => { if (window.confirm('¿Quitar este producto de la aplicación?')) updateLine(i, (current) => ({ ...current, products: current.products.filter((_, idx) => idx !== j) })); }}><Trash2 size={18} /></button>
          </div>)}
          <button type="button" className="text-link" onClick={() => updateLine(i, (current) => ({ ...current, products: [...current.products, { productId: '', quantity: 1 }] }))}><PlusCircle size={17} /> Agregar producto</button>
          <div className="cost-line">Subtotal del tratamiento <strong>{money(preview.breakdown[i]?.cost)}</strong></div>
        </div></details>)}
        </section>)}
        <div className="service-save-bar"><div className="cost-total"><span><ReceiptText size={20} /> Costo total de insumos</span><strong>{money(preview.total)}</strong></div>
        <div className="modal-actions"><button type="button" className="button button-outline" onClick={() => setEdit(null)}>Cancelar</button><PrimaryButton type="submit" busy={busy} disabled={!canSave}>Guardar servicio</PrimaryButton></div></div>
      </form>
    </Modal>}
  </div>;
}
