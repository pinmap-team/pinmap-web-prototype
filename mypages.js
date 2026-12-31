// 마이 하위 페이지 (mysub.js 다음에 불러와요)
// 마이에서 누르는 기능은 아래에서 올라오는 시트 대신 새 페이지로 열리고, 왼쪽 위 ← 로 마이로 돌아가요.
// 현재 위치 · 관심 키워드 · 알림 · 저장 · 위치/지도 · 저장하는 방법 · 앱 정보 · 핀맵 계정 설정

const MY_PAGES = {settingspage:'설정', homelayout:'홈 레이아웃', themeset:'화면 모드', calexport:'캘린더로 내보내기', calsettings:'캘린더', calweek:'한 주의 시작 요일', favorites:'즐겨찾기', interestset:'관심 키워드 설정', notiset:'알림 설정', saveset:'저장 설정', guide:'이용 가이드', howtopage:'저장하는 방법', appinfo:'앱 정보', faq:'자주 묻는 질문', notice:'공지사항', terms:'약관 및 정책', account:'계정 관리'};
Object.entries(MY_PAGES).forEach(([k, v]) => { PARENT_TAB[k] = 'my'; pageName[k] = v; });
const myPage = (title, body, cls = '', back = 'my') => `<div class="mypage ${cls}">${subHead(title, back)}${body}</div>`;

/* ---------- 마이 첫 화면의 공통 바로가기 ---------- */
function myQuickCards(){
  return `<div class="my-quick" role="group" aria-label="바로가기">
    <button type="button" class="myq-card" data-page="favorites"><span class="myq-ico" aria-hidden="true">${likeHeartIcon()}</span><b>즐겨찾기</b></button>
    <button type="button" class="myq-card" data-page="courses"><span class="myq-ico" aria-hidden="true">${icon('route')}</span><b>내 코스</b></button>
  </div>`;
}

// 2026-12-01: 'AI 자동 분류 기본 사용' 기능 삭제, 묶음 이름을 관심사 / 위치 및 알림 / 화면 / 계정으로(‘다시 발견’ → 직관적인 이름), 이름에서 '설정'을 빼고 오른쪽에 지금 값을 보여줘요.
const setGroup = (title, rows) => `<section class="mgroup my-section setgroup" aria-label="${title}"><h2 class="setgroup-title">${title}</h2>${rows}</section>`;
pages.settingspage = () => {
  const kw = (preferences || []).map(id => PinmapCategories.get(id)?.label).filter(Boolean);
  const kwVal = kw.length ? (kw.length > 2 ? `${kw.slice(0,2).join(', ')} 외 ${kw.length-2}개` : kw.join(', ')) : '선택 안 함';
  const place = typeof mainPlace === 'function' ? mainPlace() : '';
  const placeVal = place ? (settings.placeLabels?.[place] || place) : '설정 안 함';
  const notiOn = ['notiDeadline','notiNearby','notiReminder'].filter(k => settings[k]).length;
  const account = PM_ENV.requiresAuth ? (window.PinmapAccountIdentity?.email || '') : (settings.contactEmail || (typeof ACCOUNT_EXAMPLE !== 'undefined' ? ACCOUNT_EXAMPLE.email : ''));
  return myPage('설정', `
  ${setGroup('관심사', myRow('interests',icon('spark'),'관심 키워드', esc(kwVal)))}
  ${setGroup('위치 및 알림', myRow('placesheet',icon('pin'),'위치', esc(placeVal)) + myRow('notisettings',icon('bell'),'알림', notiOn ? `${notiOn}개 켜짐` : '모두 꺼짐'))}
  ${setGroup('화면',
    myRow('themeset',icon(document.documentElement.dataset.theme==='dark'?'moon':'sun'),'화면 모드',THEME_LABELS[window.PinmapTheme?.mode]||'기기 설정')
    + myRow('homelayout',icon('home'),'홈 레이아웃')
    + myRow('calsettings',icon('calendar'),'캘린더',settings.calendarWeekStart === 'monday' ? '월요일 시작' : '일요일 시작'))}
  ${setGroup('계정', myRow('account',icon('user'),'계정 관리', esc(account))
    + (PM_ENV.requiresAuth ? myRow('aiconsent',icon('spark'),'AI 분석 동의', window.PinmapAiConsent?.granted() ? '동의함' : '동의 안 함') : ''))}`, 'settingpage settingslist');
};
// 2026-11-27 화면 모드: 홈·마이 오른쪽 위 버튼 대신 설정 안에서 바꿔요.
const THEME_LABELS = {system:'기기 설정', light:'라이트', dark:'다크'};
pages.themeset = () => myPage('화면 모드', `<fieldset class="calendar-week-settings theme-settings" aria-describedby="theme-hint">
  <legend class="auth-sr-only">화면 모드</legend>
  <p id="theme-hint">기기 설정을 고르면 휴대폰의 라이트/다크 설정을 따라가요.</p>
  ${Object.entries(THEME_LABELS).map(([value,label])=>`<label class="calendar-week-option"><span>${label}</span><input type="radio" name="theme-mode" value="${value}" ${(window.PinmapTheme?.mode||'system')===value?'checked':''}></label>`).join('')}
</fieldset>`, 'settingpage calendar-settings-page', 'settingspage');
document.addEventListener('change', e => {
  const input = e.target.closest?.('input[name="theme-mode"]'); if (!input) return;
  window.PinmapTheme?.set(input.value);
});
actions.themeset = () => go('themeset');
actions.settingspage = () => go('settingspage');
actions.homelayout = () => go('homelayout');
pages.homelayout = () => myPage('홈 레이아웃', `
  <div class="home-widget-toolbar" aria-label="홈 레이아웃 편집">
    <button type="button" data-home-widget-edit>${icon('plus')}카드 추가</button>
    <button type="button" data-page="home">완료</button>
  </div>
  ${renderHomeLayout(true)}
`, 'home-layout-page', 'settingspage');

