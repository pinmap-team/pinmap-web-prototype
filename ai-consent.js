/* Consent before anything is sent to the AI provider (OpenAI).
   The record lives in the account, so it follows the user across devices and the server checks it too.
   Raise VERSION together with the backend's lib/ai-consent.js when the recipient or the data sent changes. */
(() => {
  const KEY = 'pinmap_ai_consent', VERSION = 1, PROVIDER = 'openai';
  const valid = value => !!value && typeof value === 'object' && value.agreed === true && value.version === VERSION &&
    value.provider === PROVIDER && Number.isFinite(Date.parse(value.at));
  let current = null, pending = null;
  const granted = () => !!current && valid(current.record) &&
    current.userId === window.PinmapAccountContent?.userId();
  function hydrate(user) { current = user?.id ? {userId:user.id, record:user.user_metadata?.[KEY]} : null; }
  // The server is the authority. Forget a stale local answer so the next attempt asks again.
  const reset = () => { current = null; };

  async function account() {
    const client = await PinmapAuth.ready();
    const {data, error} = await client.auth.getUser();
    if (error || !data?.user?.id) throw Error('로그인 상태를 확인한 뒤 다시 시도해 주세요.');
    return {client, user:data.user};
  }
  async function write(agreed, userId) {
    const {client, user} = await account();
    if (user.id !== userId) throw Error('계정이 변경됐어요. 다시 시도해 주세요.');
    const result = await client.auth.updateUser({data:{[KEY]:{agreed, version:VERSION, provider:PROVIDER, at:new Date().toISOString()}}});
    if (result.error || result.data?.user?.id !== userId) throw result.error || Error('consent_not_saved');
    hydrate(result.data.user);
  }

  const details = `<p>핀맵은 장소와 일정을 찾고, 내용을 요약·분류하고, 코스를 추천할 때 OpenAI의 AI를 써요. 동의하면 이 기능을 쓸 때 아래 내용을 OpenAI에 보내요.</p>
    <dl class="aic-items">
      <div><dt>게시물과 캡처</dt><dd>설명 글, 사진, 영상 장면, 캡처 이미지</dd></div>
      <div><dt>영상 속 음성</dt><dd>글자로 바꾸기 위해 음성 파일을 보내요.</dd></div>
      <div><dt>위치 찾기</dt><dd>찾은 장소의 이름과 주소, 지역</dd></div>
      <div><dt>코스 추천</dt><dd>후보 장소의 이름, 주소, 종류, 위치와 입력한 분위기, 시간대</dd></div>
    </dl>`;
  function body(manage) {
    const date = manage && new Intl.DateTimeFormat('ko-KR', {dateStyle:'long'}).format(new Date(current.record.at));
    return `<div class="aic-main"><h2 id="aic-title" tabindex="-1">${manage ? 'AI 분석 동의' : 'AI 분석을 위해 콘텐츠를 보내도 될까요?'}</h2>
      <div class="aic-body" id="aic-desc">${details}
        <p class="aic-note">${manage
          ? `${date}에 동의했어요. 철회하면 다음 분석부터 보내지 않아요. 이미 보낸 내용은 취소할 수 없고, 저장한 콘텐츠는 그대로 남아요.`
          : '동의하지 않아도 저장한 콘텐츠 보기, 장소 직접 추가, 코스 직접 만들기는 쓸 수 있어요. 동의는 마이의 설정에서 언제든 철회할 수 있어요.'}</p>
        <button type="button" class="aic-policy" data-aic="policy">개인정보 처리방침 보기</button>
      </div>
      <p class="aic-error" role="alert" hidden></p>
      <div class="aic-actions">${manage
        ? '<button type="button" data-aic="withdraw">동의 철회</button><button type="button" class="is-primary" data-aic="close">닫기</button>'
        : '<button type="button" data-aic="close">동의 안 함</button><button type="button" class="is-primary" data-aic="agree">동의</button>'}</div></div>
      <div class="aic-legal" hidden><div class="aic-legal-head"><button type="button" data-aic="back">${icon('back')}<span>돌아가기</span></button></div><div class="aic-body" tabindex="0" aria-label="개인정보 처리방침"></div></div>`;
  }
  // Resolves true only after the answer is stored. Closing the dialog in any way counts as "no".
  function open(manage, userId) {
    return new Promise(resolve => {
      const dialog = document.createElement('dialog');
      dialog.id = 'ai-consent';
      dialog.setAttribute('aria-labelledby', 'aic-title');
      dialog.setAttribute('aria-describedby', 'aic-desc');
      dialog.innerHTML = body(manage);
      document.body.append(dialog);
      let done = false, busy = false;
      const find = selector => dialog.querySelector(selector);
      const fail = message => { const node = find('.aic-error'); node.textContent = message; node.hidden = false; };
      const save = async agreed => {
        busy = true; find('.aic-error').hidden = true;
        dialog.querySelectorAll('.aic-actions button').forEach(button => { button.disabled = true; });
        try { await write(agreed, userId); done = true; dialog.close(); }
        catch { fail(agreed ? '동의를 저장하지 못해 아무것도 보내지 않았어요. 연결을 확인하고 다시 눌러 주세요.' : '철회를 저장하지 못했어요. 연결을 확인하고 다시 눌러 주세요.'); }
        finally { busy = false; dialog.querySelectorAll('.aic-actions button').forEach(button => { button.disabled = false; }); }
      };
      const legal = show => { find('.aic-main').hidden = show; find('.aic-legal').hidden = !show; };
      dialog.addEventListener('click', async event => {
        const action = event.target.closest('[data-aic]')?.dataset.aic;
        if (!action || busy) return;
        if (action === 'close') dialog.close();
        else if (action === 'agree') void save(true);
        else if (action === 'withdraw') void save(false);
        else if (action === 'back') { legal(false); find('[data-aic="policy"]').focus(); }
        else if (action === 'policy') {
          try {
            find('.aic-legal .aic-body').innerHTML = (await loadLegalPage('privacy.html')).html;
            legal(true); find('.aic-legal .aic-body').scrollTop = 0; find('[data-aic="back"]').focus();
          } catch { fail('개인정보 처리방침을 불러오지 못했어요. 다시 눌러 주세요.'); }
        }
      });
      // Escape answers this dialog only. The form underneath keeps what the user typed.
      dialog.addEventListener('keydown', event => { if (event.key === 'Escape') event.stopPropagation(); });
      dialog.addEventListener('cancel', event => {
        if (event.target !== dialog) return;
        if (busy) event.preventDefault();
        else if (!find('.aic-legal').hidden) { event.preventDefault(); legal(false); find('[data-aic="policy"]').focus(); }
      });
      const cleared = () => dialog.close();
      window.addEventListener('pinmap:account-cleared', cleared);
      dialog.addEventListener('close', () => {
        window.removeEventListener('pinmap:account-cleared', cleared);
        dialog.remove(); resolve(done);
      }, {once:true});
      dialog.showModal();
      find('#aic-title').focus();
    });
  }
  // Every feature that sends content to the AI provider awaits this first.
  function request() {
    if (granted()) return Promise.resolve(true);
    pending ||= (async () => {
      const {user} = await account();
      hydrate(user);
      return valid(current.record) || open(false, user.id);
    })().finally(() => { pending = null; });
    return pending;
  }
  async function requireForSave() {
    if (!await request()) throw Error('AI 분석에 동의하지 않아 저장하지 않았어요. 장소 직접 추가는 동의 없이 쓸 수 있어요.');
  }
  async function manage() {
    try {
      if (!granted()) { if (await request()) toast('AI 분석에 동의했어요.'); }
      else if (await open(true, current.userId)) {
        window.PinmapZipImport?.pause();
        toast('AI 분석 동의를 철회했어요.');
      }
      if (page === 'settingspage') render();
    } catch (error) { toast(error.message || '동의 상태를 확인하지 못했어요.'); }
  }
  window.addEventListener('pinmap:account-cleared', reset);
  window.PinmapAiConsent = {granted, hydrate, reset, request, requireForSave};
  actions.aiconsent = () => { void manage(); };
})();
