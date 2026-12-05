// Castigos: tarea con fecha y responsable sin hacer 2 días después resta puntos por gravedad; compensaciones que confirma el otro.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createApi } from '../edge/api.mjs';
function fixture(ai,extraEnv={}){
 const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
 const storage={sql:{exec(sql,...b){if(!b.length&&/;\s*\S/.test(sql.trim().replace(/;\s*$/,''))){db.exec(sql);return {toArray:()=>[],rowsWritten:0};}const st=db.prepare(sql),reader=/^\s*(SELECT|PRAGMA|WITH|EXPLAIN)\b/i.test(sql);const rows=reader?st.all(...b):[];return {toArray:()=>rows,rowsWritten:reader?0:st.run(...b).changes};}},transactionSync(fn){db.exec('BEGIN');try{const x=fn();db.exec('COMMIT');return x;}catch(e){db.exec('ROLLBACK');throw e;}}};
 const jobs=[];const app=createApi(storage,{SETUP_TOKEN:'A'.repeat(64),AI:ai,...extraEnv},{getWebSockets:()=>[],waitUntil(p){jobs.push(p);}});
 async function call(path,method='GET',body,cookie){
  const headers=new Headers({origin:'https://dupla.test',host:'dupla.test'});if(cookie)headers.set(cookie.startsWith('Bearer ')?'authorization':'cookie',cookie);if(body!==undefined)headers.set('content-type','application/json');
  const request=new Request('https://dupla.test'+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
  let consumed=false,resolve,code=200;const h=new Headers(),promise=new Promise(r=>resolve=r);
  const req={method,headers:Object.fromEntries(headers),socket:{remoteAddress:'127.0.0.1'},async *[Symbol.asyncIterator](){if(consumed)return;consumed=true;const bytes=await request.arrayBuffer();if(bytes.byteLength)yield Buffer.from(bytes);}};
  const res={headersSent:false,writableEnded:false,writeHead(n,hs={}){code=n;this.headersSent=true;for(const[k,v]of Object.entries(hs))h.set(k,v);},end(b){this.writableEnded=true;resolve(new Response(b??null,{status:code,headers:h}));}};
  try{await app.api(req,res,new URL(request.url));}catch(e){if(!res.headersSent)res.writeHead(e.status||500,{'content-type':'application/json'});res.end(JSON.stringify({error:e.status?e.message:String(e)}));}
  const response=await promise;const type=response.headers.get('content-type')||'';const data=type.includes('json')?await response.json():Buffer.from(await response.arrayBuffer());
  return {status:response.status,data,type};
 }
 async function loginAs(email,password){
  const headers=new Headers({origin:'https://dupla.test',host:'dupla.test','content-type':'application/json'});
  let cookie='';const res={headersSent:false,writableEnded:false,writeHead(n,hs={}){this.headersSent=true;cookie=String(hs['Set-Cookie']||hs['set-cookie']||'').split(';')[0];},end(){this.writableEnded=true;}};
  const body=Buffer.from(JSON.stringify({email,password}));
  await app.api({method:'POST',headers:Object.fromEntries(headers),socket:{remoteAddress:'127.0.0.1'},async *[Symbol.asyncIterator](){yield body;}},res,new URL('https://dupla.test/api/login'));
  assert.match(cookie,/^dos_session=/);return cookie;
 }
 async function login(){
  assert.equal((await call('/api/initialize','POST',{setup_token:'A'.repeat(64),email_a:'a@dupla.test',email_b:'b@dupla.test',password_a:'clave-super-a-1234',password_b:'clave-super-b-2345'})).status,201);
  return loginAs('a@dupla.test','clave-super-a-1234');
 }
 return {call,login,loginAs,db,jobs,app};
}

const dia=n=>new Date(Date.now()+n*864e5).toISOString().slice(0,10);
test('Castigos: margen de 2 días, gravedad, una sola vez y compensación del otro',async()=>{
 const f=fixture();const a=await f.login();const b=await f.loginAs('b@dupla.test','clave-super-b-2345');
 const me=(await f.call('/api/me','GET',undefined,a)).data.user.id;
 const mk=async(title,priority,due)=>(await f.call('/api/board','POST',{title,priority,assignee:me,due_date:due},a)).data;
 await mk('Comprar regalo','normal',dia(-1));
 await mk('Perder el vuelo','urgent',dia(-3));
 await mk('Añadir gasto','low',dia(-2));
 await f.call('/api/board','POST',{title:'Sin responsable',due_date:dia(-5)},a);
 let r=await f.call('/api/casa','GET',undefined,a);
 assert.equal(r.data.penalties.length,2,'solo las que pasaron el margen y tienen responsable');
 assert.deepEqual(r.data.penalties.map(p=>p.points).sort((x,y)=>x-y),[3,20]);
 assert.equal(r.data.people.find(p=>p.id===me).balance,-23);
 r=await f.call('/api/casa','GET',undefined,b);assert.equal(r.data.penalties.length,2,'no castiga dos veces');
 assert.ok(r.data.amends.length>=3,'trae compensaciones de ejemplo');
 const am=r.data.amends.find(x=>x.points===20);
 assert.equal((await f.call('/api/casa/amends/'+am.id+'/done','POST',{user_id:me},a)).status,403,'uno no se quita su propio castigo');
 r=await f.call('/api/casa/amends/'+am.id+'/done','POST',{user_id:me},b);assert.equal(r.status,200);
 assert.equal(r.data.people.find(p=>p.id===me).balance,-3);
 const c5=r.data.amends.find(x=>x.points===5);r=await f.call('/api/casa/amends/'+c5.id+'/done','POST',{user_id:me},b);
 assert.equal(r.data.people.find(p=>p.id===me).balance,0,'no pasa de 0');
 assert.equal((await f.call('/api/casa/amends/'+c5.id+'/done','POST',{user_id:me},b)).status,400);
 const n=(await f.call('/api/notifications','GET',undefined,b)).data;assert.ok(JSON.stringify(n).includes('castigo'));
 const snap=await f.call('/api/snapshot','GET',undefined,a);const data=JSON.parse(Buffer.isBuffer(snap.data)?snap.data.toString():JSON.stringify(snap.data)).data;
 assert.equal(data.home_penalties.length,2);assert.ok(data.home_amends.length>=3);
});

test('Hoja de Finanzas: movimientos y gastos de viaje con su origen',async()=>{
 const f=fixture();const a=await f.login();const me=(await f.call('/api/me','GET',undefined,a)).data.user.id;
 await f.call('/api/finance/moves','POST',{kind:'out',amount:12.5,category:'comida',title:'Pan',date:dia(0),paid_by:me},a);
 const p=(await f.call('/api/projects','POST',{space:'couple',title:'Viaje hoja',template:'trip'},a)).data.project;
 await f.call('/api/projects/'+p.id+'/expenses','POST',{title:'Hotel',category:'stay',estimated:80,actual:80,paid_by:me,booked_at:dia(0)},a);
 const r=await f.call('/api/finance/sheet','GET',undefined,a);assert.equal(r.status,200);
 const mv=r.data.rows.find(x=>x.src==='move'),ex=r.data.rows.find(x=>x.src==='exp');
 assert.equal(mv.title,'Pan');assert.equal(ex.title,'Hotel');assert.equal(ex.place,'Viaje hoja');assert.ok(Number.isInteger(ex.revision));
 assert.equal((await f.call('/api/expenses/'+ex.id,'PATCH',{actual:95,revision:ex.revision},a)).status,200);
 assert.equal((await f.call('/api/finance/sheet','GET',undefined,a)).data.rows.find(x=>x.id===ex.id).amount,95);
 assert.equal((await f.call('/api/finance/sheet','GET')).status,401);
});

test('Castigos: las tareas que ya estaban vencidas antes de existir los castigos no se castigan',async()=>{
 const f=fixture();const a=await f.login();const me=(await f.call('/api/me','GET',undefined,a)).data.user.id;
 const t=(await f.call('/api/board','POST',{title:'Vieja',priority:'urgent',assignee:me,due_date:'2026-10-01'},a)).data.item;
 f.db.prepare('UPDATE board_tasks SET created_at=? WHERE id=?').run('2026-09-20T10:00:00.000Z',t.id);
 const r=await f.call('/api/casa','GET',undefined,a);assert.equal(r.data.penalties.length,0);assert.equal(r.data.people.find(p=>p.id===me).balance,0);
});

test('Tablero Tareas: una tarea periódica crea la siguiente al terminarla',async()=>{
 const f=fixture();const a=await f.login();
 const t=(await f.call('/api/board','POST',{title:'Reunión mensual',due_date:'2027-01-04',recurrence:'monthly_nth'},a)).data.item;
 assert.equal(t.recurrence,'monthly_nth');
 assert.equal((await f.call('/api/board/'+t.id,'PATCH',{recurrence:'monthly'},a)).data.item.recurrence,'monthly');
 assert.equal((await f.call('/api/board/'+t.id,'PATCH',{recurrence:'cada-rato'},a)).status,400);
 assert.equal((await f.call('/api/board/'+t.id,'PATCH',{status:'done'},a)).status,200);
 const items=(await f.call('/api/board','GET',undefined,a)).data.items.filter(x=>x.title==='Reunión mensual');
 assert.equal(items.length,2);const next=items.find(x=>x.id!==t.id),old=items.find(x=>x.id===t.id);
 assert.equal(next.status,'todo');assert.equal(next.due_date,'2027-02-04');assert.equal(next.recurrence,'monthly');assert.equal(old.recurrence,'none');
 // Reabrir y volver a cerrar la ya terminada no crea otra copia
 await f.call('/api/board/'+t.id,'PATCH',{status:'todo'},a);await f.call('/api/board/'+t.id,'PATCH',{status:'done'},a);
 assert.equal((await f.call('/api/board','GET',undefined,a)).data.items.filter(x=>x.title==='Reunión mensual').length,2);
 // Sin repetición no se crea nada
 const s=(await f.call('/api/board','POST',{title:'Una vez'},a)).data.item;await f.call('/api/board/'+s.id,'PATCH',{status:'done'},a);
 assert.equal((await f.call('/api/board','GET',undefined,a)).data.items.filter(x=>x.title==='Una vez').length,1);
});
