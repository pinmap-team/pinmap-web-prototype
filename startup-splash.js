// Shared launch screen. It never changes authentication or account data.
(() => {
  if (window.PinmapStartupSplash) return;
  // The browser frame owns the splash; the native WebView owns its own viewport.
  if (window.self !== window.top) return;
  const frame = document.querySelector('.phone-mockup');
  const auth = document.getElementById('auth-main');
  const app = document.getElementById('app');
  if (!frame && !auth && !app) return;
  const handoffKey = 'pinmap.startup.handoff.v1';
  const shownKey = 'pinmap.startup.shown.v1';
  const markShown = () => { try { sessionStorage.setItem(shownKey, '1'); } catch {} };
  try {
    if (sessionStorage.getItem(shownKey) === '1') {
      window.PinmapStartupSplash = {ready(){}, complete:markShown};
      return;
    }
  } catch {}
  const now = Date.now();
  let started = now;
  try {
    const pending = Number(sessionStorage.getItem(handoffKey));
    sessionStorage.removeItem(handoffKey);
    if (pending > 0 && now >= pending && now - pending < 5000) started = pending;
    // Carry elapsed time across the root -> login redirect, without a second delay.
    if (!auth) sessionStorage.setItem(handoffKey, String(started));
  } catch {}
  const splash = document.createElement('div');
  splash.className = 'pm-startup-splash';
  splash.setAttribute('role', 'status');
  splash.setAttribute('aria-label', '핀맵 시작 중');
  splash.innerHTML = '<span class="pm-startup-logo" aria-hidden="true"></span>';
  (frame || document.body).append(splash);
  const guarded = auth || frame?.querySelector('iframe');
  const wasInert = guarded?.inert;
  if (guarded) guarded.inert = true;
  let done = false, delay, observer;
  const finish = () => {
    if (done) return;
    done = true;
    clearTimeout(delay); clearTimeout(fallback);
    observer?.disconnect();
    splash.remove();
    markShown();
    if (guarded) guarded.inert = wasInert;
    window.removeEventListener('pinmap:startup-ready', ready);
    window.removeEventListener('pagehide', handoff);
    try { sessionStorage.removeItem(handoffKey); } catch {}
  };
  const ready = () => {
    if (done || delay) return;
    // A brief, stable brand frame; no image/map/account download blocks dismissal.
    delay = setTimeout(finish, Math.max(0, 900 - (Date.now() - started)));
  };
  const handoff = () => {
    if (!done) { try { sessionStorage.setItem(handoffKey, String(started)); } catch {} }
  };
  // Broken scripts/network must never strand the user behind the splash.
  const fallback = setTimeout(finish, Math.max(0, 5000 - (Date.now() - started)));
  window.PinmapStartupSplash = {ready, complete:markShown};
  window.addEventListener('pinmap:startup-ready', ready);
  window.addEventListener('pagehide', handoff);
  window.addEventListener('pageshow', event => { if (event.persisted) finish(); });
  if (auth) {
    const inspect = () => { if (auth.getAttribute('aria-busy') === 'false') ready(); };
    observer = new MutationObserver(inspect);
    observer.observe(auth, {attributes:true, attributeFilter:['aria-busy']});
    inspect();
  }
})();
