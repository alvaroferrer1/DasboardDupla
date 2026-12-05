// Auditoría de seguridad (2026-12-01): rutas privadas, CSP, límite de login por cuenta y servidor de reserva.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApi } from '../edge/api.mjs';
import { security, rutaPrivada } from '../edge/security.mjs';

function fixture(){
 const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
 const storage={sql:{exec(sql,...b){if(!b.length&&/;\s*\S/.test(sql.trim().replace(/;\s*$/,''))){db.exec(sql);return {toArray:()=>[],rowsWritten:0};}const st=db.prepare(sql),reader=/^\s*(SELECT|PRAGMA|WITH|EXPLAIN)\b/i.test(sql);const rows=reader?st.all(...b):[];return {toArray:()=>rows,rowsWritten:reader?0:st.run(...b).changes};}},transactionSync(fn){db.exec('BEGIN');try{const x=fn();db.exec('COMMIT');return x;}catch(e){db.exec('ROLLBACK');throw e;}}};
 const app=createApi(storage,{SETUP_TOKEN:'A'.repeat(64)},{getWebSockets:()=>[],waitUntil(){}});
 async function call(path,method,body,ip='127.0.0.1'){
  const headers={origin:'https://dupla.test',host:'dupla.test','content-type':'application/json'};let code=200,resolve;const p=new Promise(r=>resolve=r);
  const req={method,headers,socket:{remoteAddress:ip},async *[Symbol.asyncIterator](){yield Buffer.from(JSON.stringify(body));}};
  const res={headersSent:false,writableEnded:false,writeHead(n){code=n;this.headersSent=true;},end(){this.writableEnded=true;resolve();}};
  try{await app.api(req,res,new URL('https://dupla.test'+path));}catch(e){code=e.status||500;}
  return code;
 }
 return {db,call};
}

test('rutaPrivada bloquea /private/ aunque la ruta venga codificada o trucada', ()=>{
 for(const p of ['/private/pareja.webp','/%70rivate/pareja.webp','/%2570rivate/x','//private/x','/PRIVATE/x','/Private/cuaderno.json','/x/%2e%2e/private/x','/%5cprivate/x','/private','/%E0'])assert.equal(rutaPrivada(p),true,p);
 for(const p of ['/','/app.js','/style.css','/privado.js','/fonts/a.woff2','/m/ajustes.js','/dupla-icon.svg'])assert.equal(rutaPrivada(p),false,p);
});

test('la CSP solo deja abrir conexiones (fetch y WebSocket) con la propia web', ()=>{
 const csp=security['Content-Security-Policy'];
 assert.match(csp,/connect-src 'self';/);assert.doesNotMatch(csp,/wss:/);assert.match(csp,/script-src 'self';/);
});

test('el login tiene un segundo límite por cuenta que frena intentos desde muchas IPs', async()=>{
 const f=fixture();
 assert.equal(await f.call('/api/initialize','POST',{setup_token:'A'.repeat(64),email_a:'a@dupla.test',email_b:'b@dupla.test',password_a:'clave-ficticia-a-1234',password_b:'clave-ficticia-b-2345'}),201);
 // 30 fallos repartidos en 6 IPs (5 por IP, por debajo del límite de 10 por IP).
 for(let i=0;i<30;i++)assert.equal(await f.call('/api/login','POST',{email:'a@dupla.test',password:'mal-'+i},'10.0.0.'+(i%6)),401);
 // Desde una IP nueva y con la contraseña buena, la cuenta sigue parada una hora.
 assert.equal(await f.call('/api/login','POST',{email:'a@dupla.test',password:'clave-ficticia-a-1234'},'10.9.9.9'),429);
 // La persona recibe un aviso.
 const a=f.db.prepare("SELECT id FROM users WHERE email='a@dupla.test'").get();
 assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM notifications WHERE user_id=? AND action LIKE '%Intentos de entrar%'").get(a.id).n,1);
 // La otra cuenta no se ve afectada.
 assert.equal(await f.call('/api/login','POST',{email:'b@dupla.test',password:'clave-ficticia-b-2345'},'10.9.9.9'),200);
 // Correos que no existen no crean contadores por cuenta (la tabla no crece sin límite).
 await f.call('/api/login','POST',{email:'nadie@dupla.test',password:'x'},'10.1.1.1');
 assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM throttles WHERE key='correo:nadie@dupla.test'").get().n,0);
});

test('el servidor de reserva no sirve /private/ ni con mayúsculas ni codificado', async()=>{
 const { startReserva } = await import('../servidor-reserva.mjs');
 const dir=mkdtempSync(join(tmpdir(),'dupla-priv-'));
 const r=await startReserva({port:0,dataFile:join(dir,'d.sqlite'),sync:false,log:()=>{},env:{SETUP_TOKEN:'B'.repeat(64)}});
 try{
  const base=r.url||`http://127.0.0.1:${r.port||r.server?.address().port}`;
  for(const p of ['/private/pareja.webp','/PRIVATE/pareja.webp','/Private/cuaderno.json','/%70rivate/pareja.webp','//private/pareja.webp'])assert.equal((await fetch(base+p)).status,404,p);
  assert.equal((await fetch(base+'/app.js')).status,200);
 }finally{await r.close?.();r.server?.close?.();rmSync(dir,{recursive:true,force:true});}
});