/* ---------- 관심 키워드 설정 (온보딩으로 가지 않고 이 페이지에서 바로 바꿔요) ---------- */
// 2026-12-05: 고르는 동안은 임시로만 바꾸고, 오른쪽 위 '저장'을 눌러야 반영돼요. 저장하면 '관심 키워드를 변경했어요.' 안내 후 들어온 곳(홈 또는 설정)으로 돌아가요.
// 누를 때 화면 전체를 다시 그리지 않고 누른 칸만 바꿔서, 해제하는 순간 칸 배경이 사라져 보이던 문제를 없앴어요. 선택된 칸의 칠 아이콘은 흰 디테일을 투명하게 비운 면 아이콘이에요.
let kwDraft = null;
const kwSaved = () => [...new Set((preferences || []).map(v => PinmapCategories.get(v)?.id).filter(Boolean))];
const kwIcon = (id, on) => on ? `<span class="pm-chip-fill kw-fill" style="--pm-chip-icon:url('img/category/${id}-chip-fill.svg')"></span>` : PinmapCategories.icon(id, false);
const kwChanged = () => { const a = kwSaved(); return !kwDraft || a.length !== kwDraft.size || a.some(id => !kwDraft.has(id)); };
pages.interestset = function(){
  if (!kwDraft) kwDraft = new Set(kwSaved());
  const opts = PinmapCategories.all.map(c=>({id:c.id,short:c.label}));
  const back = screenReturns.back('interestset');
  const head = subHead('관심 키워드', back).replace(/<\/div>$/, `<button type="button" class="kwsave" data-kwsave ${kwChanged() ? '' : 'disabled'}>저장</button></div>`);
  return `<div class="mypage kwpage">${head}
    <p class="muted mpdesc kwdesc">고른 키워드에 맞는 저장 콘텐츠를 홈에서 먼저 보여드려요.\n아무것도 고르지 않으면 최근 저장한 순서로 보여드려요.</p>
    <div class="kwgrid" role="group" aria-label="관심 키워드">${opts.map(o => { const on = kwDraft.has(o.id);
      return `<button class="kwopt ${on ? 'on' : ''}" data-kw="${o.id}" role="checkbox" aria-checked="${on}"><span class="kwico" aria-hidden="true">${kwIcon(o.id, on)}</span><span>${o.short}</span></button>`; }).join('')}</div>
</div>`;
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-kw]'); if (!b || page !== 'interestset') return;
  if (!kwDraft) kwDraft = new Set(kwSaved());
  const id = b.dataset.kw, on = !kwDraft.has(id);
  on ? kwDraft.add(id) : kwDraft.delete(id);
  b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on));
  b.querySelector('.kwico').innerHTML = kwIcon(id, on);
  const save = document.querySelector('[data-kwsave]'); if (save) save.disabled = !kwChanged();
});
document.addEventListener('click', e => {
  if (!e.target.closest('[data-kwsave]') || page !== 'interestset' || !kwDraft) return;
  preferences = [...kwDraft]; kwDraft = null;
  homeViewIds = null; afterChange();
  go(screenReturns.back('interestset'));
  toast('관심 키워드를 변경했어요.');
});
// 저장하지 않고 나가면 고르던 내용은 버려요.
document.addEventListener('click', e => { if (page === 'interestset' && e.target.closest('.subback')) kwDraft = null; }, true);
actions.interests = () => { kwDraft = null; go('interestset'); };

/* ---------- 알림 · 저장 · 위치/지도 설정 ---------- */
function pageFromModal(fn){ // my.js의 시트 내용을 그대로 페이지에 넣어요
  const realModal = modal; let html = '';
  modal = (t, body) => { html = body; };
  try { fn(); } finally { modal = realModal; }
  return html;
}
pages.notiset = () => myPage('알림', pageFromModal(notiSettings), 'settingpage', 'settingspage');
// 2026-11-23 캘린더 설정: 내보내기와 시작 요일을 한곳에서 들어가요.
pages.calsettings = () => myPage('캘린더', `<section class="mgroup my-section calset-list" aria-label="캘린더">
  ${myRow('calexport', icon('share'), '캘린더로 내보내기', typeof calExportList === 'function' ? `마감 ${calExportList().length}개` : '')}
  ${myRow('calweek', icon('calendar'), '한 주의 시작 요일', settings.calendarWeekStart === 'monday' ? '월요일' : '일요일')}
</section>`, 'settingpage calset-page', 'settingspage');
pages.calweek = () => myPage('한 주의 시작 요일', `<fieldset class="calendar-week-settings" aria-describedby="calendar-week-hint">
  <legend class="auth-sr-only">한 주의 시작 요일</legend>
  <p id="calendar-week-hint">홈의 주간 일정과 캘린더에 함께 적용돼요.</p>
  <div class="cal-glass-options cal-week-options">
    ${[['sunday','일요일 시작'],['monday','월요일 시작']].map(([value,label])=>`<label class="calendar-week-option"><span>${label}</span><input class="auth-sr-only" type="radio" name="calendar-week-start" value="${value}" ${(settings.calendarWeekStart||'sunday')===value?'checked':''}><span class="calweek-radio" aria-hidden="true"></span></label>`).join('')}
  </div>
</fieldset>`, 'settingpage calendar-settings-page', 'calsettings');
let calendarWeekSaving=false;
document.addEventListener('change',async event=>{
  const input=event.target.closest('input[name="calendar-week-start"]');
  if(!input||calendarWeekSaving||!['sunday','monday'].includes(input.value))return;
  const previous=settings.calendarWeekStart==='monday'?'monday':'sunday';
  if(input.value===previous)return;
  const owner=window.PinmapAccountState?.userId;
  settings.calendarWeekStart=input.value;
  calendarWeekSaving=true;
  const group=input.closest('fieldset');
  group.setAttribute('aria-busy','true');
  group.querySelectorAll('input').forEach(node=>{node.disabled=true;});
  const saved=await persist();
  calendarWeekSaving=false;
  if(!saved&&owner===window.PinmapAccountState?.userId&&settings.calendarWeekStart===input.value)settings.calendarWeekStart=previous;
  if(page!=='calweek')return;
  const restoreFocus=document.activeElement===document.body;
  render();
  if(restoreFocus)document.querySelector('input[name="calendar-week-start"]:checked')?.focus({preventScroll:true});
});
Object.assign(actions, {
  notisheet: () => go('notiset'),
  notisettings: () => go('notiset'),
  calsettings: () => go('calsettings'),
  calweek: () => go('calweek'),
  appinfo: () => go('appinfo'),
  account: () => go('account'),
  guide: () => go('guide'),
  howto: () => go('howtopage')
});
// 마이의 '현재 위치' 줄은 페이지로 (홈 상단의 위치 버튼은 지금처럼 시트)
document.addEventListener('click', e => {
  const b = e.target.closest('.mgroup [data-action="placesheet"]');
  if (b && page === 'my') { e.stopImmediatePropagation(); go('myaddresses'); }
}, true);

