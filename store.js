import { clean } from './time.js';
export const pages = document.querySelector('meta[name="study-api"]')?.content;
export const deviceKey = pages ? 'shishi.pages.device' : 'device';
const token = () => (pages ? localStorage.getItem('shishi.pages.sync') : localStorage.admin);
export const local = !pages && ['localhost', '127.0.0.1'].includes(location.hostname);
export const linked = () => local || !!token();
export const device = () =>
  localStorage.getItem(deviceKey) ||
  (/iPhone/.test(navigator.userAgent)
    ? 'iPhone'
    : /Windows/.test(navigator.userAgent)
      ? 'Windows'
      : /Mac/.test(navigator.userAgent)
        ? 'Mac'
        : '网页');
const db = new Promise((resolve, reject) => {
  const req = indexedDB.open(pages ? 'shishi.pages' : 'shishi', 1);
  req.onupgradeneeded = () => req.result.createObjectStore('records', { keyPath: 'id' });
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});
async function tx(fn) {
  const d = await db;
  return new Promise((resolve, reject) => {
    const t = d.transaction('records', 'readwrite'),
      store = t.objectStore('records');
    let result;
    t.oncomplete = () => resolve(result?.result);
    t.onabort = () => reject(t.error);
    result = fn(store);
  });
}
export const all = () => tx((s) => s.getAll());
export const save = (rows) =>
  tx((s) => {
    for (const r of rows) s.put({ ...r, pending: crypto.randomUUID() });
  });
export async function api(path, data, key = token()) {
  const res = await fetch((pages || '') + '/api/' + path, {
    redirect: 'error',
    credentials: 'omit',
    cache: 'no-store',
    method: data ? 'POST' : 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(local ? { 'X-Study-Local': '1' } : { Authorization: 'Bearer ' + (key || '') }),
    },
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(12000),
  }).catch(() => {
    throw Error('暂时连不上同步服务，记录仍在本机。');
  });
  if (!res.ok)
    throw Error(
      res.status === 401
        ? '密钥无效，请重新连接'
        : res.status === 400
          ? '记录校验失败，请检查时间'
          : '服务暂不可用'
    );
  return res.json();
}
async function sync() {
  if (!linked()) return;
  const queue = (await all()).filter((r) => r.pending);
  while (queue.length) {
    const part = queue.splice(0, 60);
    await api(
      'records',
      part.map((r) => (r.deleted ? { id: r.id, deleted: true } : clean(r)))
    );
    await tx((s) => {
      for (const r of part) {
        const request = s.get(r.id);
        request.onsuccess = () => {
          if (request.result?.pending === r.pending) s.put({ ...r, pending: null });
        };
      }
    });
  }
  let cursor = (await tx((s) => s.get('@cursor')))?.seq || 0;
  while (true) {
    const list = await api('records?since=' + cursor);
    if (!list.length) break;
    cursor = list.at(-1).seq;
    await tx((s) => {
      for (const r of list) {
        const req = s.get(r.id);
        req.onsuccess = () => {
          if (!req.result?.pending && (req.result?.seq || 0) < r.seq) s.put(r);
        };
      }
      s.put({ id: '@cursor', seq: cursor, deleted: true });
    });
    if (list.length < 500) break;
  }
}
export const synchronize = () =>
  navigator.locks ? navigator.locks.request('shishi-sync', sync) : sync();
