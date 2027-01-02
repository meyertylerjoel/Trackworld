import test from 'node:test';
import assert from 'node:assert/strict';
import { openCloud } from '../src/cloud.js';

const STORES = ['meta', 'players', 'modes', 'seasons', 'tournaments', 'races'];

/** Nachbau des Kontospeichers: ein Server, beliebig viele Geräte. */
function server() {
  const docs = new Map(), listeners = new Set(), log = [];
  const s = { docs, log, fail: null, offline: false };
  const snap = path => ({ exists: docs.has(path), data: () => structuredClone(docs.get(path)), metadata: { fromCache: false, hasPendingWrites: false } });
  const step = async (op, path) => { await null; if (s.offline || s.fail?.(op, path)) throw { code: 'invalid_argument', message: 'x' }; log.push([op, path]); };
  const ref = path => ({
    get: async () => { await step('get', path); return snap(path); },
    set: async d => { assert.ok(JSON.stringify(d).length < 256 * 1024, 'Dokument zu groß'); await step('set', path); docs.set(path, structuredClone(d)); for (const l of listeners) if (l.path === path) setTimeout(() => l.fn(snap(path))); },
    delete: async () => { await step('delete', path); docs.delete(path); },
    onSnapshot: fn => { const l = { path, fn }; listeners.add(l); setTimeout(() => { fn({ exists: false, metadata: { fromCache: true } }); fn(snap(path)); }); return () => listeners.delete(l); },
    collection: name => ({ doc: id => ref(`${path}/${name}/${id}`) }),
  });
  globalThis.window = { claude: { use: async n => (n === 'db' ? { doc: ref } : { id: async () => 'u1' }) } };
  globalThis.document ??= { documentElement: { classList: { add() {}, remove() {} } } };
  return s;
}
const race = (seq, extra = {}) => ({ id: `r${seq}`, seq, pad: 'x'.repeat(1700), ...extra });
const add = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => ['races', 'add', race(from + i)]);
const seqs = c => c.readAll().races.map(r => r.seq).sort((a, b) => a - b);
const range = n => Array.from({ length: n }, (_, i) => i + 1);

test('Vorbelegung wird erst mit der ersten Änderung gespeichert', async () => {
  const s = server(), a = await openCloud(STORES, () => {});
  a.prepare([['players', 'put', { id: 'ich' }]]);
  assert.equal(s.docs.size, 0);
  assert.equal(a.readAll().players.length, 1);
  await a.commit(add(1, 1));
  const b = await openCloud(STORES, () => {});
  assert.deepEqual([b.readAll().players.length, seqs(b)], [1, [1]]);
});

test('große Ligen, Korrekturen und Löschen überstehen das Neuladen', async () => {
  const s = server(), a = await openCloud(STORES, () => {});
  await a.commit(add(1, 700));
  assert.deepEqual(seqs(await openCloud(STORES, () => {})), range(700));
  s.log.length = 0;
  await a.commit([['races', 'put', race(5, { edited: true })]]);
  assert.equal(s.log.filter(x => x[0] === 'set').length, 2, 'nur das betroffene Paket und der Kopf');
  await a.commit([['races', 'delete', 'r6'], ...range(100).map(i => ['races', 'delete', `r${600 + i}`])]);
  const b = await openCloud(STORES, () => {});
  assert.equal(b.readAll().races.find(r => r.seq === 5).edited, true);
  assert.deepEqual(seqs(b), range(600).filter(i => i !== 6));
  await b.commit([['races', 'clear'], ...add(1, 3)]);
  assert.deepEqual(seqs(await openCloud(STORES, () => {})), [1, 2, 3]);
});

test('scheitert ein Schreibvorgang, gilt überall der alte Stand', async () => {
  const s = server(), a = await openCloud(STORES, () => {});
  await a.commit(add(1, 200));
  for (const fail of [(op, p) => op === 'set' && p.endsWith('/liga'), (op, p) => op === 'set' && p.includes('pakete')]) {
    s.fail = fail;
    await assert.rejects(a.commit(add(201, 500)), /abgelehnt/);
    s.fail = null;
    assert.deepEqual(seqs(a), range(200));
    assert.deepEqual(seqs(await openCloud(STORES, () => {})), range(200));
  }
  await a.commit(add(201, 500));
  assert.deepEqual(seqs(await openCloud(STORES, () => {})), range(500));
});

test('zwei Geräte überschreiben sich nicht und gleichen sich ab', async () => {
  server();
  let told = 0;
  const a = await openCloud(STORES, () => {}), b = await openCloud(STORES, () => { told++; });
  await a.commit(add(1, 1));
  await assert.rejects(b.commit(add(1, 1)), /anderen Gerät/);
  assert.deepEqual(seqs(b), [1]);
  await b.commit(add(2, 2));
  await new Promise(r => setTimeout(r, 30));
  assert.deepEqual([seqs(a), seqs(b)], [[1, 2], [1, 2]]);
  assert.ok(told >= 1);
});