/* ---------- 즐겨찾기 ---------- */
let favSel = null, favRemoving = false;
const favExpanded={post:false,place:false};
const favoriteItems = () => [
  ...items.filter(item=>item.favorite).map(item=>({
    id:`post:${item.backendId??item.id}`,backendId:item.backendId??String(item.id),kind:'post',
    sourceId:item.id,sourceItem:item,title:item.title,desc:item.desc,memo:item.memo,
    category:item.category,type:item.type,savedAt:item.savedAt,ago:item.ago,favorite:true,
    onFavoriteChange(value){item.favorite=value;}
  })),
  ...PinmapPlaces.favorites(items).map(place=>({...place,kind:'place'}))
];
function favSyncSelection(){
  if (!favSel) return;
  const list=favoriteItems(), count=favSel.size;
  const label=document.querySelector('.fav-selcount');
  if(label)label.textContent=count ? `${count}개 선택` : '';
  const all=document.querySelector('.fav-selall');
  if(all)all.textContent=list.length&&list.every(item=>favSel.has(item.id))?'선택 해제':'전체 선택';
  const remove=document.querySelector('.fav-remove');
  if(remove)remove.disabled=!count||favRemoving;
}
pages.favorites = () => {
  const list = favoriteItems();
  if(!list.length)favSel=null;
  else if(favSel)favSel=new Set([...favSel].filter(id=>list.some(item=>item.id===id)));
  const count=favSel?.size||0;
  const row = x => {
    const isPlace=x.kind==='place';
    const description = x.desc || x.memo || '';
    const on=favSel?.has(x.id);
    const placePhoto=isPlace?(x.unlocated?libPhoto(x.sourceItem):x.photo||libPhoto(x.sourceItem)):'';
    const thumb=isPlace?(placePhoto?`<img src="${esc(placePhoto)}" alt="" loading="lazy">`:icon('pin')):libThumb(x.sourceItem);
    const address=isPlace&&x.address?`<span class="lm-drawn-place-address">${esc(x.address)}</span>`:'';
    return `<article class="lm-drawn-place-row fav-row${on?' on':''}" ${favSel?'':`data-detail="${esc(x.sourceId)}"`} data-favitem="${esc(x.id)}" data-fav-kind="${x.kind}" ${isPlace&&!x.unlocated?`data-fav-place-index="${x.locationIndex}"`:''}>
      <span class="lm-drawn-place-photo${isPlace&&!placePhoto?' fav-unlocated-thumb':''}">${thumb}</span>
      <span class="lm-drawn-place-copy"><button type="button" class="lm-drawn-place-main fav-main" ${favSel?`role="checkbox" aria-checked="${!!on}"`:''} aria-label="${esc(x.title)} ${isPlace?'장소':'게시물'}${favSel?' 선택':' 상세 보기'}"><span class="lm-drawn-place-heading"><strong>${esc(x.title)}</strong></span>${address}${description?`<span class="lm-drawn-place-description">${esc(description)}</span>`:''}</button></span>
      ${favSel?`<span class="fav-choice" aria-hidden="true">${icon('check')}</span>`:`<button type="button" class="lm-carousel-heart lm-heart-motion t-like is-active fav-star" data-fav-toggle="${esc(x.id)}" data-liked="true" aria-pressed="true" aria-label="${esc(x.title)} 즐겨찾기 해제"><span class="lm-heart-glyph t-like-icon">${likeHeartIcon()}</span></button>`}
    </article>`;
  };
  // 2026-11-30 사용자 요청: 보이는 방식은 원래대로(콘텐츠·장소 두 묶음, 3개씩 + 더보기). 왼쪽 위 정렬 메뉴와 '내가 정한 순서'의 끌어서 순서 바꾸기는 각 묶음 안에서 동작해요.
  const posts=favSorted(list.filter(entry=>entry.kind==='post')),places=favSorted(list.filter(entry=>entry.kind==='place'));
  const canDrag=!favSel&&favSortKey()==='custom';
  const selectButton=`<button type="button" class="cf-textbtn" data-action="${favSel?'favselectoff':'favselect'}">${favSel?'취소':'선택'}</button>`;
  const sortSelect=`<label class="libsort"><span class="sr">즐겨찾기 정렬</span><select data-favsort aria-label="즐겨찾기 정렬">${Object.entries(FAV_SORTS).map(([k,v])=>`<option value="${k}" ${favSortKey()===k?'selected':''}>${v}</option>`).join('')}</select>${icon('chevron')}</label>`;
  const rowWithHandle=(x,many)=>{const html=row(x);return canDrag&&many?html.replace(/<\/article>$/,`<button type="button" class="fav-drag" data-fav-drag="${esc(x.id)}" aria-label="${esc(x.title)} 순서 바꾸기" title="끌어서 순서 바꾸기, 방향키 위/아래로 이동">${icon('drag')}</button></article>`):html;};
  const group=(entries,kind,label)=>{if(!entries.length)return '';const visible=favExpanded[kind]?entries:entries.slice(0,3);
    return `<section class="fav-group"><div class="fav-group-head"><h2 class="fav-group-title">${label}</h2></div><div class="fav-group-list" data-fav-list="">${visible.map(x=>rowWithHandle(x,visible.length>1)).join('')}</div>${entries.length>3?`<button type="button" class="fav-more" data-fav-more="${kind}" aria-expanded="${favExpanded[kind]}">${favExpanded[kind]?'접기':'더보기'}</button>`:''}</section>`;};
  return myPage('즐겨찾기', list.length
    ? `<div class="fav-toolbar">${sortSelect}${selectButton}</div><div class="fav-items">${group(posts,'post','콘텐츠')}${group(places,'place','장소')}</div>
      ${favSel?`<div class="cf-selbar" role="toolbar" aria-label="선택한 즐겨찾기"><button type="button" class="cf-selall fav-selall" data-action="favselall">${list.every(item=>favSel.has(item.id))?'선택 해제':'전체 선택'}</button><span class="cf-selcount fav-selcount" aria-live="polite">${count?`${count}개 선택`:''}</span><button type="button" class="cf-seldel fav-remove" data-action="favremove" ${count&&!favRemoving?'':'disabled'}>${likeHeartIcon()}즐겨찾기 해제</button></div>`:''}`
    : `<div class="empty fav-empty">${likeHeartIcon()}<h3>아직 즐겨찾기한 콘텐츠나 장소가 없어요</h3><p class="muted">콘텐츠 상세나 지도에서 별을 누르면 여기에 모여요.</p><button type="button" class="fav-go" data-page="map">지도로 가기</button></div>`, `favpage${favSel?' cf-selecting':''}`, screenReturns.back('favorites'));
};
/* ---------- 즐겨찾기 정렬·분류·끌어서 순서 바꾸기 ---------- */
// 2026-11-30: 컬렉션 정렬과 같은 이름·같은 메뉴(흰 박스 없이 글자만, 누르면 박스가 펼쳐짐).
const FAV_SORTS={custom:'내가 정한 순서',recent:'최근 담은 순',oldest:'오래 담은 순',name:'이름 오름차순','name-desc':'이름 내림차순'};
const favSortKey=()=>Object.hasOwn(FAV_SORTS,settings.favSort)?settings.favSort:'custom';
const favTime=x=>savedTimestamp(x.sourceItem||x);
function favSorted(list){
  const key=favSortKey();
  if(key==='name'||key==='name-desc')return [...list].sort((a,b)=>String(a.title).localeCompare(String(b.title),'ko',{numeric:true})*(key==='name-desc'?-1:1));
  if(key==='recent'||key==='oldest')return [...list].sort((a,b)=>cfCompareSavedTime(favTime(a),favTime(b),key==='oldest'));
  const order=new Map((settings.favOrder||[]).map((id,i)=>[id,i]));
  // 아직 순서를 정하지 않은 새 즐겨찾기는 맨 위(최근 저장 순), 그다음 내가 정한 순서
  return [...list].sort((a,b)=>{const ia=order.has(a.id)?order.get(a.id):-1,ib=order.has(b.id)?order.get(b.id):-1;return ia===ib?cfCompareSavedTime(favTime(a),favTime(b),false):ia-ib;});
}
function favSaveOrder(visibleIds){
  const all=favSorted(favoriteItems()).map(x=>x.id),set=new Set(visibleIds);let k=0;
  settings.favOrder=all.map(id=>set.has(id)?visibleIds[k++]:id).slice(0,500);
  afterChange();
}
document.addEventListener('change',event=>{
  const select=event.target.closest?.('select[data-favsort]');if(!select||!Object.hasOwn(FAV_SORTS,select.value))return;
  if(select.value==='custom'&&!(settings.favOrder||[]).length)settings.favOrder=favSorted(favoriteItems()).map(x=>x.id);
  settings.favSort=select.value;afterChange();render();
  requestAnimationFrame(()=>document.querySelector('[data-favsort]')?.parentElement.querySelector('button')?.focus());
});
let favDrag=null;
document.addEventListener('pointerdown',event=>{
  const handle=event.target.closest('[data-fav-drag]');if(!handle||page!=='favorites')return;
  const rowEl=handle.closest('.fav-row'),listEl=rowEl?.parentElement;if(!rowEl||!listEl)return;
  event.preventDefault();handle.setPointerCapture?.(event.pointerId);
  const rows=[...listEl.children],rects=rows.map(r=>r.getBoundingClientRect());
  favDrag={handle,rowEl,listEl,startY:event.clientY,rows,rects,from:rows.indexOf(rowEl),to:rows.indexOf(rowEl),moved:false};
  rowEl.classList.add('is-dragging');listEl.classList.add('is-dragging');
});
document.addEventListener('pointermove',event=>{
  if(!favDrag)return;
  const d=favDrag,dy=event.clientY-d.startY;if(Math.abs(dy)>3)d.moved=true;
  d.rowEl.style.transform=`translateY(${dy}px)`;
  const h=d.rects[d.from].height+(d.rects[1]?d.rects[1].top-d.rects[0].bottom:0);
  const center=d.rects[d.from].top+d.rects[d.from].height/2+dy;
  let to=d.rects.findIndex(r=>center<r.top+r.height/2);if(to<0)to=d.rects.length-1;else if(to>d.from)to-=1;
  d.to=Math.max(0,Math.min(d.rows.length-1,to));
  d.rows.forEach((r,i)=>{if(r===d.rowEl)return;let shift=0;if(d.from<d.to&&i>d.from&&i<=d.to)shift=-h;if(d.from>d.to&&i<d.from&&i>=d.to)shift=h;r.style.transform=shift?`translateY(${shift}px)`:'';});
});
const favDragEnd=()=>{
  if(!favDrag)return;const d=favDrag;favDrag=null;
  d.rows.forEach(r=>{r.style.transform='';});d.rowEl.classList.remove('is-dragging');d.listEl.classList.remove('is-dragging');
  if(d.moved&&d.from!==d.to){const ids=d.rows.map(r=>r.dataset.favitem);const [m]=ids.splice(d.from,1);ids.splice(d.to,0,m);favSaveOrder(ids);render();
    requestAnimationFrame(()=>document.querySelector(`[data-fav-drag="${CSS.escape(m)}"]`)?.focus({preventScroll:true}));toast('순서를 바꿨어요.');}
};
document.addEventListener('pointerup',favDragEnd);document.addEventListener('pointercancel',favDragEnd);
document.addEventListener('click',event=>{if(event.target.closest('[data-fav-drag]')){event.stopPropagation();event.preventDefault();}},true);
document.addEventListener('keydown',event=>{
  const handle=event.target.closest?.('[data-fav-drag]');if(!handle||!['ArrowUp','ArrowDown'].includes(event.key))return;
  event.preventDefault();const ids=[...handle.closest('[data-fav-list]').children].map(r=>r.dataset.favitem);const i=ids.indexOf(handle.dataset.favDrag),j=i+(event.key==='ArrowUp'?-1:1);
  if(j<0||j>=ids.length)return;[ids[i],ids[j]]=[ids[j],ids[i]];favSaveOrder(ids);render();
  requestAnimationFrame(()=>document.querySelector(`[data-fav-drag="${CSS.escape(handle.dataset.favDrag)}"]`)?.focus({preventScroll:true}));
});
actions.favselect=()=>{favSel=new Set();render();};
actions.favselectoff=()=>{favSel=null;render();};
actions.favselall=()=>{
  if(!favSel||favRemoving)return;
  const list=favoriteItems(), all=list.every(item=>favSel.has(item.id));
  list.forEach(item=>all?favSel.delete(item.id):favSel.add(item.id));
  render();
};
actions.favremove=async()=>{
  if(!favSel?.size||favRemoving)return;
  const selected=favoriteItems().filter(item=>favSel.has(item.id));
  favRemoving=true;favSyncSelection();
  try{
    const count=await PinmapFavorites.removeMany(selected);
    favSel=null;render();toast(`${count}개를 즐겨찾기에서 뺐어요.`);
  }catch(error){toast(error.message||'즐겨찾기에서 빼지 못했어요.');}
  finally{favRemoving=false;favSyncSelection();}
};
document.addEventListener('click',event=>{
  if(page!=='favorites')return;
  const more=event.target.closest('[data-fav-more]');
  if(more){
    event.stopPropagation();
    const kind=more.dataset.favMore;
    if(kind!=='post'&&kind!=='place')return;
    favExpanded[kind]=!favExpanded[kind];render();
    document.querySelector(`[data-fav-more="${kind}"]`)?.focus({preventScroll:true});
    return;
  }
  const star=event.target.closest('[data-fav-toggle]');
  if(star&&!favSel){
    event.stopPropagation();
    const item=favoriteItems().find(entry=>entry.id===star.dataset.favToggle);
    if(item&&PinmapFavorites.toggle(item)!==null){render();toast('즐겨찾기에서 뺐어요.');}
    return;
  }
  const card=event.target.closest('[data-favitem]');
  if(card&&!favSel){window.pmDetailPlace=card.dataset.favKind==='place'&&card.dataset.favPlaceIndex!=null?{id:Number(card.dataset.detail),index:Number(card.dataset.favPlaceIndex)}:null;return;}
  if(!favSel)return;
  if(card){
    event.stopPropagation();
    if(favRemoving)return;
    const id=card.dataset.favitem;
    favSel.has(id)?favSel.delete(id):favSel.add(id);
    card.classList.toggle('on',favSel.has(id));
    card.querySelector('.fav-main')?.setAttribute('aria-checked',String(favSel.has(id)));
    favSyncSelection();
  }else if(event.target.closest('[data-page]'))favSel=null;
},true);
pages.appinfo = () => myPage('앱 정보', `<div class="mycard settings">
    <div class="setrow"><div><b>핀맵</b><small>저장을 다시, 일상으로</small></div></div>
    <div class="setrow"><div><b>이용 환경</b><small>로그인 서비스</small></div></div>
    <div class="setrow"><div><b>데이터 보관</b><small>저장한 콘텐츠와 설정은 로그인한 계정에서 다시 볼 수 있어요.</small></div></div>
  </div>`, 'settingpage');

