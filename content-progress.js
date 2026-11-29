/* Read authenticated save events without treating elapsed time as work done. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root.window) root.window.PinmapContentProgress = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  async function read(response, onProgress = () => {}, signal = null) {
    if (!response.body?.getReader) throw Error('저장 진행 응답을 읽지 못했어요.');
    const reader = response.body.getReader(), decoder = new TextDecoder();
    let pending = '', bytes = 0, result = null, last = 0;
    const accept = line => {
      if (!line) return;
      const event = JSON.parse(line);
      if (result) throw Error('저장 진행 응답이 올바르지 않아요.');
      if (event?.type === 'progress') {
        if (!Number.isInteger(event.completed) || event.completed < last || event.completed > 10 ||
            event.total !== 10 || typeof event.stage !== 'string' || event.stage.length > 100)
          throw Error('저장 진행 정보가 올바르지 않아요.');
        last = event.completed;
        onProgress({completed:last,total:10,stage:event.stage});
      } else if (event?.type === 'result' && !result && event.data?.item) {
        result = event.data;
      } else if (event?.type === 'error') {
        const error = Error('저장 중 오류가 발생했어요.');
        error.status = Number.isInteger(event.status) ? event.status : 503;
        error.code = event.error;
        throw error;
      } else throw Error('저장 진행 응답이 올바르지 않아요.');
    };
    try {
      while (true) {
        signal?.throwIfAborted();
        const {value,done} = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > 12 * 1024 * 1024) throw Error('저장 결과가 너무 커요.');
        pending += decoder.decode(value, {stream:true});
        let newline;
        while ((newline = pending.indexOf('\n')) !== -1) {
          accept(pending.slice(0,newline));
          pending = pending.slice(newline+1);
        }
      }
      pending += decoder.decode();
      if (pending.trim()) accept(pending.trim());
      signal?.throwIfAborted();
      if (!result) throw Error('저장 결과를 받지 못했어요.');
      return result;
    } finally { reader.releaseLock(); }
  }
  function percent(state) {
    if (!state) return 0;
    if (state.phase === 'done') return 100;
    if (state.source === 'capture' && !state.progress) return null;
    const total = Math.max(1, Number(state.total) || 1);
    const processed = Math.max(0, Math.min(total, Number(state.processed) || 0));
    const current = state.progress && Number.isInteger(state.progress.completed) &&
      state.progress.total === 10 ? Math.max(0, Math.min(10,state.progress.completed)) / 10 : 0;
    return Math.min(100, Math.floor((processed + current) / total * 100));
  }
  return Object.freeze({read,percent});
});
