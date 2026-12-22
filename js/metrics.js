const key = 'vb.metrics.v1';
const events = ['optin','start','world1','world2','offer','checkout','purchased','cancelled','pending','error'];
export function createMetrics(platform) {
  if (!['ios','android'].includes(platform)) return null;
  let state;
  try { state = JSON.parse(localStorage.getItem(key) || '{}'); } catch { return null; }
  if (!state || typeof state !== 'object' || Array.isArray(state)) return null;
  const sent = new Set((Array.isArray(state.sent) ? state.sent : []).filter(e => events.includes(e)));
  const pending = new Set((Array.isArray(state.pending) ? state.pending : []).filter(e => events.includes(e) && !sent.has(e)));
  let active;
  function persist() {
    try {
      localStorage.setItem(key, JSON.stringify({allow:state.allow, sent:[...sent], pending:[...pending]}));
      return true;
    } catch { return false; }
  }
  async function flush() {
    if (active || state.allow !== true || navigator.onLine === false) return;
    while (state.allow === true && pending.size) {
      const event = pending.values().next().value;
      const request = active = new AbortController();
      const timer = setTimeout(() => request.abort(), 8000);
      try {
        const response = await fetch('https://crafteddigital.pl/voidblaster/metrics/' + platform + '/' + event, {
          credentials:'omit', cache:'no-store', referrerPolicy:'no-referrer', redirect:'error', signal:request.signal
        });
        if (!response.ok || request.signal.aborted) return;
        sent.add(event);
        pending.delete(event);
        persist();
      } catch { return; }
      finally { clearTimeout(timer); active = null; }
    }
  }
  function mark(event) {
    if (state.allow !== true || !events.includes(event) || sent.has(event)) return;
    pending.add(event);
    if (persist()) void flush();
  }
  window.addEventListener('online', flush);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void flush(); });
  if (state.allow === true) mark('optin');
  void flush();
  return {
    mark,
    get decided() { return typeof state.allow === 'boolean'; },
    get enabled() { return state.allow === true; },
    choose(allow) {
      state.allow = allow === true;
      if (!state.allow) { active?.abort(); pending.clear(); }
      if (!persist()) {
        state.allow = false;
        try { localStorage.removeItem(key); } catch { /* local storage unavailable */ }
        return false;
      }
      mark('optin');
      return true;
    }
  };
}