/* ---------- 자주 묻는 질문 · 공지사항 · 약관 및 정책 (2026-11-03, 마이 하단 도움말) ---------- */
const infoRows = rows => `<div class="mycard settings">${rows.map(([t, d]) => `<div class="setrow"><div><b>${t}</b><small>${d}</small></div></div>`).join('')}</div>`;
const faqRows = [
  ['SNS 콘텐츠는 어떻게 저장하나요?', '홈 추가 메뉴에서 Instagram 링크, 저장 ZIP, 캡처 이미지를 선택해 주세요.'],
  ['저장한 콘텐츠는 어디에서 다시 보나요?', '홈에서 주변 저장 장소와 최근 저장을,<br>컬렉션에서 전체 목록을 볼 수 있어요.'],
  ['원본 게시물이 삭제되면 어떻게 되나요?', '원본 링크가 열리지 않을 수 있어요. 핀맵에 저장된 장소 정보와 내 메모는 남지만, 원본 삭제 여부를 자동으로 확인하지는 않아요.'],
  ['위치 권한은 어디에서 바꾸나요?', '브라우저의 사이트 설정에서 위치 권한을 바꿀 수 있어요.']
];
let faqOpen = 0;
let faqMoveId = 0;
const faqBox = (root, item) => {
  const rootRect = root.getBoundingClientRect(), itemRect = item.getBoundingClientRect();
  const scale = rootRect.width / root.offsetWidth || 1;
  return {y:(itemRect.top-rootRect.top)/scale,h:itemRect.height/scale};
};
const faqSetPanel = (panel, box, opacity) => {
  panel.style.transform = `translateY(${box.y}px)`;
  panel.style.height = `${box.h}px`;
  panel.style.opacity = String(opacity);
};
function faqInit(root){
  if (!root || !root.isConnected) return;
  const items = [...root.querySelectorAll('.faq-item')];
  if (faqOpen !== null) faqSetPanel(root.querySelector('.faq-slide'),faqBox(root,items[faqOpen]),1);
  root.dataset.ready = 'true';
}
function faqChoose(root, index){
  const items = [...root.querySelectorAll('.faq-item')], answers = items.map(item => item.querySelector('.faq-answer'));
  const panel = root.querySelector('.faq-slide'), next = faqOpen === index ? null : index;
  const rootRect = root.getBoundingClientRect(), scale = rootRect.width / root.offsetWidth || 1;
  const panelRect = panel.getBoundingClientRect();
  const fromPanel = {y:(panelRect.top-rootRect.top)/scale,h:panelRect.height/scale};
  const fromOpacity = Number(getComputedStyle(panel).opacity);
  const fromHeights = answers.map(answer => answer.hidden ? 0 : answer.getBoundingClientRect().height / scale);
  const moveId = ++faqMoveId;
  panel.getAnimations().forEach(animation => animation.cancel());
  answers.forEach(answer => {
    answer.getAnimations().forEach(animation => animation.cancel());
    answer.querySelector('.faq-text').getAnimations().forEach(animation => animation.cancel());
  });
  answers.forEach((answer,i) => {answer.hidden = false; answer.style.height = `${fromHeights[i]}px`;});
  items.forEach((item,i) => item.querySelector('.faq-trigger').setAttribute('aria-expanded',String(i === next)));
  const toHeights = answers.map((answer,i) => i === next ? answer.scrollHeight : 0);
  answers.forEach((answer,i) => {answer.style.height = `${toHeights[i]}px`;});
  const toPanel = faqBox(root,items[next ?? index]);
  answers.forEach((answer,i) => {answer.style.height = `${fromHeights[i]}px`;});
  faqSetPanel(panel,fromPanel,fromOpacity);
  root.offsetHeight;
  faqOpen = next;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const settle = () => {
    if (moveId !== faqMoveId) return;
    answers.forEach((answer,i) => {answer.hidden = i !== next; answer.style.height = '';});
    faqSetPanel(panel,toPanel,next === null ? 0 : 1);
  };
  if (reduced) {settle();return;}
  const timing = {duration:300,easing:'cubic-bezier(.64,0,.2,1)',fill:'both'};
  const motions = answers.map((answer,i) => {
    answer.style.height = `${toHeights[i]}px`;
    return answer.animate([{height:`${fromHeights[i]}px`},{height:`${toHeights[i]}px`}],timing);
  });
  faqSetPanel(panel,toPanel,next === null ? 0 : 1);
  motions.push(panel.animate([
    {transform:`translateY(${fromPanel.y}px)`,height:`${fromPanel.h}px`,opacity:fromOpacity},
    {transform:`translateY(${toPanel.y}px)`,height:`${toPanel.h}px`,opacity:next === null ? 0 : 1}
  ],timing));
  if (next !== null) answers[next].querySelector('.faq-text').animate([
    {opacity:0,transform:'translateY(6px)',filter:'blur(3px)'},
    {opacity:1,transform:'translateY(0)',filter:'blur(0)'}
  ],{duration:210,delay:90,easing:'cubic-bezier(.23,1,.32,1)',fill:'backwards'});
  Promise.all(motions.map(motion => motion.finished.catch(() => {}))).then(settle);
}
pages.faq = () => {
  requestAnimationFrame(() => faqInit(document.querySelector('.faq-panel-card')));
  return myPage('자주 묻는 질문', `<section class="faq-panel-card" aria-label="자주 묻는 질문">
    <span class="faq-slide" aria-hidden="true"></span>
    ${faqRows.map(([question, answer],i) => `<div class="faq-item">
      <h2><button type="button" class="faq-trigger" id="faq-question-${i}" aria-controls="faq-answer-${i}" aria-expanded="${i === faqOpen}"><span>${question}</span><svg class="faq-chevron" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg></button></h2>
      <div class="faq-answer" id="faq-answer-${i}" role="region" aria-labelledby="faq-question-${i}" ${i === faqOpen ? '' : 'hidden'}><p class="faq-text">${answer}</p></div>
    </div>`).join('')}
  </section>`, 'settingpage faqpage');
};
document.addEventListener('click', event => {
  const button = event.target.closest('.faq-trigger'), root = button?.closest('.faq-panel-card');
  if (!root) return;
  faqChoose(root,[...root.querySelectorAll('.faq-trigger')].indexOf(button));
});
document.addEventListener('keydown', event => {
  const button = event.target.closest?.('.faq-trigger'), root = button?.closest('.faq-panel-card');
  if (!root || !['ArrowUp','ArrowDown','Home','End'].includes(event.key)) return;
  event.preventDefault();
  const buttons = [...root.querySelectorAll('.faq-trigger')], index = buttons.indexOf(button);
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
  buttons[next].focus();
});
window.addEventListener('resize', () => faqInit(document.querySelector('.faq-panel-card')));
pages.notice = () => myPage('공지사항', infoRows([
  ['콘텐츠 추가 안내', 'Instagram 게시물/릴스 링크, 저장 게시물 ZIP 또는 캡처 이미지를 추가할 수 있어요.'],
  window.PinmapNative?.platform === 'ios' ? ['공유로 저장하기 안내', 'Instagram 게시물의 공유 메뉴에서 핀맵을 선택하면 링크를 바로 저장할 수 있어요.'] : ['웹 공유받기 안내', '현재 웹에서는 다른 앱의 공유 메뉴에서 핀맵으로 바로 저장할 수 없어요. Instagram 링크를 복사해 추가창에 붙여넣거나 캡처 화면으로 추가해 주세요.']
]), 'settingpage');
pages.terms = () => myPage('약관 및 정책', `<div class="mycard settings policy-list">
  <a class="setrow" href="terms.html" target="_top"><div><b>서비스 이용약관</b><small>${window.PinmapNative?.platform === 'ios' ? '계정, 콘텐츠 분석, 무료 이용 한도의 이용 조건이에요.' : '계정, 콘텐츠 분석, 월간 이용권의 이용 조건이에요.'}</small></div></a>
  <a class="setrow" href="privacy.html" target="_top"><div><b>개인정보 처리방침</b><small>계정, 콘텐츠, 구독 정보의 처리와 삭제 안내예요.</small></div></a>
  <a class="setrow" href="refunds.html" target="_top"><div><b>환불 및 해지 정책</b><small>구독 해지와 Paddle 환불 요청 방법을 확인해요.</small></div></a>
  <a class="setrow" href="plans.html" target="_top"><div><b>서비스, 요금제 및 문의</b><small>월 5,000원, 매월 분석 300개와 문의처를 확인해요.</small></div></a>
  <a class="setrow" href="support.html" target="_top"><div><b>고객지원</b><small>자주 겪는 문제와 문의 이메일을 확인해요.</small></div></a>
</div>${infoRows([
  ['위치기반서비스 안내', '현재 위치의 처리와 권한 설정은 개인정보 처리방침에서 확인할 수 있어요.'],
  ['오픈소스 라이선스', '지도 표시에 Leaflet을 사용해요.']
])}`, 'settingpage');
Object.assign(actions, { faq: () => go('faq'), notice: () => go('notice'), terms: () => go('terms') });
/* 2026-12-01 약관·정책은 다른 페이지로 나가지 않고 핸드폰 화면을 거의 채우는 팝업으로 열어요.
   같은 주소의 HTML을 불러와 본문(main)만 보여주고, 불러오지 못하면 원래처럼 페이지로 이동해요. */
