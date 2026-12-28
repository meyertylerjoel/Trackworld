// Spielstand im Claude-Konto (nur im Artefakt). Ablage unter data/users/<id>/…, dort liest und schreibt nur die Person selbst.
//
// Ein Dokument fasst 256 KB und mehrere Dokumente lassen sich nicht gemeinsam schreiben. Deshalb:
//   Kopf  data/users/<id>/liga              Einstellungen, Fahrer, Modi, Saisons und die neuesten Turniere und Rennen
//   Paket data/users/<id>/liga/pakete/<id>  ältere Turniere und Rennen; Pakete werden nie geändert, nur durch neue ersetzt
// Der Kopf nennt die gültigen Pakete und wird zuletzt geschrieben: Entweder gilt eine Aktion ganz oder gar nicht.
const BUCKET = { races: r => Math.floor(r.seq / 64), tournaments: t => Math.floor(t.no / 24) };
const HEAD_MAX = 200_000; // Bytes; darüber wandern auch die neuesten Rennen in Pakete
const KEEP = 24 * 3600e3; // ersetzte Pakete bleiben einen Tag, falls ein anderes Gerät noch den alten Kopf kennt
const TEXT = {
  quota_exceeded: 'Der Speicher in deinem Claude-Konto ist voll. Lade eine Sicherung herunter und lösche alte Simulationen.',
  resource_exhausted: 'Dein Claude-Konto nimmt gerade keine weiteren Daten an. Warte kurz und versuche es noch einmal.',
  unavailable: 'Dein Claude-Konto ist nicht erreichbar. Es wurde nichts übernommen. Prüfe die Verbindung und versuche es noch einmal.',
  invalid_argument: 'Dein Claude-Konto hat den Spielstand abgelehnt. Du brauchst Schreibrechte für dieses Artefakt.',
};
const known = e => (e instanceof Error && !e.code ? e : Object.assign(new Error(TEXT[e?.code] ?? 'Die Verbindung zu deinem Claude-Konto ist abgerissen. Lade die Seite neu.'), { code: e?.code }));
const pause = ms => new Promise(r => setTimeout(r, ms));
const bytes = v => new TextEncoder().encode(JSON.stringify(v)).length;

async function retry(fn, tries = 5) {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) {
      if (i + 1 >= tries || !['unavailable', 'resource_exhausted'].includes(e?.code)) throw known(e);
      await pause(400 * 2 ** i * (1 + Math.random()));
    }
  }
}
async function pool(list, fn, width = 4) {
  const rest = [...list];
  await Promise.all(Array.from({ length: width }, async () => { while (rest.length) await fn(rest.shift()); }));
}

