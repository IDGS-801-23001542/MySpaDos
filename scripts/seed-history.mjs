import crypto from 'node:crypto';
import { extraClients, extraEmployees, openingDay, planHistory, prefix } from './demo-history-data.mjs';
import { spaInstant } from '../server/src/lib/time.js';
import { clientCode, employeeCode } from '../server/src/lib/numberCodes.js';
import { phoneKey } from '../server/src/lib/accountFields.js';

const args=process.argv.slice(2);
const apply=args.includes('--apply');
if(!apply || !args.includes('--confirm-demo=MYSPA2') || args.some(x=>!['--apply','--confirm-demo=MYSPA2'].includes(x))){
  console.error('Carga de demostración: primero npm run seed -- --reset --confirm-reset=MYSPA2, después node scripts/seed-history.mjs --apply --confirm-demo=MYSPA2. Para simulación offline: node --test tests/demo-history.test.mjs.');
  process.exit(1);
}
const { config }=await import('../server/src/lib/config.js');
const { connectDatabase, closeDatabase, col, inTransaction, ensureIndexes, nextNumberTimestamp }=await import('../server/src/lib/db.js');
const { hashPassword, passwordField }=await import('../server/src/lib/security.js');
const now=new Date(), opened=spaInstant(openingDay,'00:00');
const id=()=>crypto.randomBytes(6).readUIntBE(0,6)||1;
const initialUsers=['admin','empleado','centro','valle','jeypeeh','camila','mateo','lucia'];
const originalKeys=['jeypeeh:Sala Lavanda:10:15:PENDIENTE','jeypeeh:Sala Bambú:11:30:ATENDIDA','jeypeeh:Sala Arena:15:00:CANCELADA'];
const collections=['branches','rooms','schedules','products','treatments','clients','employees','users','reservations','services','inventoryMovements','sessions','media'];
const expected={branches:3,rooms:7,schedules:7,products:12,treatments:8,clients:4,employees:4,users:8,reservations:3,services:1,inventoryMovements:0,sessions:0,media:0};
async function load(session){const result={};for(const name of collections)result[name]=await col(name).find({},session?{session}:{}).toArray();return result;}
function assertPristine(data){
  if(data.reservations.some(r=>r.demoKey?.startsWith(prefix)))throw Error('Historial ampliado ya existe. No se duplicó ni modificó nada. Para regenerarlo, vuelve a ejecutar el reset original conscientemente.');
  for(const [name,count] of Object.entries(expected))if(data[name].length!==count)throw Error(`La colección ${name} no coincide con el seed original limpio (${count} esperados, ${data[name].length} encontrados). No se borrará nada.`);
  if(initialUsers.some(u=>!data.users.some(x=>x.username===u)) || originalKeys.some(k=>!data.reservations.some(r=>r.demoKey===k)) || data.services[0].inventoryApplied===true || !data.reservations.some(r=>r.id===data.services[0].reservationId&&r.status==='ATENDIDA') || data.products.some(p=>p.stock!==50))throw Error('Hay cambios ajenos al seed base. Operación cancelada.');
  if(data.users.some(u=>u.status!=='ACTIVO') || data.clients.some(p=>p.status!=='ACTIVO') || data.employees.some(p=>p.status!=='ACTIVO'))throw Error('Cuentas base modificadas. Operación cancelada.');
}
try{
  if(config.production||config.databaseName!=='myspa2')throw Error('Solo permitido en la base de demostración myspa2 fuera de producción.');
  await connectDatabase();
  const base=await load();assertPristine(base);
  await ensureIndexes();
  // A random shared password for NEW demo accounts only. Existing account passwords never change here.
  const password=process.env.MYSPA_DEMO_PASSWORD || `Maison9-${crypto.randomBytes(12).toString('hex')}a`;
  if(!passwordField.safeParse(password).success)throw Error('MYSPA_DEMO_PASSWORD no cumple los requisitos de seguridad.');
  const users=[], clients=[], employees=[];
  for(const [role,people] of [['CLIENTE',extraClients],['EMPLEADO',extraEmployees]]){
    for(const person of people){
      const {branchName,...fields}=person;const userId=id();
      users.push({id:userId,username:person.username,usernameLower:person.username.toLowerCase(),emailLower:person.email.toLowerCase(),role,status:'ACTIVO',passwordHash:await hashPassword(password),createdAt:opened});
      const profile={...fields,id:id(),userId,status:'ACTIVO',photoUrl:'',createdAt:opened,updatedAt:opened};
      if(role==='CLIENTE'){profile.clientNumber=clientCode(person)+await nextNumberTimestamp('client');clients.push(profile);}
      else{profile.branchId=base.branches.find(b=>b.name===branchName)?.id;if(!profile.branchId)throw Error('Sucursal demo inexistente');profile.employeeNumber='E'+employeeCode(person.rfc)+await nextNumberTimestamp('employee');employees.push(profile);}
    }
  }
  const plan=planHistory({...base,clients:[...base.clients,...clients],employees:[...base.employees,...employees],now,id});
  const admin=base.users.find(u=>u.username==='admin');
  const movements=plan.stocks.filter(s=>s.initial>50).map(s=>({id:id(),productId:s.productId,type:'ENTRADA',quantity:s.initial-50,previousStock:50,newStock:s.initial,actorUserId:admin.id,createdAt:opened,demoKey:prefix+'stock:'+s.productId}));
  // Everything in this expansion is committed together or rolled back. Run with application stopped.
  await inTransaction(async session=>{
    const current=await load(session);assertPristine(current);
    for(const name of collections){const ids=dataIds(base[name]),live=dataIds(current[name]);if(ids!==live)throw Error('Los datos cambiaron durante la preparación. Se canceló la carga.');}
    await col('services').deleteOne({id:base.services[0].id},{session});
    await col('reservations').deleteMany({id:{$in:base.reservations.map(x=>x.id)}},{session});
    for(const name of ['branches','rooms','schedules','products','treatments','clients','employees','users']){
      await col(name).updateMany({id:{$in:base[name].map(x=>x.id)}},{$set:name==='users'?{createdAt:opened}:{createdAt:opened,updatedAt:opened}},{session});
    }
    for(const b of base.branches)await col('branches').updateOne({id:b.id},{$set:{stateName:'Guanajuato',municipality:'León',countryCode:'MX'}},{session});
    for(const p of base.clients){const key=phoneKey(p.phone);if(key)await col('clients').updateOne({id:p.id},{$set:{phoneKey:key}},{session});}
    await col('users').insertMany(users,{session});await col('clients').insertMany(clients,{session});await col('employees').insertMany(employees,{session});
    await col('reservations').insertMany(plan.reservations,{session});await col('services').insertMany(plan.services,{session});
    if(movements.length)await col('inventoryMovements').insertMany(movements,{session});
    for(const s of plan.stocks){const result=await col('products').updateOne({id:s.productId,stock:50},{$set:{stock:s.remaining,updatedAt:now}},{session});if(result.matchedCount!==1)throw Error('Inventario modificado durante la preparación.');}
  });
  const counts=plan.reservations.reduce((a,r)=>{(a[r.status]??=[]).push(r);return a;},{});
  console.log(`[DEMO] ${plan.openingDay} a ${plan.end}. ${plan.reservations.length} reservaciones, ${plan.services.length} servicios, ${base.clients.length+clients.length} clientes, ${base.employees.length+employees.length} perfiles de personal.`);
  for(const [status,list] of Object.entries(counts))console.log(`${status}: ${list.length}`);
  console.log('[DEMO] Costos de insumos: $'+plan.services.reduce((a,s)=>a+s.totalCost,0).toFixed(2));
  console.log('[DEMO] Usuarios nuevos: demo.cliente01 ... demo.cliente20 y demo.personal1 ... demo.personal6.');
  console.log('[DEMO] Contraseña de las cuentas NUEVAS (no publicar): '+password);
  console.log('[DEMO] Las cuentas originales conservan las contraseñas del seed base. No se enviaron correos.');
}catch(error){console.error('[DEMO]',error.message);process.exitCode=1;}finally{await closeDatabase();}
function dataIds(rows){return rows.map(r=>String(r._id)).sort().join('|');}
