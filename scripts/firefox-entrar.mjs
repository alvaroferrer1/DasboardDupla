// Inicia sesión en DUPLA dentro de un Firefox ya abierto (control remoto WebDriver BiDi, solo en 127.0.0.1) y lo deja en la ruta pedida.
// Lo lanza abrir-firefox.ps1. La contraseña llega por variable de entorno, se usa dentro del navegador y no se imprime.
const [port, ruta = '#/inicio'] = process.argv.slice(2);
const URL = 'https://dos-espacios-compartido.dos-espacios-ferris.workers.dev';
const email = process.env.DUPLA_EMAIL, password = process.env.DUPLA_PASS;
delete process.env.DUPLA_PASS;
if (!email || !password) { console.error('Falta la credencial.'); process.exit(1); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws;
for (let i = 0; i < 60 && !ws; i++) { try { ws = await new Promise((ok, ko) => { const w = new WebSocket(`ws://127.0.0.1:${port}/session`); w.onopen = () => ok(w); w.onerror = ko; }); } catch { await sleep(500); } }
if (!ws) { console.error('Firefox no ha abierto el control remoto.'); process.exit(1); }
let n = 0; const wait = new Map();
ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } };
const send = (method, params = {}) => new Promise((ok, ko) => { const id = ++n; wait.set(id, m => m.error ? ko(new Error(m.error + ': ' + (m.message || ''))) : ok(m.result)); ws.send(JSON.stringify({ id, method, params })); });
await send('session.new', { capabilities: {} });
const ctx = (await send('browsingContext.create', { type: 'tab' })).context;
await send('browsingContext.navigate', { context: ctx, url: URL + '/', wait: 'complete' });
const js = `fetch('/api/login',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(${JSON.stringify({ email, password })})}).then(async r=>r.status+' '+((await r.json().catch(()=>({}))).user?.name||''))`;
const r = await send('script.evaluate', { expression: js, target: { context: ctx }, awaitPromise: true });
const res = r.result?.value || '';
if (!res.startsWith('200')) { console.error('El inicio de sesión ha fallado: ' + res.split(' ')[0]); process.exit(1); }
await send('browsingContext.navigate', { context: ctx, url: URL + '/' + ruta, wait: 'complete' });
await send('browsingContext.reload', { context: ctx, wait: 'complete' });
await sleep(1500);
const ok = await send('script.evaluate', { expression: "fetch('/api/me',{credentials:'same-origin'}).then(r=>r.json()).then(d=>d.user?.name||'')", target: { context: ctx }, awaitPromise: true });
console.log('Sesión iniciada en Firefox como ' + (ok.result?.value || '(sin comprobar)'));
// Cierre limpio para que Firefox guarde la cookie; abrir-firefox.ps1 lo vuelve a abrir normal (sin control remoto).
await send('browser.close', {}).catch(() => {});
ws.close();