/** Öffnet den Spielstand. `onRemote` meldet Änderungen von einem anderen Gerät oder Tab. */
export async function openCloud(STORES, onRemote) {
  const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
  const uid = await user?.id();
  if (!db || !uid) throw new Error('Dein Claude-Konto ist nicht erreichbar. Melde dich an und lade die Seite neu.');
  const headRef = db.doc(`data/users/${uid}/liga`);
  const parts = headRef.collection('pakete');

  let data;    // { store: Map(id → Objekt) }
  let head;    // zuletzt bestätigter Kopf, null = noch nichts gespeichert
  let dirty = new Set(); // "store:paket" mit Änderungen, die noch in keinem Paket stehen
  let queue = Promise.resolve();
  const serial = fn => { const p = queue.then(fn); queue = p.catch(() => {}); return p; };

  /** Baut den Stand zu einem Kopf auf. Fehlt ein Paket, ist der Kopf veraltet. */
  async function adopt(h) {
    const next = Object.fromEntries(STORES.map(s => [s, new Map((h?.inline[s] ?? []).map(x => [x.id, x]))]));
    const wanted = Object.keys(BUCKET).flatMap(s => Object.values(h?.parts[s] ?? {}).map(id => [s, id]));
    await pool(wanted, async ([s, id]) => {
      const snap = await retry(() => parts.doc(id).get());
      if (!snap.exists) throw new Error('Ein Teil des Spielstands fehlt in deinem Claude-Konto. Lade die Seite neu.');
      for (const x of snap.data().items) next[s].set(x.id, x);
    }, 6);
    data = next;
    head = h;
    dirty = new Set();
  }
  /** Kopf vom Server; bleibt die Antwort unbestätigt, gilt der zuletzt bestätigte. */
  const fetchHead = async fallback => {
    for (let i = 0; i < 3; i++) {
      if (i) await pause(300 * i);
      const snap = await retry(() => headRef.get());
      if (!snap.metadata?.fromCache) return snap.exists ? snap.data() : null;
    }
    return fallback;
  };

  function apply(ops) {
    for (const [s, op, value] of ops) {
      const touch = x => { if (x && BUCKET[s]) dirty.add(`${s}:${BUCKET[s](x)}`); };
      if (op === 'clear') { data[s].forEach(touch); data[s].clear(); } else if (op === 'delete') { touch(data[s].get(value)); data[s].delete(value); } else {
        if (op === 'add' && data[s].has(value.id)) throw Object.assign(new Error('Schon gespeichert.'), { name: 'ConstraintError' });
        touch(data[s].get(value.id));
        const copy = JSON.parse(JSON.stringify(value));
        touch(copy);
        data[s].set(copy.id, copy);
      }
    }
  }

  async function write() {
    const inline = Object.fromEntries(STORES.filter(s => !BUCKET[s]).map(s => [s, [...data[s].values()]]));
    const now = Date.now();
    const next = { v: 1, rev: crypto.randomUUID(), at: now, inline, parts: {}, trash: [] };
    const jobs = [];
    const pack = (s, key, items) => {
      const old = head?.parts[s]?.[key];
      if (old && !dirty.has(`${s}:${key}`)) { next.parts[s][key] = old; return; }
      const id = crypto.randomUUID();
      next.parts[s][key] = id;
      jobs.push([id, { store: s, items }]);
    };
    for (const s in BUCKET) {
      next.parts[s] = {};
      const groups = new Map();
      for (const x of data[s].values()) { const k = BUCKET[s](x); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x); }
      const newest = Math.max(...groups.keys());
      inline[s] = groups.get(newest) ?? [];
      groups.forEach((items, k) => { if (k !== newest) pack(s, k, items); });
    }
    for (const s in BUCKET) {
      if (bytes(next) <= HEAD_MAX || !inline[s].length) continue;
      pack(s, BUCKET[s](inline[s][0]), inline[s]);
      inline[s] = [];
    }
    const live = new Set(Object.values(next.parts).flatMap(p => Object.values(p)));
    const trash = [...(head?.trash ?? []), ...Object.values(head?.parts ?? {}).flatMap(p => Object.values(p)).filter(id => !live.has(id)).map(id => ({ id, at: now }))];
    next.trash = trash.filter(x => now - x.at < KEEP);

    await pool(jobs, ([id, doc]) => retry(() => parts.doc(id).set(doc)));
    await retry(() => headRef.set(next));
    head = next;
    dirty = new Set();
    for (const x of trash) if (now - x.at >= KEEP) parts.doc(x.id).delete().catch(() => {}); // Aufräumen darf scheitern
  }

  // Erst ein bestätigter Schnappschuss sagt, ob es schon einen Spielstand gibt.
  await new Promise((resolve, reject) => {
    let ready = false;
    headRef.onSnapshot(snap => {
      if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
      const h = snap.exists ? snap.data() : null;
      if (!ready) { ready = true; serial(() => adopt(h)).then(resolve, reject); return; }
      serial(async () => {
        if (h?.rev === head?.rev) return;
        const now = await fetchHead(h); // der Schnappschuss kann älter sein als eine eigene Speicherung
        if (now?.rev === head?.rev) return;
        await adopt(now);
        onRemote();
      }).catch(console.error);
    }, e => (ready ? console.error(known(e)) : reject(known(e))));
  });

  return {
    readAll: () => Object.fromEntries(STORES.map(s => [s, structuredClone([...data[s].values()])])),
    /** Vorbelegung und Umstellungen: gelten sofort, gespeichert werden sie mit der nächsten echten Änderung. */
    prepare: apply,
    commit: ops => serial(async () => {
      const bar = setTimeout(() => document.documentElement.classList.add('saving'), 300);
      try {
        const now = await fetchHead(head);
        if (now?.rev !== head?.rev) {
          await adopt(now);
          throw Object.assign(new Error('Der Spielstand wurde auf einem anderen Gerät geändert und neu geladen. Versuche es noch einmal.'), { reloaded: true });
        }
        const before = { data: Object.fromEntries(STORES.map(s => [s, new Map(data[s])])), dirty: new Set(dirty) };
        try { apply(ops); await write(); } catch (e) { ({ data, dirty } = before); throw e; }
      } catch (e) {
        if (e.reloaded) queueMicrotask(onRemote);
        throw e;
      } finally {
        clearTimeout(bar);
        document.documentElement.classList.remove('saving');
      }
    }),
  };
}