const LEGAL_PAGES = ['terms.html','terms-ios.html','privacy.html','refunds.html','plans.html','support.html'];
async function loadLegalPage(href){
  if (href === 'terms.html' && window.PinmapNative?.platform === 'ios') href = 'terms-ios.html';
  const res = await fetch(href, {cache:'no-cache'});
  if (!res.ok) throw new Error('legal fetch');
  const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
  const main = doc.querySelector('main');
  if (!main) throw new Error('legal main');
  main.querySelectorAll('.legal-brand,.legal-nav,script,link,style').forEach(n => n.remove());
  const h1 = main.querySelector('h1'); const title = h1 ? h1.textContent.trim() : (doc.title || '').split('·')[0].trim();
  if (h1) h1.remove();
  main.querySelectorAll('a[href]').forEach(a => { const h = a.getAttribute('href'); if (!LEGAL_PAGES.includes(h)) { a.target = '_blank'; a.rel = 'noopener'; } });
  return {title, html:main.innerHTML};
}
async function openLegalPop(href){
  const {title, html} = await loadLegalPage(href);
  modal(esc(title), `<div class="legalpop-body">${html}</div>`);
  const d = $('#sheet');
  d.classList.add('legalpop');
  d.setAttribute('aria-label', title);
  d.querySelector('.legalpop-body').scrollTop = 0;
  d.addEventListener('close', () => { d.classList.remove('legalpop'); d.removeAttribute('aria-label'); }, {once:true});
}
document.addEventListener('click', e => {
  const a = e.target.closest?.('.policy-list a.setrow[href], #sheet.legalpop .legalpop-body a[href]');
  if (!a) return;
  const href = a.getAttribute('href');
  if (!LEGAL_PAGES.includes(href)) return;
  e.preventDefault();
  openLegalPop(href).catch(() => { window.top.location.href = href; });
});

