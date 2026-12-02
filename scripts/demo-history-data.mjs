import { plusDays, spaDayISO } from '../server/src/lib/dashboardAnalytics.js';
import { spaInstant } from '../server/src/lib/time.js';
import { productCost, sumCosts } from '../server/src/lib/costs.js';
import { totalProductUsage } from '../server/src/lib/inventory.js';

export const openingDay = '2026-11-01';
export const prefix = 'maison-history-v1:';
export const extraClients = [
  ['Valeria','Mora','Sánchez','FEMENINO'], ['Renata','Silva','Cruz','FEMENINO'],
  ['Andrés','Navarro','Rojas','MASCULINO'], ['Mariana','López','Flores','FEMENINO'],
  ['Santiago','Vega','Luna','MASCULINO'], ['Daniela','Ríos','Castro','FEMENINO'],
  ['Gabriel','Ortega','León','MASCULINO'], ['Sofía','Méndez','Reyes','FEMENINO'],
  ['Elena','Aguilar','Moreno','FEMENINO'], ['Nicolás','Salas','Pérez','MASCULINO'],
  ['Clara','Romero','Ibarra','FEMENINO'], ['Diego','Cortés','Mejía','MASCULINO'],
  ['Natalia','Ávila','Neri','FEMENINO'], ['Hugo','Sierra','Vargas','MASCULINO'],
  ['Julia','Ponce','Duarte','FEMENINO'], ['Leonardo','Rivas','Soto','MASCULINO'],
  ['Andrea','Montes','Lara','FEMENINO'], ['Pablo','Molina','Núñez','MASCULINO'],
  ['Ximena','Peña','Solís','FEMENINO'], ['Iván','Trejo','García','MASCULINO'],
].map(([name,lastName,secondLastName,gender],i)=>({name,lastName,secondLastName,gender,username:`demo.cliente${String(i+1).padStart(2,'0')}`,email:`cliente${String(i+1).padStart(2,'0')}@myspa.example`,rfc:'',address:'León, Guanajuato (demo)',phone:''}));
export const extraEmployees = [
  ['Inés','Morales','Díaz','FEMENINO','MIDI','MySpa Centro','Terapeuta'],
  ['Álvaro','Reyes','Luna','MASCULINO','RELA','MySpa Centro','Especialista facial'],
  ['Nadia','Cruz','Vega','FEMENINO','CUVN','MySpa Jardines','Terapeuta'],
  ['Bruno','Pérez','Mora','MASCULINO','PEMB','MySpa Jardines','Especialista corporal'],
  ['Mónica','Flores','Ríos','FEMENINO','FORM','MySpa Valle','Terapeuta'],
  ['Luciano','Vargas','Soto','MASCULINO','VASL','MySpa Valle','Especialista corporal'],
].map(([name,lastName,secondLastName,gender,rfc,branchName,position],i)=>({name,lastName,secondLastName,gender,branchName,position,rfc:rfc+'900101000',username:`demo.personal${i+1}`,email:`personal${i+1}@myspa.example`,phone:'',address:'León, Guanajuato (demo)'}));

