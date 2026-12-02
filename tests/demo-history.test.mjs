import test from 'node:test';
import assert from 'node:assert/strict';
import { planHistory,extraClients,extraEmployees,openingDay } from '../scripts/demo-history-data.mjs';
import { spaInstant } from '../server/src/lib/time.js';
import { totalProductUsage } from '../server/src/lib/inventory.js';
import { productCost,sumCosts } from '../server/src/lib/costs.js';
import { auditRange,dailyAudit,auditTotals } from '../server/src/lib/auditAnalytics.js';
const now=new Date('2026-12-02T06:16:54Z');
function fixture(){let n=1000;const id=()=>++n;
  const rooms=['Lavanda','Olivo','Loto','Bambú','Salvia','Arena','Niebla'].map((name,i)=>({id:id(),name:'Sala '+name,branchId:i<3?1:i<5?2:3,capacity:[1,5].includes(i)?2:1}));
  const schedules=[['09:00','10:00'],['10:15','11:15'],['11:30','12:30'],['13:00','14:00'],['15:00','16:00'],['16:15','17:15'],['17:30','18:30']].map(([start,end])=>({id:id(),start,end}));
  const products=[['Aceite de lavanda',90],['Aceite de almendras',75],['Mascarilla de arcilla',135],['Sérum hidratante',160],['Exfoliante de sal marina',110],['Crema corporal de karité',120],['Esencia de eucalipto',65],['Tónico facial',80],['Piedras calientes',50],['Gel calmante',85],['Aroma de jazmín',95],['Mascarilla de avena',100]].map(([name,usePrice],i)=>({id:id(),name,usePrice,brand:'Demo',stock:50,trackStock:i!==8}));
  const treatments=[['Masaje de serenidad',[[0,2],[1,1]]],['Ritual de aromaterapia',[[6,1]]],['Facial de rocío',[[3,1],[7,1]]],['Exfoliación de sal',[[4,1],[5,1]]],['Masaje con piedras cálidas',[[8,6],[1,1]]],['Ritual de jazmín',[[10,1],[5,1]]],['Envoltura de karité',[[5,2]]],['Facial de avena',[[11,1],[9,1]]]].map(([name,recipe])=>({id:id(),name,description:'Demo',defaultProducts:recipe.map(([i,quantity])=>({productId:products[i].id,quantity}))}));
  const clients=[{username:'jeypeeh',name:'Titular',lastName:'Demo'},{username:'camila',name:'Camila',lastName:'Demo'},{username:'mateo',name:'Mateo',lastName:'Demo'},{username:'lucia',name:'Lucía',lastName:'Demo'},...extraClients].map(p=>({...p,id:id()}));
  const branchId=name=>['MySpa Centro','MySpa Jardines','MySpa Valle'].indexOf(name)+1;
  const employees=[{username:'admin',name:'Admin',position:'Gerente',branchName:'MySpa Centro'},{username:'centro',name:'Paola',position:'Terapeuta',branchName:'MySpa Centro'},{username:'empleado',name:'Emilio',position:'Terapeuta',branchName:'MySpa Jardines'},{username:'valle',name:'Rosa',position:'Recepcionista',branchName:'MySpa Valle'},...extraEmployees].map(p=>({...p,branchId:branchId(p.branchName),status:'ACTIVO',id:id(),userId:id()}));
  return {rooms,schedules,products,treatments,clients,employees,now,id};
}
test('activity covers opening, today and future with coherent reservations',()=>{
  const f=fixture(),p=planHistory(f),r=p.reservations;
  assert.equal(p.openingDay,openingDay);assert.equal(p.today,'2026-12-02');assert.equal(p.end,'2026-12-31');
  assert.equal(new Set(r.map(x=>x.slotKey)).size,r.length);
  assert.equal(new Set(r.map(x=>`${x.clientId}:${x.date}:${x.start}`)).size,r.length);
  assert.ok(r.some(x=>x.date===openingDay));assert.ok(r.some(x=>x.date===p.today&&x.status==='PENDIENTE'));assert.ok(r.some(x=>x.date===p.end&&x.status==='PENDIENTE'));
  assert.ok(r.length>200);assert.ok(r.length<400);
  for(const b of r){assert.equal(b.guests.length,b.partySize);assert.ok(b.partySize<=f.rooms.find(x=>x.id===b.roomId).capacity);assert.ok(b.guests.every(g=>g.treatmentIds.length&&new Set(g.treatmentIds).size===g.treatmentIds.length));assert.ok(b.createdAt<=b.startAt);assert.ok(b.updatedAt<=now);if(b.endAt>now)assert.ok(['PENDIENTE','CANCELADA'].includes(b.status));if(b.status==='ATENDIDA')assert.equal(b.attendanceDecision,'MANUAL');}
  const personal=r.filter(x=>x.clientId===f.clients[0].id);assert.equal(personal.length,14);assert.ok(personal.filter(x=>x.date<p.today&&x.guests.some(g=>g.name==='Isabel del Pilar Tavarez Rincon')).length>=4);assert.ok(personal.filter(x=>x.date>=p.today&&x.status==='PENDIENTE'&&x.guests.some(g=>g.name==='Isabel del Pilar Tavarez Rincon')).length>=4);
  const counts=Object.fromEntries(['PENDIENTE','ATENDIDA','CANCELADA','NO_ASISTIO'].map(s=>[s,r.filter(x=>x.status===s).length]));assert.ok(Object.values(counts).every(x=>x>0));
  console.log('SIMULACION',JSON.stringify({reservations:r.length,services:p.services.length,counts,personal:personal.length,totalCost:sumCosts(p.services.map(s=>s.totalCost)),stockAlerts:p.stocks.filter(x=>x.remaining<=5).length}));
});
test('services, assistants, staff, costs and inventory remain linked',()=>{
  const f=fixture(),p=planHistory(f),bookings=new Map(p.reservations.map(x=>[x.id,x]));
  assert.equal(p.services.length,p.reservations.filter(x=>x.status==='ATENDIDA').length);assert.equal(new Set(p.services.map(x=>x.reservationId)).size,p.services.length);
  const employeeSlots=new Set();
  for(const s of p.services){const b=bookings.get(s.reservationId),employee=f.employees.find(x=>x.id===s.employeeId);assert.equal(b.status,'ATENDIDA');assert.equal(s.clientId,b.clientId);assert.equal(s.branchId,b.branchId);assert.equal(employee.branchId,s.branchId);assert.notEqual(employee.position,'Recepcionista');const key=`${employee.id}:${b.date}:${b.start}`;assert.ok(!employeeSlots.has(key));employeeSlots.add(key);assert.equal(s.partySize,b.partySize);assert.equal(s.inventoryApplied,true);assert.ok(s.dateTime<=now);assert.equal(s.totalCost,sumCosts(s.treatments.map(t=>t.totalCost)));for(const t of s.treatments){assert.equal(t.guestName,b.guests[t.guestIndex].name);assert.ok(t.products.length);assert.equal(t.totalCost,sumCosts(t.products.map(x=>x.totalCost)));for(const x of t.products)assert.equal(x.totalCost,productCost(x.unitCost,x.quantity));}}
  const usage=totalProductUsage(p.services.flatMap(s=>s.treatments));for(const s of p.stocks){const item=f.products.find(x=>x.id===s.productId);assert.equal(s.consumed,item.trackStock===false?0:usage.get(item.id)||0);assert.equal(s.initial-s.consumed,s.remaining);assert.ok(s.remaining>=0);}assert.ok(p.stocks.some(s=>s.remaining<=5));
});
test('audit receives nonempty time series in all branches and periods',()=>{
  const f=fixture(),p=planHistory(f);
  for(const branch of [1,2,3])for(const period of ['last7','last30','next7']){const range=auditRange(period,now);const bookingGroups=p.reservations.filter(b=>b.branchId===branch).map(b=>({_id:{date:b.date,status:b.status},count:1}));const serviceGroups=p.services.filter(s=>s.branchId===branch).map(s=>({_id:bookingsDay(s.dateTime),count:1,cost:s.totalCost}));const result=auditTotals(dailyAudit(range.from,range.to,bookingGroups,serviceGroups));assert.ok(result.total>0);if(period!=='next7'){assert.ok(result.services>0);assert.ok(result.cost>0);}else{assert.equal(result.services,0);assert.equal(result.cost,0);}}
});
function bookingsDay(d){return new Date(d.getTime()-6*3600000).toISOString().slice(0,10);}
