import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, ClipboardList, Clock, CheckCircle, RefreshCw, ArrowUpRight, Wallet } from 'lucide-react';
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
const colors = { attended:'#315943', pending:'#96764e', canceled:'#aa675d', noShow:'#7b6c83', other:'#879188' };
function ExactTable({ rows, columns }) {
  return <details className="audit-data"><summary>Consultar cifras exactas</summary><div className="audit-table-wrap"><table><thead><tr><th>Fecha</th>{columns.map(([key,label]) => <th key={key}>{label}</th>)}</tr></thead><tbody>{rows.map(row => <tr key={row.date}><td>{shortDate(row.date)}</td>{columns.map(([key]) => <td key={key}>{key === 'cost' ? money(row[key]) : num(row[key])}</td>)}</tr>)}</tbody></table></div></details>;
}
function StatusDonut({ totals }) {
  const total = series.reduce((sum,[key]) => sum + Number(totals[key] || 0), 0);
  let offset = 0;
  return <section className="audit-panel"><div className="audit-panel-heading"><div><h2>Distribución de estados</h2><p>Estado actual de las citas del periodo.</p></div></div>
    <div className="audit-donut-layout"><svg className="audit-donut" viewBox="0 0 200 200" role="img" aria-label={`Total: ${num(total)} reservaciones`}><circle cx="100" cy="100" r="77" stroke="#e9e4da" strokeWidth="26" fill="none"/>{series.map(([key,label]) => {const value = Number(totals[key] || 0); const size = total ? 100 * value / total : 0; const start = offset; offset += size; return size > 0 && <circle key={key} cx="100" cy="100" r="77" pathLength="100" stroke={colors[key]} strokeWidth="26" fill="none" strokeDasharray={`${size} ${100-size}`} strokeDashoffset={-start} transform="rotate(-90 100 100)"><title>{label}: {num(value)}</title></circle>;})}<text x="100" y="99" textAnchor="middle" className="donut-number">{num(total)}</text><text x="100" y="119" textAnchor="middle" className="donut-label">reservaciones</text></svg>
      <div className="audit-donut-legend">{series.filter(([key]) => key !== 'other' || totals.other).map(([key,label]) => <div key={key}><i style={{background:colors[key]}}/><span>{label}</span><strong>{num(totals[key])}</strong></div>)}</div></div>
  </section>;
}
function Trend({ rows, title, caption, valueKey, currency = false, bars = false, columns }) {
  const values = rows.map(row => Math.max(0, Number(row[valueKey] || 0)));
  const raw = Math.max(1, ...values), magnitude = 10 ** Math.floor(Math.log10(raw)), step = Math.max(currency ? .01 : 1, Math.ceil(raw / 4 / magnitude * 10) * magnitude / 10);
  const top = Math.ceil(raw / step) * step;
  const W = 640, H = 250, left = currency ? 108 : 48, right = 25, baseline = 202, plot = W-left-right;
  const x = i => left + plot*(i+.5)/Math.max(1,rows.length), y = v => baseline - v/top*166;
  const points = values.map((v,i) => `${x(i)},${y(v)}`).join(' ');
  const labelEvery = Math.max(1, Math.ceil(rows.length/6));
  const ticks = Array.from({length:Math.round(top/step)+1},(_,i)=>i*step);
  return <section className="audit-panel"><div className="audit-panel-heading"><div><h2>{title}</h2><p>{caption}</p></div></div>
    {rows.length ? <div className="audit-plot-scroll" tabIndex={0} aria-label="Gráfico desplazable"><svg className="audit-plot" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
      {ticks.map(v => <g key={v}><line x1={left} x2={W-right} y1={y(v)} y2={y(v)} className="chart-grid"/><text x={left-10} y={y(v)+5} textAnchor="end" className="chart-label">{currency ? money(v) : num(v)}</text></g>)}
      {bars ? values.map((v,i) => <rect key={rows[i].date} x={x(i)-Math.min(19,plot/rows.length*.28)} y={y(v)} width={Math.min(38,plot/rows.length*.56)} height={baseline-y(v)} rx="2" fill="#52735c"><title>{shortDate(rows[i].date)}: {num(v)}</title></rect>) : <><polygon points={`${x(0)},${baseline} ${points} ${x(values.length-1)},${baseline}`} fill="#e1e9de"/><polyline points={points} fill="none" stroke="#315943" strokeWidth="3" strokeLinejoin="round"/>{values.map((v,i) => <circle key={rows[i].date} cx={x(i)} cy={y(v)} r="3.8" fill="#315943"><title>{shortDate(rows[i].date)}: {currency ? money(v) : num(v)}</title></circle>)}</>}
      {rows.map((row,i) => (i%labelEvery===0 || (i===rows.length-1 && i%labelEvery>1)) && <text key={row.date} x={x(i)} y={baseline+24} textAnchor="middle" className="chart-label">{compactDate(row.date)}</text>)}
    </svg></div> : <p className="muted">Sin datos en el periodo.</p>}
    <ExactTable rows={rows} columns={columns}/>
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
      <div className="audit-charts"><StatusDonut totals={current}/><Trend rows={data.current.rows} title="Tendencia de reservaciones" caption="Citas por fecha, según el periodo seleccionado." valueKey="total" columns={[["total","Total"],...series]}/></div>
      <Trend rows={data.current.rows} title="Costo de insumos" caption="Por fecha de atención registrada. No representa ventas ni ingresos." valueKey="cost" currency columns={[["services","Servicios"],["cost","Costo de insumos"]]}/>
      <Link className="text-link" to="/personal/servicios">Abrir historial completo <ArrowUpRight size={18}/></Link>
      {current.automatic > 0 && <p className="muted">{num(current.automatic)} ausencias automáticas del periodo requieren confirmación.</p>}
      <section className="audit-upcoming"><div><span className="eyebrow">PLANIFICA LO QUE VIENE</span><h2>{num(data.upcomingCount)} citas futuras</h2><p>{num(data.todayRemaining)} todavía por comenzar hoy · {num(data.upcoming.totals.pending)} entre mañana y los próximos siete días.</p></div><Link className="button button-light" to="/personal/reservaciones">Abrir agenda <ArrowUpRight size={18}/></Link></section>
      <Trend rows={data.upcoming.rows} title="Agenda de los próximos 7 días" caption="Desde mañana, solo reservaciones pendientes; no es una predicción." valueKey="pending" bars columns={[["pending","Reservadas"]]}/>
      <p className="audit-footnote">Este informe refleja los registros y estados actuales. No reconstruye eliminaciones ni conserva versiones históricas de cada modificación.</p>
    </>}
  </div>;
}
