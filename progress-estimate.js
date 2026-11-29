/* The extraction API responds only when a whole post is saved. Show a bounded
   estimate while it is in flight; only the server response can reach 100%. */
(function (root, factory) {
  const model = factory();
  if (typeof module === 'object' && module.exports) module.exports = model;
  if (root.window) root.window.PinmapProgressEstimate = model;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function fraction(elapsedMs) {
    return Math.min(.94, .05 + .89 * (1 - Math.exp(-Math.max(0, elapsedMs) / 25000)));
  }
  function createTracker(now = () => Date.now()) {
    let key = '', elapsed = 0, started = null;
    function read(state, identity) {
      if (!state) { key = ''; elapsed = 0; started = null; return 0; }
      if (state.phase === 'done') { key = ''; elapsed = 0; started = null; return 100; }
      const total = Math.max(1, Number(state.total) || 1);
      const processed = Math.min(total, Math.max(0, Number(state.processed) || 0));
      const nextKey = `${identity}:${processed}`;
      if (nextKey !== key) { key = nextKey; elapsed = 0; started = null; }
      const time = now();
      if (state.phase === 'running') {
        if (started === null) started = time;
      } else if (started !== null) {
        elapsed += Math.max(0, time - started);
        started = null;
      }
      const active = processed < total && ['running', 'paused', 'failed'].includes(state.phase);
      const inFlight = active ? fraction(elapsed + (started === null ? 0 : Math.max(0, time - started))) : 0;
      return Math.min(99, Math.max(active ? 1 : 0, Math.round((processed + inFlight) / total * 100)));
    }
    return Object.freeze({read});
  }
  return Object.freeze({createTracker, fraction});
});
