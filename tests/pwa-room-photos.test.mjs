import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { roomPhotoSource } from '../client/src/lib.js';

const media = '/api/media/68ceab123456789012345678';
const photo = `${media}?public=1`;
const origin = 'https://myspa2.test';
const template = readFileSync(new URL('../client/sw.template.js', import.meta.url), 'utf8')
  .replace('__BUILD_VERSION__', '"photo-test"').replace('__PRECACHE__', '[]');

function worker() {
  const listeners = {};
  const stores = new Map();
  let offline = false;
  let storageUnavailable = false;
  let network = image();
  let fetchOptions;
  const caches = {
    async open(name) {
      if (storageUnavailable) throw new Error('CacheStorage unavailable');
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name);
      return { async put(req, res) { store.set(req.url, res); },
        async match(req) { return store.get(req.url); },
        async keys() { return [...store.keys()].map(url => ({ url })); },
        async delete(req) { return store.delete(req.url); } };
    },
  };
  const self = { location: { origin }, addEventListener(type, cb) { listeners[type] = cb; } };
  vm.runInNewContext(template, { self, URL, caches, Response,
    fetch: async (_request, options) => {
      fetchOptions = options;
      if (offline) throw new Error('Offline');
      return network;
    } });
  return {
    request(path, method = 'GET') {
      let result;
      listeners.fetch({ request: { url: origin + path, method, mode: 'no-cors' },
        respondWith(promise) { result = promise; } });
      return result;
    },
    setOffline(value) { offline = value; },
    setNetwork(response) { network = response; },
    disableStorage() { storageUnavailable = true; },
    options() { return fetchOptions; },
    size() { return stores.get('myspa2-room-photos-photo-test')?.size || 0; },
  };
}
function image(policy = 'public, max-age=86400', mime = 'image/webp', status = 200) {
  const response = new Response('photo-bytes', { status, headers: { 'Cache-Control': policy, 'Content-Type': mime } });
  // A same-origin browser fetch returns a basic response; Node's synthetic response does not.
  Object.defineProperty(response, 'type', { value: 'basic' });
  return response;
}

test('la misma URL de foto pública se utiliza online y offline', () => {
  assert.equal(roomPhotoSource(media, true), photo);
  assert.equal(roomPhotoSource(media, false), photo);
  assert.equal(roomPhotoSource(photo, false), photo);
  assert.equal(roomPhotoSource('/rooms/arena.webp', false), '/rooms/arena.webp');
  assert.equal(roomPhotoSource('', false), null);
  assert.equal(roomPhotoSource('https://example.test/photo.jpg', false), null);
  assert.equal(roomPhotoSource(`${media}?private=1`, false), null);
});
test('una foto pública solicitada online se recupera offline', async () => {
  const sw = worker();
  assert.equal((await sw.request(photo)).ok, true);
  assert.equal(sw.options().credentials, 'omit');
  assert.equal(sw.options().cache, 'no-store');
  assert.equal(sw.size(), 1);
  sw.setOffline(true);
  assert.equal(await (await sw.request(photo)).text(), 'photo-bytes');
});
test('fotos privadas, consultas no autorizadas y operaciones sensibles quedan fuera', async () => {
  const sw = worker();
  for (const route of [media, `${media}?private=1`, `${photo}&extra=1`, '/api/auth/me', '/api/reservations', '/api/services', '/api/public/availability']) {
    assert.equal(sw.request(route), undefined);
  }
  assert.equal(sw.request(photo, 'POST'), undefined);
  assert.equal(sw.size(), 0);
});
test('no se guardan respuestas privadas, no-store ni contenidos que no sean imágenes', async () => {
  const sw = worker();
  for (const [policy, mime] of [['private, no-store', 'image/png'], ['public, no-store', 'image/png'], ['public', 'text/html'], ['public', 'image/svg+xml']]) {
    sw.setNetwork(image(policy, mime));
    await sw.request(photo);
    assert.equal(sw.size(), 0);
  }
  sw.setOffline(true);
  assert.equal((await sw.request(photo)).type, 'error');
});
test('una foto retirada del catálogo se elimina de la caché cuando el servidor la rechaza', async () => {
  const sw = worker();
  await sw.request(photo);
  sw.setNetwork(image('no-store', 'application/json', 403));
  assert.equal((await sw.request(photo)).status, 403);
  assert.equal(sw.size(), 0);
  sw.setOffline(true);
  assert.equal((await sw.request(photo)).type, 'error');
});
test('si CacheStorage falla la foto online sigue disponible', async () => {
  const sw = worker();
  sw.disableStorage();
  assert.equal((await sw.request(photo)).ok, true);
  sw.setOffline(true);
  assert.equal((await sw.request(photo)).type, 'error');
});
