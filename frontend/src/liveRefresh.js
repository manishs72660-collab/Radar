import api from './api';

const MIN_GAP = 10000; // bahut saare checks aayen to bhi 10s mein ek hi reload
const SAFETY_POLL = 60000; // connected ho tab bhi, koi message chhoot jaye to
const FALLBACK_POLL = 15000; // connection toota ho tab

// Server se SSE sunta hai aur load() chalata hai. Cleanup function lautata hai.
// EventSource Authorization header nahi bhej sakta, isliye fetch se stream padhte hain.
export function liveRefresh(load, monitorId) {
  const controller = new AbortController();
  let connected = false;
  let lastRun = Date.now();
  let pending = null;
  let retry = null;
  let delay = 1000;

  const run = () => {
    clearTimeout(pending);
    pending = null;
    lastRun = Date.now();
    load();
  };

  const onMessage = ({ monitorId: id, statusChanged }) => {
    if (monitorId && id !== monitorId) return;
    if (statusChanged) return run(); // DOWN / RECOVERED turant dikhao
    if (!pending) pending = setTimeout(run, Math.max(0, lastRun + MIN_GAP - Date.now()));
  };

  const poll = setInterval(() => {
    if (Date.now() - lastRun >= (connected ? SAFETY_POLL : FALLBACK_POLL)) run();
  }, 5000);

  const connect = async () => {
    try {
      const token = sessionStorage.getItem('accessToken');
      const res = await fetch(`${api.defaults.baseURL}/events/stream`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
        signal: controller.signal,
      });
      if (res.status === 401) return; // login nahi, sirf polling chalegi
      if (!res.ok) throw new Error(`Stream failed: ${res.status}`);

      connected = true;
      delay = 1000;
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const events = buffer.split('\n\n');
        buffer = events.pop();
        events.filter((e) => e.startsWith('data: ')).forEach((e) => onMessage(JSON.parse(e.slice(6))));
      }
    } catch {
      // network ya server band: neeche dobara koshish
    }
    connected = false;
    if (!controller.signal.aborted) {
      retry = setTimeout(connect, delay);
      delay = Math.min(delay * 2, 30000);
    }
  };
  connect();

  return () => {
    controller.abort();
    clearInterval(poll);
    clearTimeout(pending);
    clearTimeout(retry);
  };
}