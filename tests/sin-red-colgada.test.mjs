// Bloqueo del operador: la red no falla, se queda colgada. El service worker tiene que enseñar la copia guardada a los 5 s.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function cargarSW(fetchImpl) {
  const store = new Map(), listeners = {};
  const cache = { put: async (r, res) => { store.set(r.url, res); }, match: async r => store.get(typeof r === 'string' ? new URL(r, 'https://dupla.test').href : r.url) };
  const self = { location: { origin: 'https://dupla.test' }, addEventListener: (t, f) => { listeners[t] = f; }, clients: { claim: () => {} }, skipWaiting: () => {}, registration: {} };
  const ctx = { self, caches: { open: async () => cache, match: (r, o) => cache.match(r, o) }, fetch: fetchImpl, URL, Headers, Response, Request, setTimeout, clearTimeout, Promise, console };
  vm.runInNewContext(readFileSync(new URL('../edge/public/push-sw.js', import.meta.url), 'utf8'), ctx);
  const pedir = (path, mode = 'cors') => { let resp; const waits = []; listeners.fetch({ request: { url: 'https://dupla.test' + path, method: 'GET', mode, headers: new Headers() }, respondWith: p => { resp = p; }, waitUntil: p => waits.push(p) }); return resp; };
  return { pedir, store };
}

test('Red colgada: a los 5 s enseña la última copia de los datos y de la app', async t => {
  let modo = 'ok';
  const sw = cargarSW(req => modo === 'ok' ? Promise.resolve(new Response(JSON.stringify({ ok: req.url }), { headers: { 'content-type': 'application/json' } })) : new Promise(() => {}));
  Object.defineProperty(Response.prototype, 'type', { configurable: true, get: () => 'basic' });
  t.after(() => { delete Response.prototype.type; });
  await (await sw.pedir('/api/dashboard')).json();
  await new Promise(r => setTimeout(r, 20));
  assert.ok(sw.store.has('https://dupla.test/api/dashboard'), 'la copia se guarda con red');
  modo = 'colgada';
  const t0 = Date.now(), res = await sw.pedir('/api/dashboard'), ms = Date.now() - t0;
  assert.ok(ms >= 4900 && ms < 7000, `espera ${ms} ms`);
  assert.equal(res.headers.get('x-dupla-cache'), '1');
  assert.match((await res.json()).ok, /dashboard/);
});
