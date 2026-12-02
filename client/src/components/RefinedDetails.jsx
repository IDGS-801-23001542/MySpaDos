import { Building2, CalendarDays, ChevronDown, Fingerprint, Leaf, Mail, MapPin, Package, Phone, ShieldCheck, UserRound, Users } from 'lucide-react';
import { ProfileAvatar } from './ProfileAvatar.jsx';
import { StatusBadge } from './UI.jsx';
import { dateLabel, money, pretty } from '../lib.js';

const show = value => value === null || value === undefined || value === '' ? 'Sin registrar' : String(value);
const safeDate = value => value && Number.isFinite(Date.parse(value)) ? dateLabel(value) : 'Sin registrar';
const count = (n, singular, plural) => `${n} ${n === 1 ? singular : plural}`;

function Section({ icon: Icon, title, children }) {
  return <section className="maison-detail-section"><h3><Icon size={21} strokeWidth={1.5}/>{title}</h3>{children}</section>;
}
function Facts({ rows }) {
  return <dl className="maison-detail-facts">{rows.map(([label,value,wide]) => <div key={label} className={wide ? 'maison-fact-wide' : undefined}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}
function References({ rows }) {
  const entries = rows.filter(([,value]) => value != null && value !== '');
  if (!entries.length) return null;
  return <details className="maison-reference"><summary><Fingerprint size={19} strokeWidth={1.5}/><span>Referencias administrativas</span><ChevronDown size={19} className="maison-chevron"/></summary><Facts rows={entries.map(([label,value]) => [label,show(value)])}/></details>;
}
function RecordMeta({ record:r, extra=[] }) {
  return <References rows={[...extra,['Folio interno',r.id],['Identificador de cuenta',r.userId],['Identificador de sucursal',r.branchId],['Fecha de alta',r.createdAt ? safeDate(r.createdAt) : null],['Última actualización',r.updatedAt ? safeDate(r.updatedAt) : null]]}/>;
}

export function PersonDetails({ resource, record:r, branches }) {
  const staff = resource === 'employees';
  const name = [r.name,r.lastName,r.secondLastName].filter(Boolean).join(' ') || 'Sin nombre';
  const branch = branches.get(r.branchId) || branches.get(Number(r.branchId)) || 'Sucursal no disponible';
  return <div className="maison-detail maison-person-detail">
    <header className="maison-person-hero">
      <ProfileAvatar className="maison-person-avatar" photoUrl={r.photoUrl} name={name} iconSize={48}/>
      <div className="maison-hero-copy"><span className="maison-kicker">{staff ? 'Equipo MySpa2' : 'Perfil del cliente'}</span><h3>{name}</h3><p>{staff ? show(r.position) : 'Cliente MySpa2'}</p>{staff && <span className="maison-hero-location"><MapPin size={17}/>{branch}</span>}</div>
      {r.status && <StatusBadge value={r.status}/>}
    </header>
    <Section icon={Mail} title="Contacto">
      <div className="maison-contact-grid"><div><Mail size={20} strokeWidth={1.5}/><div><span>Correo electrónico</span><strong>{show(r.email)}</strong></div></div><div><Phone size={20} strokeWidth={1.5}/><div><span>Teléfono</span><strong>{show(r.phone)}</strong></div></div></div>
      <Facts rows={[["Domicilio",show(r.address),true]]}/>
    </Section>
    <div className="maison-detail-columns">
      <Section icon={UserRound} title="Datos personales"><Facts rows={[["Género",r.gender ? pretty(r.gender) : 'Sin registrar'],['RFC',show(r.rfc)]]}/></Section>
      <Section icon={ShieldCheck} title={staff ? 'Acceso y función' : 'Cuenta de acceso'}><Facts rows={[["Nombre de usuario",show(r.username)],...(staff ? [['Permisos de acceso',r.accessRole ? pretty(r.accessRole) : 'Sin registrar']] : []),[staff ? 'Número de empleado' : 'Número de cliente',show(staff ? r.employeeNumber : r.clientNumber),true]]}/></Section>
    </div>
    <RecordMeta record={r}/>
  </div>;
}

export function BranchDetails({ record:r }) {
  const city = [r.municipality,r.stateName].filter(Boolean).join(', ');
  const hasCoordinates = r.latitude != null && r.latitude !== '' && r.longitude != null && r.longitude !== '' && Number.isFinite(Number(r.latitude)) && Number.isFinite(Number(r.longitude)) && Math.abs(Number(r.latitude)) <= 90 && Math.abs(Number(r.longitude)) <= 180;
  return <div className="maison-detail maison-branch-detail">
    <header className="maison-branch-hero"><span className="maison-branch-icon"><Building2 size={37} strokeWidth={1.2}/></span><div className="maison-hero-copy"><span className="maison-kicker">Sucursales MySpa2</span><h3>{show(r.name)}</h3><p><MapPin size={17}/>{city || 'Ubicación sin registrar'}</p></div>{r.status && <StatusBadge value={r.status}/>}</header>
    <Section icon={MapPin} title="Dirección de la sucursal"><div className="maison-address">{show(r.address)}</div><Facts rows={[["Municipio / ciudad",show(r.municipality)],['Estado',show(r.stateName)],['Código postal',show(r.postalCode)]]}/></Section>
    <Section icon={MapPin} title="Localización"><div className="maison-map-header"><span>Ubicación geográfica registrada</span>{hasCoordinates && <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${r.latitude},${r.longitude}`)}`} target="_blank" rel="noopener noreferrer">Abrir mapa ↗</a>}</div>{hasCoordinates ? <div className="map-frame maison-map"><iframe title="Localización en Google Maps" loading="lazy" src={`https://maps.google.com/maps?q=${encodeURIComponent(`${r.latitude},${r.longitude}`)}&z=14&output=embed`}/></div> : <p className="maison-muted">No hay coordenadas válidas para mostrar el mapa.</p>}<Facts rows={[["Latitud",show(r.latitude)],['Longitud',show(r.longitude)]]}/></Section>
    <RecordMeta record={r}/>
  </div>;
}

function groupTreatments(treatments) {
  const groups = new Map();
  treatments.forEach((line,index) => {
    const hasIndex = Number.isInteger(line.guestIndex) && line.guestIndex >= 0;
    const key = hasIndex ? `index-${line.guestIndex}` : `name-${line.guestName || ''}`;
    if (!groups.has(key)) groups.set(key,{ key, name:line.guestName || (hasIndex ? `Asistente ${line.guestIndex + 1}` : 'Asistente sin identificar'), lines:[] });
    groups.get(key).lines.push({line,index});
  });
  return [...groups.values()];
}
export function ServiceDetails({ service:s }) {
  const lines = s.treatments || [];
  const groups = groupTreatments(lines);
  return <div className="maison-detail maison-service-detail">
    <header className="maison-service-hero"><div className="maison-hero-copy"><span className="maison-kicker">Experiencia realizada</span><h3>{show(s.clientName)}</h3><p>{[s.roomName,s.branchName].filter(Boolean).join(' · ') || 'Ubicación sin registrar'}</p></div><div className="maison-service-total"><span>Costo total de insumos</span><strong>{money(s.totalCost)}</strong></div></header>
    <div className="maison-service-meta"><div><CalendarDays size={22} strokeWidth={1.5}/><div><span>Fecha de atención</span><strong>{safeDate(s.dateTime)}</strong></div></div><div><UserRound size={22} strokeWidth={1.5}/><div><span>Especialista responsable</span><strong>{show(s.employeeName)}</strong></div></div></div>
    <section className="maison-treatment-section"><header><div><h3>Tratamientos realizados</h3><p>{count(lines.length,'tratamiento','tratamientos')} · {count(groups.length,'asistente con tratamiento','asistentes con tratamientos')}</p></div><Leaf size={27} strokeWidth={1.3}/></header>
      {!groups.length && <p className="maison-muted">No hay tratamientos registrados.</p>}
      {groups.map(group => <section className="maison-guest-group" key={group.key}><h4><Users size={19} strokeWidth={1.5}/>{group.name}<span>{count(group.lines.length,'tratamiento','tratamientos')}</span></h4><div className="maison-treatment-list">{group.lines.map(({line,index}) => {
        const products = line.products || [];
        return <details className="maison-treatment" key={index}><summary><span className="maison-treatment-icon"><Leaf size={22} strokeWidth={1.45}/></span><span className="maison-treatment-name"><strong>{show(line.name)}</strong><small>{count(products.length,'producto','productos')} · Ver insumos</small></span><span className="maison-treatment-price">{money(line.totalCost)}</span><ChevronDown size={21} className="maison-chevron"/></summary><div className="maison-treatment-content">{line.description && <p className="maison-treatment-description">{line.description}</p>}<h5><Package size={17} strokeWidth={1.5}/>Productos utilizados</h5>{products.length ? <ul className="maison-product-list">{products.map((product,j) => <li key={j}><div><strong>{show(product.name)}</strong>{product.brand && <span>{product.brand}</span>}<small>{show(product.quantity)} × {money(product.unitCost)}</small></div><strong>{money(product.totalCost)}</strong></li>)}</ul> : <p className="maison-muted">Sin productos registrados para este tratamiento.</p>}</div></details>;
      })}</div></section>)}
    </section>
    <References rows={[["Folio de servicio",s.id],['Folio de reservación',s.reservationId]]}/>
  </div>;
}
