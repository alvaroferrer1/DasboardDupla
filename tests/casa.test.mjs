// Casa: recetas, menú semanal, compra desde el menú sin duplicados, turnos con puntos, recompensas, permisos y copia.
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
import {lunes,norm} from '../edge/casa.mjs';

test('Casa: utilidades de semana e ingredientes',()=>{
 assert.equal(lunes('2026-11-10'),'2026-11-09');assert.equal(lunes('2026-11-15'),'2026-11-09');assert.equal(lunes('2026-11-09'),'2026-11-09');
 assert.equal(norm('200 g de Harina'),'harina');assert.equal(norm('2 limones'),'limones');assert.equal(norm('1 l de leche'),'leche');assert.equal(norm('Tomate'),'tomate');
});

test('Casa: receta, menú, compra desde el menú sin duplicados y copia de semana',async()=>{
 const f=fixture();const a=await f.login();const b=await f.loginAs('b@dupla.test','clave-super-b-2345');
 assert.equal((await f.call('/api/casa','GET')).status,401);
 const w='2026-11-09';let r=await f.call('/api/casa?week=2026-11-12','GET',undefined,a);assert.equal(r.data.week,w);assert.equal(r.data.days.length,7);
 assert.equal((await f.call('/api/casa/recipes','POST',{title:'Pasta',url:'javascript:alert(1)'},a)).status,400);
 assert.equal((await f.call('/api/casa/recipes','POST',{title:''},a)).status,400);
 r=await f.call('/api/casa/recipes','POST',{title:'Pasta al pesto',ingredients:'200 g de pasta\n- Albahaca\nPiñones',minutes:20,servings:2,week:w},a);assert.equal(r.status,201);
 const rid=r.data.recipes[0].id;
 r=await f.call('/api/casa/recipes','POST',{title:'Tortilla',ingredients:'6 huevos\npatatas\nalbahaca'},b);const rid2=r.data.recipes.find(x=>x.title==='Tortilla').id;
 assert.equal((await f.call('/api/casa/menu','PUT',{day:w,meal:'merienda',text:'x'},a)).status,400);
 assert.equal((await f.call('/api/casa/menu','PUT',{day:'2026-13-40',meal:'cena',text:'x'},a)).status,400);
 await f.call('/api/casa/menu','PUT',{day:w,meal:'comida',recipe_id:rid},a);
 await f.call('/api/casa/menu','PUT',{day:'2026-11-10',meal:'cena',recipe_id:rid2},b);
 r=await f.call('/api/casa/menu','PUT',{day:'2026-11-11',meal:'cena',text:'Cena fuera'},a);assert.equal(r.data.menu.length,3);
 r=await f.call('/api/casa/menu','PUT',{day:w,meal:'comida',recipe_id:rid},b);assert.equal(r.data.menu.length,3);assert.equal(r.data.menu[0].recipe,'Pasta al pesto');
 await f.call('/api/casa/shop','POST',{title:'Pasta, leche'},a);
 r=await f.call('/api/casa/menu/shop','POST',{week:w},a);assert.equal(r.data.added,4);assert.ok(Array.isArray(r.data.recipes));assert.equal(r.data.from,2);// albahaca una vez, pasta ya estaba; piñones, huevos, patatas
 const titles=r.data.shop.filter(s=>!s.done).map(s=>norm(s.title)).sort();assert.deepEqual(titles,['albahaca','huevos','leche','pasta','patatas','pinones']);
 r=await f.call('/api/casa/menu/shop','POST',{week:w},a);assert.equal(r.data.added,0);
 const it=r.data.shop.find(s=>norm(s.title)==='leche');r=await f.call('/api/casa/shop/'+it.id,'PATCH',{done:true},b);assert.equal(r.data.shop.find(s=>s.id===it.id).done,1);
 r=await f.call('/api/casa/shop/clear','POST',{},a);assert.equal(r.data.shop.length,5);
 r=await f.call('/api/casa/menu/copy','POST',{week:'2026-11-16'},a);assert.equal(r.data.copied,3);
 r=await f.call('/api/casa/menu/copy','POST',{week:'2026-11-16'},a);assert.equal(r.data.copied,0);
 r=await f.call('/api/casa/recipes/'+rid,'DELETE',undefined,a);assert.equal(r.data.recipes.length,1);
 r=await f.call('/api/casa?week='+w,'GET',undefined,a);assert.equal(r.data.menu.find(m=>m.day===w).text,'Pasta al pesto');
 r=await f.call('/api/casa/menu','PUT',{day:'2026-11-11',meal:'cena',text:''},a);assert.equal(r.data.menu.length,2);
});

test('Casa: turnos, puntos, reparto, recompensas y copia de seguridad',async()=>{
 const f=fixture();const a=await f.login();const b=await f.loginAs('b@dupla.test','clave-super-b-2345');
 const me=(await f.call('/api/me','GET',undefined,a)).data.user.id,other=(await f.call('/api/me','GET',undefined,b)).data.user.id;
 assert.equal((await f.call('/api/casa/chores','POST',{title:'Fregar',assignee:'nadie'},a)).status,400);
 let r=await f.call('/api/casa/chores','POST',{title:'Fregar',every_days:1,points:2,mode:'rotate',assignee:me},a);assert.equal(r.status,201);
 const c=r.data.chores[0];assert.equal(c.assignee,me);
 r=await f.call('/api/casa/chores/'+c.id+'/done','POST',{},a);let ch=r.data.chores[0];assert.equal(ch.assignee,other);assert.ok(ch.next_due>r.data.today);
 assert.equal(r.data.people.find(p=>p.id===me).balance,2);assert.equal(r.data.people.find(p=>p.id===me).share,100);
 r=await f.call('/api/casa/chores/'+c.id+'/done','POST',{},b);assert.equal(r.data.chores[0].assignee,me);
 assert.equal(r.data.people.find(p=>p.id===other).share,50);
 const logB=r.data.logs.find(l=>l.user_id===other);
 assert.equal((await f.call('/api/casa/logs/'+logB.id,'DELETE',undefined,a)).status,403);
 r=await f.call('/api/casa/logs/'+logB.id,'DELETE',undefined,b);assert.equal(r.data.chores[0].assignee,other);assert.equal(r.data.people.find(p=>p.id===other).balance,0);
 r=await f.call('/api/casa/rewards','POST',{title:'Desayuno en la cama',cost:3},a);const rw=r.data.rewards[0];
 assert.equal((await f.call('/api/casa/rewards/'+rw.id+'/claim','POST',{},a)).status,400);
 await f.call('/api/casa/chores/'+c.id+'/done','POST',{user_id:me},b);
 r=await f.call('/api/casa/rewards/'+rw.id+'/claim','POST',{},a);assert.equal(r.status,200);assert.equal(r.data.people.find(p=>p.id===me).balance,1);
 assert.equal(r.data.people.find(p=>p.id===me).month,4);
 const n=(await f.call('/api/notifications','GET',undefined,b)).data;assert.ok(JSON.stringify(n).includes('canjeó una recompensa'));
 const snap=await f.call('/api/snapshot','GET',undefined,a);const data=JSON.parse(Buffer.isBuffer(snap.data)?snap.data.toString():JSON.stringify(snap.data)).data;
 assert.equal(data.home_chores.length,1);assert.equal(data.home_chore_logs.length,3);assert.equal(data.home_rewards.length,1);assert.ok(Array.isArray(data.home_recipes));
 r=await f.call('/api/casa/chores/'+c.id,'DELETE',undefined,a);assert.equal(r.data.chores.length,0);assert.equal(r.data.logs.length,3);
});