/* ---------- 이용 가이드 ---------- */
pages.guide = () => myPage('이용 가이드', `<p class="muted mpdesc">핀맵 사용 방법을 언제든 다시 확인해 보세요.</p>
  <section class="mgroup" aria-label="다시 보기 안내">
    ${myRow('howto','📲','저장하는 방법 다시 보기')}${myRow('intro','👋','앱 소개 다시 보기')}
  </section>`);

/* ---------- 저장하는 방법 (온보딩 2번째 화면 내용만 · 다음 단계로 넘어가지 않아요) ---------- */
pages.howtopage = function(){
  const keep = onboardStep; onboardStep = 1;
  const html = onboardScreen().replace(/<div class="ob-actions">[\s\S]*?<\/div>\s*$/, '')
    // 제목은 '저장하는 방법 다시 보기', 온보딩 제목은 그 아래 서브 문구로
    .replace(/<h1 class="ob-title"[^>]*>[\s\S]*?<\/h1>/, '<p class="ob-desc howtosub">마음에 드는 콘텐츠를 발견했다면?</p>');
  onboardStep = keep;
  return myPage('저장하는 방법 다시 보기', `<div class="ob-screen step2 howtobody">${html}
    <div class="ob-actions howto-nav"><button type="button" class="howto-prev" data-howto="prev" disabled>이전</button><button type="button" class="filled ob-next howto-next" data-howto="next">다음</button></div></div>`, 'howtopage', 'guide');
};

// 2026-12-05: 저장하는 방법 다시 보기는 자동으로 넘어가지 않고 아래 '이전'·'다음'으로 1~4단계를 넘겨요. 4단계의 '완료'는 이용 가이드로 돌아가요.
document.addEventListener('click', e => {
  const btn = e.target.closest?.('[data-howto]'); if (!btn) return;
  const body = btn.closest('.howtobody'), demo = body?.querySelector('.ob-demo'); if (!demo) return;
  const cur = Number(demo.dataset.stage) || 1, last = OB_DEMO.length;
  if (btn.dataset.howto === 'next' && cur >= last) { go('guide'); return; }
  const next = Math.max(1, Math.min(last, cur + (btn.dataset.howto === 'next' ? 1 : -1)));
  obDemoStep(demo, next);
  body.querySelector('.howto-prev').disabled = next === 1;
  body.querySelector('.howto-next').textContent = next === last ? '완료' : '다음';
});

/* ---------- 프로필: 사진/이름 직접 편집 ---------- */
/* ---------- 계정 관리 (2026-11-10): 프로필 · 개인정보(연락처, 생년월일) 보기, 맨 아래 로그아웃 | 회원 탈퇴 ---------- */
// 사진 · 이름은 마이 프로필 카드에서 바로 바꿔요. 연락처 · 생년월일은 프로토타입 예시 값이에요.
const ACCOUNT_EXAMPLE = {email:'seoyeon@example.com', phone:'010-0000-0000', birth:'2002년 3월 14일'};
// 2026-11-30: 마이 프로필에서 들어오면 뒤로 가기는 마이, 설정 > 계정 관리에서 들어오면 설정으로.
// 2026-12-01 사용자 요청: 계정 관리 레이아웃 다듬기 — 가운데 정렬 프로필 카드 + 한 줄씩 나눈 개인정보 카드.
pages.account = () => myPage('계정 관리', `<section class="account-hero account-card" aria-label="프로필"><span class="account-avatar">${avatarHtml()}</span><b class="account-name">${esc(settings.nickname || '이름 설정')}</b><small>핀맵 프로필</small><button type="button" class="myv2-pill account-hero-edit" data-page="profile">프로필 편집</button></section>
  <h2 class="account-sub">개인정보</h2>
  <dl class="account-card account-info">
    <div><dt>이메일</dt><dd>${esc(PM_ENV.requiresAuth ? (window.PinmapAccountIdentity?.email || '확인 중') : (settings.contactEmail || ACCOUNT_EXAMPLE.email))}</dd></div>
    <div><dt>연락처</dt><dd>${esc(PM_ENV.requiresAuth ? (settings.contactPhone || '등록된 정보 없음') : (settings.contactPhone || ACCOUNT_EXAMPLE.phone))}</dd></div>
    <div><dt>생년월일</dt><dd>${esc(PM_ENV.requiresAuth ? (settings.birth || '등록된 정보 없음') : (settings.birth || ACCOUNT_EXAMPLE.birth))}</dd></div>
  </dl>
  ${PM_ENV.requiresAuth ? '' : '<p class="account-note">프로토타입 예시 정보예요.</p>'}
  <nav class="account-exit" aria-label="로그아웃 및 회원 탈퇴">
    <button type="button" data-action="logoutask">로그아웃</button><span aria-hidden="true">|</span><button type="button" data-action="leaveask">회원 탈퇴</button>
  </nav>`, 'accountpage', screenReturns.back('account'));
