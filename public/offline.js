// Offline support for the elder screen (works with sw.js).
// - registers the service worker, so the screen opens with no internet
// - keeps the last data from the server on the phone
// - holds answers given offline (mood, pain, exercise, help) and sends them, with their real time, when the internet is back
const OFFLINE = (() => {
  const QUEUE = 'hhQueue';
  const KEEP_MS = 72 * 3600 * 1000; // the server accepts a saved time up to 3 days old
  const MAX = 40;
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or off: keep working without */ } };
  let installEvent = null;
  let listeners = [];

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; listeners.forEach((f) => f()); });
  window.addEventListener('appinstalled', () => { installEvent = null; listeners.forEach((f) => f()); });

  const isNetworkError = (e) => e instanceof TypeError || navigator.onLine === false;
  const list = (id) => (read(QUEUE) || []).filter((x) => x.id === id && Date.now() - Date.parse(x.at) < KEEP_MS);
  const all = () => read(QUEUE) || [];

  return {
    isNetworkError,
    // Last good answer from the server for this person.
    keep(id, data) { write(`hhHome:${id}`, { at: new Date().toISOString(), data }); },
    kept(id) { return read(`hhHome:${id}`); },
    remember(id, token) { write('hhElder', { e: id, t: token }); },
    remembered() { return read('hhElder'); },
    add(id, path, body) {
      const q = all().filter((x) => Date.now() - Date.parse(x.at) < KEEP_MS);
      q.push({ id, path, body, at: new Date().toISOString() });
      write(QUEUE, q.slice(-MAX));
    },
    pending(id) { return list(id).length; },
    // Sends the saved answers in order. Stops at the first one that cannot reach the server.
    async flush(id, send) {
      let sent = 0;
      for (const item of list(id)) {
        try { await send(item.path, { ...item.body, at: item.at }); } catch (e) {
          if (isNetworkError(e)) break;
          // The server said no (for example the answer was not valid): drop it so it cannot block the rest.
        }
        write(QUEUE, all().filter((x) => !(x.id === item.id && x.at === item.at && x.path === item.path)));
        sent += 1;
      }
      return sent;
    },
    canInstall: () => Boolean(installEvent),
    async install() { if (!installEvent) return false; installEvent.prompt(); const r = await installEvent.userChoice.catch(() => null); installEvent = null; listeners.forEach((f) => f()); return r?.outcome === 'accepted'; },
    onChange(f) { listeners.push(f); },
  };
})();
