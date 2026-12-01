import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, ClipboardList, Clock, BarChart3, CheckCircle, RefreshCw, ArrowUpRight, Wallet } from 'lucide-react';
import { api, money, shortDate } from '../lib.js';
import { Alert, Field, PageHeader, Spinner } from '../components/UI.jsx';

const periods = [ ['today', 'Hoy'], ['yesterday', 'Ayer'], ['lastWeek', 'Semana pasada'], ['last7', 'Últimos 7 días'], ['last30', 'Últimos 30 días'], ['next7', 'Próximos 7 días'] ];
const series = [ ['attended', 'Atendidas'], ['pending', 'Pendientes'], ['canceled', 'Canceladas'], ['noShow', 'No asistió'], ['other', 'Otros'] ];
const num = value => Number(value || 0).toLocaleString('es-MX');
const compactDate = value => new Intl.DateTimeFormat('es-MX', { day:'numeric', month:'short', timeZone:'UTC' }).format(new Date(`${value}T12:00:00Z`));
const rangeLabel = (from, to) => from === to ? shortDate(from) : `${shortDate(from)} – ${shortDate(to)}`;
function Delta({ now, before, currency = false }) {
  const diff = now - before;
  const value = currency ? money(Math.abs(diff)) : num(Math.abs(diff));
  return <small className="audit-delta">{diff === 0 ? 'Sin cambio' : `${diff > 0 ? '+' : '−'}${value}`} vs. periodo anterior</small>;
}
function Metric({ icon: Icon, label, value, now, before, currency, tone }) {
  return <article className={`audit-metric audit-tone-${tone}`}><div className="audit-metric-top"><span>{label}</span><Icon size={24} /></div><strong>{value}</strong><Delta now={now} before={before} currency={currency} /></article>;
}
function BookingChart({ rows, title, caption, future = false }) {
  const activeSeries = future ? [['pending', 'Reservadas']] : series.filter(([key]) => key !== 'other' || rows.some(row => row.other));
  const max = Math.max(1, ...rows.map(row => future ? row.pending : row.total));
  return <section className="audit-panel"><div className="audit-panel-heading"><div><h2>{title}</h2><p>{caption}</p></div><BarChart3 size={25} /></div>
    <div className="audit-legend">{activeSeries.map(([key, label]) => <span key={key}><i className={`audit-swatch audit-bar-${key}`} />{label}</span>)}</div>
    <div className="audit-chart" role="list" aria-label={title}>{rows.map(row => <div role="listitem" className="audit-chart-row" key={row.date}>
      <span>{compactDate(row.date)}</span><div className="audit-bar-track" aria-label={activeSeries.map(([k,l]) => `${l}: ${row[k]}`).join(', ')}>
        {activeSeries.map(([key, label]) => row[key] > 0 && <span key={key} title={`${label}: ${num(row[key])}`} className={`audit-bar-${key}`} style={{ width: `${row[key] / max * 100}%` }} />)}
      </div><strong>{num(future ? row.pending : row.total)}</strong>
    </div>)}</div>
    <details className="audit-data"><summary>Ver cifras exactas por día</summary><div className="audit-table-wrap"><table><thead><tr><th>Fecha</th>{activeSeries.map(([key,label]) => <th key={key}>{label}</th>)}<th>Total</th></tr></thead><tbody>{rows.map(row => <tr key={row.date}><td>{compactDate(row.date)}</td>{activeSeries.map(([key]) => <td key={key}>{num(row[key])}</td>)}<td>{num(future ? row.pending : row.total)}</td></tr>)}</tbody></table></div></details>
  </section>;
}
function CostChart({ rows }) {
  const max = Math.max(1, ...rows.map(row => row.cost));
  return <section className="audit-panel"><div className="audit-panel-heading"><div><h2>Servicios y costo de insumos</h2><p>Por fecha de atención registrada; no son ventas ni ingresos.</p></div><Wallet size={25}/></div>
    <div className="audit-chart audit-cost-chart" role="list" aria-label="Costos diarios">{rows.map(row => <div className="audit-cost-row" key={row.date} role="listitem"><div><strong>{compactDate(row.date)}</strong><span>{num(row.services)} servicio(s)</span><b>{money(row.cost)}</b></div><div className="audit-bar-track"><span className="audit-bar-cost" style={{width:`${Math.max(0,row.cost)/max*100}%`}} /></div></div>)}</div>
    <Link className="button button-outline" to="/personal/servicios">Abrir historial completo <ArrowUpRight size={18}/></Link>
  </section>;
}
export default function AuditPage() {
  const [period, setPeriod] = useState('today');
  const [branch, setBranch] = useState('all');
  const [branches, setBranches] = useState([]);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true); setError(''); setData(null);
    api(`/audit?${new URLSearchParams({period, branch})}`).then(result => {
      if (active) { setData(result); setBranches(result.branches); }
    }).catch(e => { if (active) setError(e.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [period, branch, refresh]);
  useEffect(() => {
    const reload = () => setRefresh(n => n + 1);
    window.addEventListener('myspa:reservations-updated', reload);
    window.addEventListener('online', reload);
    return () => { window.removeEventListener('myspa:reservations-updated', reload); window.removeEventListener('online', reload); };
  }, []);
  const current = data?.current.totals, prev = data?.previous.totals;
  return <div className="staff-view audit-page">
    <PageHeader eyebrow="ADMINISTRACIÓN · INTELIGENCIA OPERATIVA" title="Auditoría y estadísticas" subtitle="Consulta lo que pasó, compara periodos y anticipa las próximas citas. Datos de todas las sucursales o de una en particular." actions={<button className="button button-primary" type="button" disabled={loading} onClick={() => setRefresh(n => n + 1)}><RefreshCw size={19}/> Actualizar datos</button>}/>
    <section className="audit-filter" aria-label="Filtros del informe"><div><span className="eyebrow">PERIODO DE CONSULTA</span><div className="audit-periods">{periods.map(([value,label]) => <button type="button" key={value} aria-pressed={period === value} className={period === value ? 'selected' : ''} onClick={() => setPeriod(value)}>{label}</button>)}</div></div><Field label="Sucursal"><select value={branch} onChange={e => setBranch(e.target.value)}><option value="all">Todas las sucursales</option>{branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field></section>
    {error && <Alert>{error}</Alert>}{loading && <Spinner text="Consultando estadísticas de MongoDB…"/>}
    {!loading && data && <>
      <div className="audit-range"><div><h2>{rangeLabel(data.range.from, data.range.to)}</h2><p>Comparación: {rangeLabel(data.range.previousFrom, data.range.previousTo)}</p></div><span>Hora de León · {new Intl.DateTimeFormat('es-MX',{dateStyle:'short',timeStyle:'short',timeZone:'America/Mexico_City'}).format(new Date(data.generatedAt))}</span></div>
      <div className="audit-metrics"><Metric icon={CalendarDays} tone="sage" label="Reservaciones" value={num(current.total)} now={current.total} before={prev.total}/><Metric icon={CheckCircle} tone="green" label="Citas atendidas" value={num(current.attended)} now={current.attended} before={prev.attended}/><Metric icon={ClipboardList} tone="sand" label="Servicios registrados" value={num(current.services)} now={current.services} before={prev.services}/><Metric icon={Wallet} tone="rose" label="Costo de insumos" value={money(current.cost)} now={current.cost} before={prev.cost} currency/></div>
      <section className="audit-attention"><div className="audit-attention-icon"><Clock size={30}/></div><div><span className="eyebrow">ASISTENCIA · SIN LÍMITE DE ANTIGÜEDAD</span><h2>{num(data.overdueCount)} citas vencidas por revisar</h2><p>{data.oldAutoCount > 0 ? `${num(data.oldAutoCount)} fueron marcadas automáticamente por una versión anterior. ` : ''}Confirma su asistencia desde los avisos o registra el servicio si sí se realizó. Este conteo es independiente del periodo seleccionado. Los avisos abarcan todas las sucursales a las que tienes acceso.</p></div><div className="audit-review-actions">{data.overdueCount > 0 && <button type="button" className="button button-primary" onClick={() => window.dispatchEvent(new Event('myspa:review-attendance'))}>Revisar avisos ahora</button>}<Link className="button button-outline" to="/personal/reservaciones">Abrir reservaciones <ArrowUpRight size={18}/></Link></div></section>
      <div className="audit-charts"><BookingChart rows={data.current.rows} title="Estado de las reservaciones" caption="Cada barra representa las citas de ese día y su estado actual."/><CostChart rows={data.current.rows}/></div>
      <div className="audit-summary"><span><strong>{num(current.pending)}</strong> pendientes</span><span><strong>{num(current.canceled)}</strong> canceladas</span><span><strong>{num(current.noShow)}</strong> no asistió{current.automatic > 0 && <small> ({num(current.automatic)} por confirmar)</small>}</span></div>
      <section className="audit-upcoming"><div><span className="eyebrow">PLANIFICA LO QUE VIENE</span><h2>{num(data.upcomingCount)} citas futuras</h2><p>{num(data.todayRemaining)} todavía por comenzar hoy · {num(data.upcoming.totals.pending)} entre mañana y los próximos siete días.</p></div><Link className="button button-light" to="/personal/reservaciones">Abrir agenda <ArrowUpRight size={18}/></Link></section>
      <BookingChart rows={data.upcoming.rows} title="Agenda de los próximos 7 días" caption="Desde mañana, solo reservaciones pendientes; no es una predicción." future/>
      <p className="audit-footnote">Este informe refleja los registros y estados actuales. No reconstruye eliminaciones ni conserva versiones históricas de cada modificación.</p>
    </>}
  </div>;
}