/* ---------- 항목별 초기화: 저장 콘텐츠와 코스는 보존 ---------- */
const RESET_OPTIONS = {
  keywords: {label:'키워드 초기화', description:'선택한 관심 키워드만 해제해요. 저장한 카테고리와 콘텐츠는 유지돼요.'},
  notifications: {label:'알림 설정 초기화', description:'앱 안 마감/주변/리마인드 알림을 꺼요.'},
};
// '저장 설정 초기화' → '저장 설정을 초기화했어요.' (받침에 따라 을/를)
function resetDoneText(label){ const base = label.replace(/\s*초기화$/, ''), c = base.charCodeAt(base.length - 1) - 0xAC00; return `${base}${c >= 0 && c % 28 ? '을' : '를'} 초기화했어요.`; }
function resetEntry(key){
  const option=RESET_OPTIONS[key];
  return `<section class="setting-reset" aria-label="${option.label}"><button type="button" data-action="resetask-${key}">${option.label}</button></section>`;
}
function partialResetState(key, currentSettings, currentPreferences){
  const next = {settings:{...currentSettings}, preferences:[...currentPreferences]};
  switch (key) {
    case 'keywords': next.preferences = []; break;
    case 'notifications': Object.assign(next.settings, {push:false, notiDeadline:false, notiNearby:false, notiReminder:false}); break;
    default: throw new Error('알 수 없는 초기화 항목');
  }
  return next;
}
async function applyPartialReset(key){
  if (!Object.hasOwn(RESET_OPTIONS, key)) return;
  const next = partialResetState(key, settings, preferences);
  if(PM_ENV.requiresAuth){
    const before={settings,preferences};settings=next.settings;preferences=next.preferences;
    if(!await persist()){settings=before.settings;preferences=before.preferences;return;}
  }else{
    try {localStorage.setItem(STORAGE,JSON.stringify({items,preferences:next.preferences,onboardDone,settings:next.settings}));}
    catch {toast('변경 내용을 저장하지 못해서 초기화하지 않았어요. 다시 시도해 주세요.');return;}
  }
  settings = next.settings; preferences = next.preferences;
  if (key === 'keywords') homeViewIds = null;
  $('#sheet').close(); render(); toast(resetDoneText(RESET_OPTIONS[key].label));
}
Object.entries(RESET_OPTIONS).forEach(([key, option]) => {
  actions[`resetask-${key}`] = () => confirmPop(`${option.label}를 진행할까요?`, option.description, `resetdo-${key}`, '초기화', '취소');
  actions[`resetdo-${key}`] = () => applyPartialReset(key);
});

// 확인(회색 · 왼쪽) / 유지하기(검정 · 오른쪽)
function confirmPop(title, desc, okAction, okLabel = '확인', cancelLabel = '유지하기'){
  modal('', `<div class="cfpop"><b id="confirm-title">${title}</b><p id="confirm-desc">${desc}</p>
    <div class="cfpopbtns"><button class="cfok${okAction === 'leaveyes' ? ' is-danger' : ''}" data-action="${okAction}">${okLabel}</button><button class="cfkeep" data-action="close">${cancelLabel}</button></div></div>`);
  $('#sheet').classList.add('confirmpop');
  $('#sheet').setAttribute('aria-labelledby','confirm-title');
  $('#sheet').setAttribute('aria-describedby','confirm-desc');
}
// 2026-11-30: 아이콘이 있는 안내 팝업(예: 위치 권한). 취소(회색 · 왼쪽) / 이동(검정 · 오른쪽). Figma 'Dialog / 권한 요청'.
// 2026-12-01 사용자 요청: 원(r 10.5)은 그대로, 느낌표만 약 80%로(막대 7.9~12.9·굵기 1.9, 점 r 1.1, 가운데 12 유지).
const POP_ICON_ALERT = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="currentColor"/><path d="M12 7.9v5" fill="none" stroke="var(--color-surface)" stroke-width="1.9" stroke-linecap="round"/><circle cx="12" cy="15.95" r="1.1" fill="var(--color-surface)"/></svg>';
function iconPop({title, desc, okAction, okLabel = '확인', cancelLabel = '취소'}){
  modal('', `<div class="cfpop has-icon"><span class="cfpop-icon" aria-hidden="true">${POP_ICON_ALERT}</span><b id="confirm-title">${title}</b><p id="confirm-desc">${desc}</p>
    <div class="cfpopbtns"><button class="cfok" data-action="close">${cancelLabel}</button><button class="cfkeep" data-action="${okAction}">${okLabel}</button></div></div>`);
  $('#sheet').classList.add('confirmpop');
  $('#sheet').setAttribute('aria-labelledby','confirm-title');
  $('#sheet').setAttribute('aria-describedby','confirm-desc');
}
window.locationPermissionPop = () => iconPop({title:'위치 권한을 허용해 주세요.', desc:'현재 위치를 보려면 위치 접근을 허용해 주세요.<br>정확한 위치로 주변 저장 장소를 찾아드려요.', okAction:'locationpermset', okLabel:'설정 방법 보기'});
actions.locationpermset = () => {
  $('#sheet').close();
  window.pmNotice({title:'위치 권한 설정 방법',desc:'브라우저의 사이트 설정이나 기기 설정에서 핀맵의 위치 권한을 허용해 주세요.<br>설정한 뒤 지도에서 현재 위치 버튼을 다시 눌러 주세요.',okLabel:'확인',cancelLabel:''});
};
/* 2026-12-01 실패·제약 안내는 토스트 대신 'Dialog / 아이콘 안내'. onOk가 있으면 오른쪽 버튼이 그 동작(다시 시도·위치 직접 설정)을 해요.
   cancelLabel을 비우면 확인 버튼 하나만 보여요. */
let noticeOk = null;
window.pmNotice = ({title, desc, okLabel = '확인', cancelLabel = '닫기', onOk = null}) => {
  noticeOk = onOk;
  modal('', `<div class="cfpop has-icon"><span class="cfpop-icon" aria-hidden="true">${POP_ICON_ALERT}</span><b id="confirm-title">${title}</b><p id="confirm-desc">${desc}</p>
    <div class="cfpopbtns${cancelLabel ? '' : ' is-single'}">${cancelLabel ? `<button class="cfok" data-action="close">${cancelLabel}</button>` : ''}<button class="cfkeep" data-action="noticeok">${okLabel}</button></div></div>`);
  $('#sheet').classList.add('confirmpop');
  $('#sheet').setAttribute('aria-labelledby','confirm-title');
  $('#sheet').setAttribute('aria-describedby','confirm-desc');
};
actions.noticeok = () => { const fn = noticeOk; noticeOk = null; $('#sheet').close(); if (typeof fn === 'function') setTimeout(fn, 0); };
$('#sheet').addEventListener('close', () => { if($('#sheet').open)return; $('#sheet').classList.remove('confirmpop'); $('#sheet').removeAttribute('aria-labelledby'); $('#sheet').removeAttribute('aria-describedby'); });
Object.assign(actions, {
  logoutask: () => confirmPop('로그아웃할까요?', '다시 로그인하면 저장한 콘텐츠를 그대로 볼 수 있어요.', 'logoutyes', '로그아웃', '취소'),
  leaveask: () => confirmPop('탈퇴할까요?', '탈퇴하면 저장한 콘텐츠와 설정이 모두 지워져요.<br>이용 중인 구독도 즉시 해지되며, 되돌릴 수 없어요.', 'leaveyes', '탈퇴하기', '유지하기'),
  logoutyes: () => { $('#sheet').close(); go('home'); toast('로그아웃했어요. (체험)'); openOnboarding(1); },
  leaveyes: () => { try { [STORAGE, ...LEGACY_KEYS].forEach(k => localStorage.removeItem(k)); } catch {} location.reload(); },
  resetask: () => go('account')
});