const fullname = p=>[p.name,p.lastName,p.secondLastName].filter(Boolean).join(' ');
const byName = rows=>new Map(rows.map(x=>[x.name,x]));
function rng(seed=20261202) { let s=seed>>>0; return ()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296); }
export function planHistory({rooms,schedules,products,treatments,clients,employees,now=new Date(),id}) {
  const today=spaDayISO(now);
  if(today<openingDay || today>'2027-01-31') throw Error('La edición demo está prevista para noviembre/diciembre 2026 y enero 2027. Revisa la fecha del equipo.');
  const end=today<'2026-12-31'?'2026-12-31':plusDays(today,21);
  const random=rng(); const pick=a=>a[Math.floor(random()*a.length)];
  const roomMap=byName(rooms), treatmentMap=byName(treatments), productMap=new Map(products.map(p=>[p.id,p]));
  const main=clients.find(p=>p.username==='jeypeeh');
  if(!main || !roomMap.has('Sala Arena') || !roomMap.has('Sala Olivo') || !treatments.length || !schedules.length) throw Error('Catálogos base incompletos.');
  const other=clients.filter(p=>p.id!==main.id);
  const reservations=[], services=[], usedSlots=new Set(), usedPeople=new Set(), usedStaff=new Set();
  const preferred=['Masaje de serenidad','Ritual de aromaterapia','Facial de rocío','Envoltura de karité','Ritual de jazmín'];
  const allNames=treatments.map(x=>x.name);
  const mkGuest=(name,phone,names)=>({name,phone:phone||'',treatmentIds:[...new Set(names)].map(n=>{const t=treatmentMap.get(n); if(!t)throw Error(`Tratamiento faltante: ${n}`);return t.id;})});
  const byTreatmentId=new Map(treatments.map(t=>[t.id,t]));
  const dateKey=(person,date,slot)=>`${person}:${date}:${slot.start}`;
  function add({client,room,slot,date,couple=false,partner,requested,statusHint,extra=false}) {
    const slotKey=`${room.id}:${date}:${slot.id}`;
    if(usedSlots.has(slotKey)||usedPeople.has(dateKey(client.id,date,slot)))return false;
    const startAt=spaInstant(date,slot.start),endAt=spaInstant(date,slot.end);
    const past=endAt<=now;
    let status=past?(statusHint||'ATENDIDA'):'PENDIENTE';
    if(statusHint==='CANCELADA') status='CANCELADA';
    const eligible=employees.filter(e=>e.branchId===room.branchId && e.status==='ACTIVO' && e.position!=='Recepcionista' && e.username!=='admin' && !usedStaff.has(dateKey(e.id,date,slot)));
    if(status==='ATENDIDA'&&!eligible.length)return false;
    const guest1=mkGuest(fullname(client),client.phone,requested||[pick(allNames),...(random()<0.30?[pick(allNames)]:[])]);
    const guests=[guest1];
    if(couple){if(room.capacity<2)return false;guests.push(mkGuest(partner||'Acompañante de '+client.name,'',[pick(preferred),...(extra?[pick(allNames)]:[])]));}
    const createdAt=new Date(Math.min(now.getTime(),Math.max(spaInstant(openingDay,'00:00').getTime(),startAt.getTime()-(1+Math.floor(random()*6))*86400000)));
    const terminal=['ATENDIDA','NO_ASISTIO'].includes(status);
    const markedAt=terminal?endAt:createdAt;
    const worker=status==='ATENDIDA'?pick(eligible):null;
    const booking={id:id(),demoKey:prefix+date+':'+room.name+':'+slot.start,clientId:client.id,roomId:room.id,branchId:room.branchId,scheduleId:slot.id,date,start:slot.start,end:slot.end,startAt,endAt,slotKey,status,partySize:guests.length,guests,blocksSlot:status!=='CANCELADA'&&(status!=='PENDIENTE'||endAt>now),createdAt,updatedAt:markedAt};
    if(terminal){const actor=worker||employees.find(e=>e.branchId===room.branchId);booking.attendanceDecision='MANUAL';booking.attendanceMarkedAt=markedAt;booking.attendanceByUserId=actor.userId;}
    if(status==='ATENDIDA'){
      const lines=[];
      for(const [guestIndex,guest] of guests.entries()){
        let actual=[...guest.treatmentIds];
        // Some guests request an additional treatment during their visit.
        if(extra){const addon=pick(treatments).id;if(!actual.includes(addon))actual.push(addon);}
        for(const treatmentId of actual){const t=byTreatmentId.get(treatmentId);if(!t?.defaultProducts?.length)throw Error(`Receta vacía: ${t?.name}`);
          const items=t.defaultProducts.map(({productId,quantity})=>{const p=productMap.get(productId);if(!p)throw Error('Producto inexistente en receta');const q=quantity;return {productId,name:p.name,brand:p.brand,quantity:q,unitCost:p.usePrice,totalCost:productCost(p.usePrice,q)};});
          lines.push({guestIndex,guestName:guest.name,treatmentId,name:t.name,description:t.description,products:items,totalCost:sumCosts(items.map(x=>x.totalCost))});
        }
      }
      services.push({id:id(),demoKey:booking.demoKey,reservationId:booking.id,branchId:room.branchId,roomId:room.id,roomName:room.name,clientId:client.id,clientName:`${client.name} ${client.lastName}`,employeeId:worker.id,employeeName:`${worker.name} ${worker.lastName}`,guests,partySize:guests.length,dateTime:startAt,treatments:lines,totalCost:sumCosts(lines.map(x=>x.totalCost)),inventoryApplied:true,createdAt:markedAt,updatedAt:markedAt});
      usedStaff.add(dateKey(worker.id,date,slot));
    }
    reservations.push(booking);usedSlots.add(slotKey);usedPeople.add(dateKey(client.id,date,slot));return true;
  }
  // A varied personal history; two-person rooms have the exact requested companion name.
  const featured=[
    ['2026-11-03','Sala Lavanda','10:15',false,'ATENDIDA'],['2026-11-07','Sala Olivo','13:00',true,'ATENDIDA'],
    ['2026-11-12','Sala Arena','15:00',true,'ATENDIDA'],['2026-11-17','Sala Bambú','11:30',false,'CANCELADA'],
    ['2026-11-21','Sala Olivo','16:15',true,'ATENDIDA'],['2026-11-25','Sala Salvia','09:00',false,'ATENDIDA'],
    ['2026-11-29','Sala Arena','13:00',true,'ATENDIDA'],['2026-12-01','Sala Niebla','17:30',false,'PENDIENTE'],
    ['2026-12-02','Sala Arena','10:15',true],['2026-12-05','Sala Olivo','15:00',true],
    ['2026-12-09','Sala Loto','11:30',false],['2026-12-14','Sala Arena','16:15',true],
    ['2026-12-20','Sala Olivo','13:00',true],['2026-12-27','Sala Salvia','10:15',false],
  ];
  for(const [date,roomName,start,couple,statusHint] of featured){const slot=schedules.find(x=>x.start===start);if(!slot||!add({client:main,room:roomMap.get(roomName),slot,date,couple,partner:'Isabel del Pilar Tavarez Rincon',requested:[pick(preferred),...(couple?[pick(allNames)]:[])],statusHint,extra:couple}))throw Error(`No se pudo crear cita destacada ${date}`);}
  // Fill all dates with varying demand, including weekends, each branch and mixed outcomes.
  for(let date=openingDay;date<=end;date=plusDays(date,1)){
    const weekday=new Date(date+'T12:00:00Z').getUTCDay();
    const historical=date<today, weekend=[0,6].includes(weekday);
    const target=historical?(weekend?7:4)+Math.floor(random()*3):(weekend?4:2)+Math.floor(random()*3);
    let count=reservations.filter(r=>r.date===date).length;
    for(let attempt=0;count<target&&attempt<250;attempt++){
      const client=pick(other),room=pick(rooms),slot=pick(schedules),roll=random();
      const statusHint=roll<.73?'ATENDIDA':roll<.85?'CANCELADA':roll<.96?'NO_ASISTIO':'PENDIENTE';
      const couple=room.capacity>=2&&random()<.48;
      if(add({client,room,slot,date,couple,partner:couple?fullname(pick(other.filter(x=>x.id!==client.id))):undefined,statusHint,extra:random()<.16}))count++;
    }
    if(count<target)throw Error(`No hay suficientes horarios para ${date}`);
  }
  // Retain original behavior: inventory tracks consumables, not reusable stones.
  const usage=totalProductUsage(services.flatMap(s=>s.treatments));
  const lowStock=new Map(products.filter(p=>p.trackStock!==false && (usage.get(p.id)||0)>=45).sort((a,b)=>(usage.get(b.id)||0)-(usage.get(a.id)||0)).slice(0,2).map((p,i)=>[p.id,i===0?3:5]));
  const stocks=products.map((p,i)=>{const consumed=p.trackStock===false?0:(usage.get(p.id)||0);const desired=p.trackStock===false?50:(lowStock.get(p.id)??(25+(i*13)%45));const initial=Math.max(50,consumed+desired);return {productId:p.id,initial,consumed,remaining:initial-consumed};});
  return {reservations,services,stocks,openingDay,today,end};
}
