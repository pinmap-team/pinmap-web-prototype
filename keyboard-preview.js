// Desktop prototype preview of the mobile keyboard. Touch devices use their native keyboard.
(() => {
  const isSearch = target => target?.matches?.('#lm-search input, .libpage #search, #address-search, #address-new-query, #profilepage input[name="nickname"]');
  // 2026-12-05 저장 정보 수정(제목·주소·메모·새 폴더 이름)과 상세 메모도 누르면 아래에서 키보드가 올라와요.
  const isEditText = target => target?.matches?.('#editform input:not([type="hidden"]), #editform textarea, .dtmemo-input');
  const isTyping = target => isSearch(target) || isEditText(target);
  const rows = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
  const keyboard = document.createElement('div');
  keyboard.id = 'pm-keyboard-preview';
  keyboard.setAttribute('aria-hidden', 'true');
  keyboard.innerHTML = `<div class="pm-keyboard-tools"><span>⌄</span><span>자동 완성</span><span>⋯</span></div>
    ${rows.map((row, index) => `<div class="pm-keyboard-row ${index === 2 ? 'pm-keyboard-third' : ''}">${index === 2 ? '<button type="button" data-key="shift" aria-label="대문자">⇧</button>' : ''}${[...row].map(letter => `<button type="button" data-key="${letter.toLowerCase()}">${letter}</button>`).join('')}${index === 2 ? '<button type="button" data-key="backspace" aria-label="지우기">⌫</button>' : ''}</div>`).join('')}
    <div class="pm-keyboard-row pm-keyboard-bottom"><button type="button" data-key="numbers">123</button><button type="button" data-key="space">space</button><button type="button" data-key="search">검색</button></div><div class="pm-keyboard-home" aria-hidden="true"></div>`;
  document.body.appendChild(keyboard);
  let field = null;
  const hide = () => {
    document.body.classList.remove('pm-keyboard-open');
    if (keyboard.parentNode !== document.body) document.body.appendChild(keyboard);
    keyboard.setAttribute('aria-hidden', 'true');
    field = null;
  };
  document.addEventListener('focusin', event => {
    if (!isTyping(event.target)) return;
    field = event.target;
    // 시트(dialog)는 맨 위 층에 떠서, 키보드도 그 안에 넣어야 시트 위로 보여요.
    const host = field.closest('dialog[open]') || document.body;
    if (keyboard.parentNode !== host) host.appendChild(keyboard);
    keyboard.querySelector('[data-key="search"]').textContent = field.name === 'nickname' || isEditText(field) ? '완료' : '검색';
    keyboard.setAttribute('aria-hidden', 'false');
    document.body.classList.add('pm-keyboard-open');
    // 입력 칸이 키보드에 가리지 않게, 시트 안 내용을 키보드 높이만큼 더 내릴 수 있게 하고 칸을 키보드 위로 올려요.
    const scrollParent = el => { for (let n = el.parentElement; n; n = n.parentElement) { const o = getComputedStyle(n).overflowY; if ((o === 'auto' || o === 'scroll') && n.scrollHeight > n.clientHeight) return n; } return document.scrollingElement; };
    const scroller = isEditText(field) ? (field.closest('.esbody') || scrollParent(field)) : null;
    if (scroller) {
      const current = field;
      host.style.setProperty('--pm-kb-h', `${keyboard.offsetHeight}px`);
      requestAnimationFrame(() => {
        if (field !== current) return;
        const box = (current.closest('.esinput') || current).getBoundingClientRect();
        const limit = innerHeight - keyboard.offsetHeight - 16;
        if (box.bottom > limit) scroller.scrollBy({top: box.bottom - limit, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
      });
    }
  });
  document.addEventListener('focusout', event => {
    if (event.target === field) setTimeout(() => { if (document.activeElement !== field) hide(); }, 0);
  });
  keyboard.addEventListener('pointerdown', event => { if (event.target.closest('button')) event.preventDefault(); });
  keyboard.addEventListener('click', event => {
    const key = event.target.closest('[data-key]')?.dataset.key;
    if (!key || !field?.isConnected) return;
    if (key === 'search') {
      if (isEditText(field)) { field.blur(); return; }
      if (field.form) field.form.requestSubmit();
      else field.dispatchEvent(new Event('input', {bubbles:true}));
      field.blur();
      return;
    }
    if (key === 'numbers' || key === 'shift') return;
    const start = field.selectionStart ?? field.value.length;
    const end = field.selectionEnd ?? start;
    if (key === 'backspace') field.setRangeText('', Math.max(0, start - (start === end ? 1 : 0)), end, 'end');
    else field.setRangeText(key === 'space' ? ' ' : key, start, end, 'end');
    field.dispatchEvent(new Event('input', {bubbles:true}));
    field.focus();
  });
  new MutationObserver(() => { if(field && !field.isConnected) hide(); }).observe(document.getElementById('app'), {childList:true, subtree:true});
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && field) field.blur(); });
})();
