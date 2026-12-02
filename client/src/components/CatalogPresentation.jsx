import { ArrowRight, Clock3, DoorOpen, Eye, Leaf, MapPin, Package, Pencil, Plus, Trash2, Users, Mail, Phone, Building2 } from 'lucide-react';
import { ProfileAvatar } from './ProfileAvatar.jsx';
import RoomArtwork from './RoomArtwork.jsx';
import { StatusBadge } from './UI.jsx';
import { money, pretty, dateLabel } from '../lib.js';

const people = resource => ['employees','clients'].includes(resource);
const fullName = record => [record.name,record.lastName,record.secondLastName].filter(Boolean).join(' ');
const branchName = (record,branches) => branches.get(record.branchId) || branches.get(Number(record.branchId)) || 'Sucursal no disponible';
const duration = record => {
  const mins = value => { const [h,m] = String(value || '').split(':').map(Number); return h*60+m; };
  const total = mins(record.end)-mins(record.start);
  return Number.isFinite(total) && total > 0 ? `${total} min` : '—';
};
const show = value => value === null || value === undefined || value === '' ? 'Sin registrar' : String(value);
function Fact({icon: Icon, children}) { return <div className="lux-fact"><Icon size={19} strokeWidth={1.55}/><span>{children}</span></div>; }
function Stock({record}) {
  const low = Number(record.stock ?? 0) <= Number(record.minStock ?? 0);
  return <div className="lux-stock"><div><strong>{record.stock ?? 0}</strong><span> unidades disponibles</span></div><span className={low ? 'lux-stock-low' : 'lux-stock-ok'}>{low ? 'Requiere reposición' : 'Existencias suficientes'}</span><div className="lux-stock-meta">Mínimo: {record.minStock ?? 0} · {record.trackStock === false ? 'Reutilizable' : 'Consumible'}</div></div>;
}
export function CatalogCard({resource,record,branches,onView,onEdit,onRemove,onRestock,busy}) {
  const person = people(resource);
  const title = person ? fullName(record) : record.name;
  const Icon = resource === 'branches' ? Building2 : resource === 'treatments' ? Leaf : Package;
  return <article className={`lux-record lux-record-${resource}`}>
    {resource === 'rooms' && <div className="lux-room-photo"><RoomArtwork room={record} online={navigator.onLine}/></div>}
    {resource === 'schedules' ? <div className="lux-schedule"><Clock3 size={23} strokeWidth={1.5}/><div className="lux-schedule-time"><span>{record.start}</span><ArrowRight size={20}/><span>{record.end}</span></div><span className="lux-duration">{duration(record)} de atención</span></div> : <>
      <header className="lux-record-header">{person ? <ProfileAvatar className="lux-avatar" photoUrl={record.photoUrl} name={title}/> : !['rooms','products'].includes(resource) && <span className="lux-record-icon"><Icon size={25} strokeWidth={1.4}/></span>}
        <div className="lux-record-title">{resource === 'products' && <span className="lux-overline">{show(record.brand)}</span>}<h3>{title}</h3>{resource === 'employees' && <p>{show(record.position)}</p>}{resource === 'clients' && <p>Cliente MySpa2</p>}</div>{record.status && <StatusBadge value={record.status}/>}</header>
      <div className="lux-record-content">
        {resource === 'employees' && <><Fact icon={MapPin}>{branchName(record,branches)}</Fact>{record.email && <Fact icon={Mail}>{record.email}</Fact>}</>}
        {resource === 'clients' && <><Fact icon={Mail}>{show(record.email)}</Fact>{record.phone && <Fact icon={Phone}>{record.phone}</Fact>}</>}
        {resource === 'branches' && <><Fact icon={MapPin}>{[record.municipality,record.stateName].filter(Boolean).join(', ') || 'Ubicación sin registrar'}</Fact><p className="lux-clamp">{show(record.address)}</p></>}
        {resource === 'rooms' && <><Fact icon={MapPin}>{branchName(record,branches)}</Fact><Fact icon={Users}>Hasta {record.capacity || 1} persona(s)</Fact><p className="lux-clamp">{show(record.description)}</p></>}
        {resource === 'treatments' && <><p className="lux-clamp">{show(record.description)}</p><Fact icon={Package}>{record.defaultProducts?.length || 0} productos sugeridos</Fact></>}
        {resource === 'products' && <><div className="lux-price"><strong>{money(record.usePrice)}</strong><span> por uso</span></div><Stock record={record}/></>}
      </div>
    </>}
    <footer className="lux-record-actions"><button type="button" className="lux-view-action" onClick={onView}><Eye size={18}/> Ver detalles</button><div className="lux-icon-actions">{resource === 'products' && record.status === 'ACTIVO' && <button type="button" title="Agregar existencias" aria-label="Agregar existencias" onClick={onRestock}><Plus size={19}/><span className="lux-restock-label">Stock</span></button>}<button type="button" title="Editar" aria-label="Editar" onClick={onEdit}><Pencil size={18}/></button><button type="button" title={resource === 'schedules' ? 'Eliminar' : 'Desactivar'} aria-label={resource === 'schedules' ? 'Eliminar horario' : 'Desactivar registro'} disabled={busy || record.status === 'INACTIVO'} onClick={onRemove}><Trash2 size={18}/></button></div></footer>
  </article>;
}
function DetailSection({title,rows}) { return <section className="lux-detail-section"><h3>{title}</h3><dl>{rows.map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></section>; }
export function CatalogDetails({resource,record:r,branches,products}) {
  const person = people(resource);
  const title = person ? fullName(r) : resource === 'schedules' ? `${r.start} – ${r.end}` : r.name;
  const text = (label,key) => [label,show(r[key])];
  const icon = resource === 'schedules' ? Clock3 : resource === 'rooms' ? DoorOpen : resource === 'branches' ? Building2 : resource === 'treatments' ? Leaf : Package;
  const Icon = icon;
  const technical = [['Folio interno',r.id],['Identificador de cuenta',r.userId],['Identificador de sucursal',r.branchId],['Fecha de alta',r.createdAt],['Última actualización',r.updatedAt]].filter(([,v])=>v!=null).map(([l,v])=>[l,l.startsWith('Fecha')||l.startsWith('Última') ? (Number.isFinite(Date.parse(v))?dateLabel(v):show(v)) : show(v)]);
  return <div className="lux-detail">
    {resource === 'rooms' && <div className="lux-detail-photo"><RoomArtwork room={r} online={navigator.onLine} large/></div>}
    <header className="lux-detail-hero">{person ? <ProfileAvatar className="lux-detail-avatar" photoUrl={r.photoUrl} name={title} iconSize={43}/> : <span className="lux-record-icon"><Icon size={28} strokeWidth={1.4}/></span>}<div><h3>{title}</h3><p>{resource === 'employees' ? show(r.position) : resource === 'clients' ? 'Cliente MySpa2' : resource === 'rooms' ? branchName(r,branches) : resource === 'products' ? show(r.brand) : resource === 'schedules' ? `${duration(r)} de atención` : resource === 'branches' ? [r.municipality,r.stateName].filter(Boolean).join(', ') : 'Ritual de bienestar'}</p></div>{r.status && <StatusBadge value={r.status}/>}</header>
    {person && <><DetailSection title="Datos personales y contacto" rows={[['Género', r.gender ? pretty(r.gender) : 'Sin registrar'],text('RFC','rfc'),text('Correo electrónico','email'),text('Teléfono','phone'),text('Domicilio','address')]}/><DetailSection title={resource === 'employees' ? 'Información laboral y cuenta' : 'Información de la cuenta'} rows={[...(resource === 'employees' ? [['Sucursal',branchName(r,branches)],['Permisos de acceso',pretty(r.accessRole)],text('Número de empleado','employeeNumber')] : [text('Número de cliente','clientNumber')]),text('Nombre de usuario','username')]}/></>}
    {resource === 'products' && <><div className="lux-inventory-detail"><div className="lux-price"><strong>{money(r.usePrice)}</strong><span> por uso</span></div><Stock record={r}/></div></>}
    {resource === 'branches' && <DetailSection title="Ubicación" rows={[text('Domicilio','address'),text('Municipio','municipality'),text('Estado','stateName'),text('Código postal','postalCode'),text('Latitud','latitude'),text('Longitud','longitude')]}/>}
    {resource === 'rooms' && <><DetailSection title="Características" rows={[["Capacidad",`${r.capacity || 1} persona(s)`]]}/><section className="lux-detail-section"><h3>Descripción</h3><p>{show(r.description)}</p></section></>}
    {resource === 'treatments' && <><section className="lux-detail-section"><h3>Descripción</h3><p>{show(r.description)}</p></section><section className="lux-detail-section"><h3>Productos sugeridos</h3>{r.defaultProducts?.length ? <ul className="lux-recipe-list">{r.defaultProducts.map((entry,i)=><li key={i}><span>{products.find(p=>String(p.id)===String(entry.productId))?.name || `Producto ${entry.productId}`}</span><strong>× {entry.quantity}</strong></li>)}</ul> : <p>Sin productos sugeridos.</p>}</section></>}
    {technical.length > 0 && <details className="lux-technical"><summary>Información de registro</summary><DetailSection title="Referencias administrativas" rows={technical}/></details>}
  </div>;
}