/* ---------- 온보딩 다시 보기: 처음 온보딩과 따로 · 고른 관심사는 반영하지 않고 끝나면 마이로 ---------- */
// 2026-12-05: 로그인 없는 미리보기에서도 계정과 같은 소개 화면(3장면)을 다시 보기 모드로 열어요. 아래 '종료하기'로 이용 가이드에 돌아와요.
actions.intro = () => {
  if (typeof showPinmapIntro !== 'function' || document.getElementById('account-story')) { if (typeof showPinmapIntro !== 'function') openOnboardingPreview(); return; }
  const app = document.getElementById('app'), prev = document.activeElement;
  const panel = document.createElement('div'); panel.id = 'account-story'; panel.setAttribute('role','dialog'); panel.setAttribute('aria-modal','true'); panel.setAttribute('aria-label','핀맵 소개');
  document.body.append(panel); if (app) app.inert = true;
  const close = () => { panel.remove(); if (app) app.inert = false; if (page !== 'guide') go('guide'); prev?.focus?.(); };
  showPinmapIntro(panel, close, close, null);
};

// 프로필 사진 버튼 밖의 카드를 누르면 계정 관리로 가요.
document.addEventListener('click', e => {
  if (page !== 'my' || detailId) return;
  const card = e.target.closest('.myprofile');
  if (!card || e.target.closest('.myprofile-photo,.myprofile-go,input,button,form')) return;
  go('account');
});

/* ---------- 2026-11-10 캘린더로 내보내기: 마감 일정만 한 번에 .ics 파일로 (Google · Apple 캘린더에서 가져오기). 양방향 동기화는 다음 단계 ---------- */
// An unverified extracted date stays visible as a candidate in Pinmap, but is
// not exported into a personal calendar as a confirmed appointment.
const calExportList = () => (typeof calDueList === 'function' ? calDueList().filter(x => calDue(x) >= calToday && !x.eventCandidate && x.dueLabel !== '행사 시작') : []);
// 2026-11-23: 원하는 일정만 골라서 내보내요. 페이지에 들어올 때는 모두 선택된 상태로 시작해요.
let calxPick = null;
// 2026-11-24: 한 콘텐츠에 일정이 여러 개(시작·종료 등)면 id가 같아서 하나를 누르면 같이 켜지고 꺼졌어요. 일정마다 따로 고르도록 id·날짜·종류·제목으로 구분해요.
const calxKey = x => [x.id, calDue(x) ? calKey(calDue(x)) : '', x.dueLabel || '', x.title || ''].join('|');
const calxSelected = () => { const list = calExportList(); if (!calxPick) calxPick = new Set(list.map(calxKey)); return list.filter(x => calxPick.has(calxKey(x))); };
pages.calexport = () => {
  const list = calExportList(), picked = calxSelected(), n = picked.length, all = list.length && n === list.length;
  return myPage('캘린더로 내보내기', `<p class="mpdesc calx-desc">내 캘린더에 넣을 마감 일정을 골라 주세요.</p>
  <section class="mycard calx-list" aria-label="내보낼 마감 일정">
    <div class="calx-head"><h2>마감 일정 <span>${list.length ? `${n}/${list.length}` : '0'}</span></h2>${list.length ? `<button type="button" class="textbtn calx-all" data-action="calxall">${all ? '모두 해제' : '모두 선택'}</button>` : ''}</div>
    ${list.length ? list.map(x => { const on = calxPick.has(calxKey(x)); return `<button type="button" class="calx-row calx-pick ${on ? 'on' : ''}" role="checkbox" aria-checked="${on}" data-calx-pick="${esc(calxKey(x))}"><span class="calx-check" aria-hidden="true">${on ? icon('check') : ''}</span><span class="calx-text"><b>${esc(x.title)}</b><span class="calx-date">${esc(fmtDay(calDue(x)))}, ${esc(x.dueLabel || '마감')}</span></span></button>`; }).join('') : '<p class="muted">다가오는 마감 일정이 없어요.</p>'}
  </section>
  <div class="calx-bottom"><div class="calx-actions">
    <button type="button" class="filled calx-btn" data-action="calexportapple" ${n ? '' : 'disabled'}>${icon('calendar')}Apple 캘린더로 내보내기</button>
    <button type="button" class="calx-btn calx-secondary" data-action="calexportgoogle" ${n ? '' : 'disabled'}>${icon('calendar')}Google 캘린더로 내보내기</button>
  </div>
  <p class="hint calx-hint">${list.length && !n ? '내보낼 일정을 하나 이상 골라 주세요.<br>' : ''}두 캘린더 모두 같은 파일로 가져와요.<br>핀맵에서 바꾼 내용은 자동으로 반영되지 않아요.</p></div>`, 'calxpage', 'calsettings');
};
document.addEventListener('click', e => {
  const row = e.target.closest('[data-calx-pick]'); if (!row || page !== 'calexport') return;
  calxSelected(); const id = row.dataset.calxPick; calxPick.has(id) ? calxPick.delete(id) : calxPick.add(id);
  const y = window.scrollY; render(); window.scrollTo(0, y);
  document.querySelector(`[data-calx-pick="${CSS.escape(id)}"]`)?.focus({preventScroll: true});
});
function calExportFile(){
  const list = calxSelected(); if (!list.length) { toast('내보낼 일정을 골라 주세요.'); return false; }
  const d8 = d => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const safe = t => String(t || '').replace(/[\\;,]/g, m => '\\' + m).replace(/\n/g, ' ');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const events = list.map(x => { const s = calDue(x), e = new Date(s); e.setDate(e.getDate() + 1);
    return ['BEGIN:VEVENT', `UID:pinmap-${x.id}-${d8(s)}@pinmap`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d8(s)}`, `DTEND;VALUE=DATE:${d8(e)}`, `SUMMARY:${safe(x.title)} ${safe(x.dueLabel || '마감')}`, `DESCRIPTION:${safe(x.period || x.desc || '핀맵에 저장한 콘텐츠')}`, 'END:VEVENT'].join('\r\n'); });
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Pinmap//Deadlines//KO', 'CALSCALE:GREGORIAN', ...events, 'END:VCALENDAR'].join('\r\n');
  try {
    const url = URL.createObjectURL(new Blob([ics], {type: 'text/calendar;charset=utf-8'}));
    const a = document.createElement('a'); a.href = url; a.download = 'pinmap-deadlines.ics'; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return list.length;
  } catch { toast('캘린더 파일을 만들지 못했어요. 다시 시도해 주세요.'); return false; }
}
Object.assign(actions, {
  calexport: () => { calxPick = null; go('calexport'); },
  calxall: () => { const list = calExportList(), all = calxSelected().length === list.length; calxPick = new Set(all ? [] : list.map(calxKey)); const y = window.scrollY; render(); window.scrollTo(0, y); },
  calexportapple: () => { const n = calExportFile(); if (n) toast(`고른 일정 ${n}개를 캘린더 파일로 저장했어요.\n파일을 열면 Apple 캘린더에 추가돼요.`); },
  calexportgoogle: () => { const n = calExportFile(); if (n) { toast(`고른 일정 ${n}개를 캘린더 파일로 저장했어요.\nGoogle 캘린더의 가져오기에서 이 파일을 선택해 주세요.`); try { window.open('https://calendar.google.com/calendar/r/settings/export', '_blank', 'noopener,noreferrer'); } catch {} } }
});
