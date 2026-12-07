// 홈 화면 (레이아웃 개편) · calendar.js 다음에 불러와요
// 구성: 마감 임박 띠배너(맨 위 고정) → 최근 저장 카드 → 캘린더 위젯 → 카테고리 · 최근 저장

/* ---------- 홈 관심 키워드 추가 (온보딩 선택지에는 나오지 않아요) ---------- */
PinmapCategories.all.forEach(c=>{homeSections[c.id]=()=>({list:items.filter(x=>PinmapCategories.of(x).id===c.id)});});
/* ---------- 마감 임박 띠배너: 맨 위 고정 · 자동 롤링 · 오늘 다시 보지 않기 ---------- */
// 개발 단계라 저장하지 않아요: 새로고침하면 다시 뜨고, 앱 안에서 다른 화면에 갔다 와도 숨긴 상태가 유지돼요
let stripHidden = false;
const stripHiddenToday = () => stripHidden;
const dLabel = x => x.eventCandidate ? '확인 필요' : calDays(x) < 0 ? '지난 일정' : calDays(x) === 0 ? 'D-day' : 'D-' + calDays(x);
const dueSoon = x => !x.eventCandidate && calDays(x) >= 0 && calDays(x) <= 3;
function stripBar(preview=false){
  const due = calDueList().filter(x => calDue(x) >= calToday && calDays(x) <= 14 && x.dueLabel !== '행사 시작');
  if (!due.length || (!preview && stripHiddenToday())) return '';
  const item = x => `<button class="strip-item ${dueSoon(x) ? 'soon' : ''}" data-detail="${x.id}"><b>${dLabel(x)}</b><span>${esc(x.title)}</span></button>`;
  if(preview)return `<div class="home-widget-recent"><h3>마감 임박</h3>${item(due[0])}</div>`;
  // 끝에서 처음으로 자연스럽게 이어지도록 첫 항목을 한 번 더 붙여요
  return `<div class="strip" role="region" aria-label="마감 임박 콘텐츠"><div class="strip-roll"><div class="strip-track" data-n="${due.length}">${due.map(item).join('')}${due.length > 1 ? item(due[0]) : ''}</div></div><button class="strip-hide" data-action="striphide">오늘 다시 보지 않기</button></div>`;
}
let stripIdx = 0;
setInterval(() => {
  const t = document.querySelector('.strip-track'); if (!t) return;
  const n = Number(t.dataset.n); if (n < 2) return;
  stripIdx++;
  t.style.transition = 'transform .45s cubic-bezier(.2,.8,.2,1)';
  t.style.transform = `translateY(${-stripIdx * 100 / (n + 1)}%)`;
  if (stripIdx === n) setTimeout(() => { stripIdx = 0; t.style.transition = 'none'; t.style.transform = 'translateY(0)'; }, 480);
}, 3000);
actions.striphide = () => {
  stripHidden = true;
  const y = window.scrollY; render(); window.scrollTo(0, y);
  toast('오늘은 마감 임박 배너를 보지 않아요.'); $('#snackbar').classList.add('oneline');
};

/* ---------- 메인 최근 저장 카드 (크게 · 좌우로 넘기기) ---------- */
// 2026-12-01: 관심 키워드에 맞는 저장을 먼저 보여주고(최근 순서 유지), 해당 카드에 '관심 맞춤' 칩을 얹어요.
function homeInterestIds(){
  return [...new Set((preferences || []).map(v => PinmapCategories.get(v)?.id).filter(Boolean))];
}
function homeInterestMatches(item){
  if(typeof pinmapAnalysisFailure==='function'&&pinmapAnalysisFailure(item))return [];
  if(['collection_failed','extractor_timeout','extractor_unavailable','extractor_invalid_response'].includes(item.status))return [];
  const categories=new Set([PinmapCategories.of(item).id,
    ...(Array.isArray(item.keywords)?item.keywords:[]).map(value=>PinmapCategories.get(value)?.id).filter(Boolean)]);
  return homeInterestIds().filter(id=>categories.has(id));
}
function homePicks(){
  const list=items.map((x,index)=>({x,index,matches:typeof homeInterestMatches==='function'?homeInterestMatches(x):[],saved:Date.parse(x.savedAt)||0}));
  list.sort((a,b)=>b.matches.length-a.matches.length||b.saved-a.saved||a.index-b.index);
  return list.slice(0,8).map(({x})=>({x,id:null}));
}
function pickCard({x, id}, i, total = 1){
  // 저장된 콘텐츠의 카테고리를 보여줘요.
  const tag = PinmapCategories.of(x).label;
  const fit = homeInterestMatches(x).length>0;
  const desc = (x.desc || '').trim().replace(/[.。]+$/, '');
  return `<button class="pick${fit ? ' has-fit' : ''}" data-detail="${x.id}" data-i="${i}">
    <span class="pickimg">${libThumb(x)}</span>
    ${fit ? `<span class="pick-fit" data-pickfit>${icon('spark')}<span>관심사 기반 추천</span></span>` : ''}
    <span class="pickword" aria-hidden="true">${esc(tag)}</span>
    <span class="picktext"><b>${esc(x.title)}</b>${desc ? `<small>${esc(desc)}</small>` : ''}</span>
    ${total > 1 ? `<span class="pickdots" aria-hidden="true">${Array.from({length:total}, (_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')}</span>` : ''}
  </button>`;
}

// Reuse the banner's existing cards and content slots without inventing content.
function emptyPickCards(){
  return Array.from({length:3},()=>`<div class="pick pick-placeholder" aria-hidden="true">
    <span class="pickimg"></span><span class="pickword"><i></i></span>
    <span class="picktext"><b><i></i></b><small><i></i></small></span>
    <span class="pickdots"><i></i><i></i><i></i></span>
  </div>`).join('');
}

/* ---------- 캘린더 위젯: 선택한 날짜의 일정만 표시 ---------- */
function calWidget(){
  const selected = calSelDate();
  const weekStart = calWeekStartDate(selected);
  const days = Array.from({length:7},(_,i)=>{const day=new Date(weekStart);day.setDate(weekStart.getDate()+i);return day;});
  const due = calDueList().filter(x => calKey(calDue(x)) === calSel);
  return `<section class="hwidget calw">
    <div class="hwhead"><h2>${calToday.getMonth()+1}월 일정</h2><button type="button" class="calgo" data-action="gocal" aria-label="캘린더 전체보기">전체보기${icon('chevright')}</button></div>
    <div class="calw-days" role="group" aria-label="날짜 선택">${days.map(day=>`<button type="button" data-calday="${calKey(day)}" aria-pressed="${calKey(day)===calSel}" aria-label="${day.getMonth()+1}월 ${day.getDate()}일"><span>${['일','월','화','수','목','금','토'][day.getDay()]}</span><b>${day.getDate()}</b></button>`).join('')}</div>
    ${due.length ? `<div class="calnext">${due.map(x => `<button class="cnrow" data-detail="${x.id}"><span class="cncontent"><span class="cntext">${esc(x.title)}</span></span><span class="cnbadge ${dueSoon(x) ? 'soon' : ''}">${dLabel(x)}</span></button>`).join('')}</div>` : '<p class="hint calnone">이 날짜에 등록된 일정이 없어요.</p>'}
  </section>`;
}

/* ---------- 작은 위젯 · 최근 저장 ---------- */
// 관심 키워드에서 켠 것들의 콘텐츠를 모아 보여줘요 (아무것도 안 켰으면 최근 저장)
const rcard = x => `<button class="rcard" data-detail="${x.id}"><span class="rcimg">${libThumb(x)}</span><b>${esc(x.title)}</b><small>${esc(savedAgo(x))} 저장</small></button>`;
function subWidgets(){
  const list = items.slice(0, 12);
  return `<section class="recentw">
      <h2 class="rwtitle">최근 저장한 목록</h2>
      ${list.length ? `<div class="recentrow">${list.map(rcard).join('')}</div>` : '<p class="muted rwempty">아직 저장한 콘텐츠가 없어요.</p>'}
    </section>`;
}

/* ---------- 키워드 카테고리 페이지: 칩을 누르면 바로 이동 ---------- */
let topicId = null;
pageName.topic = '카테고리';
pages.topic = function(){
  const o = interestOf(topicId), list = (homeSections[topicId]?.().list) || [];
  return `<div class="subhead topichead"><button class="subback" data-action="backhome" aria-label="홈으로 돌아가기">${icon('back')}</button><h1>${esc(o.short || o.label)}</h1><span class="hint">${list.length}개</span></div>
    ${list.length ? `<div class="libgrid">${list.map(x => libCard(x, false)).join('')}</div>` : `<div class="empty"><p class="muted">이 카테고리로 저장한 콘텐츠가 아직 없어요.</p></div>`}`;
};
// 홈 칩은 켜고 끄지 않고 카테고리 페이지로 (pinmap.js의 켜기/끄기보다 먼저 받아요)
document.addEventListener('click', e => {
  const b = e.target.closest('[data-homeint]'); if (!b) return;
  e.stopImmediatePropagation(); topicId = b.dataset.homeint; go('topic');
}, true);

/* ---------- 저장된 카테고리만 표시 ---------- */
function savedHomeCategories(){
  const saved = new Set(items.map(folderOf));
  return cfCategories().filter(category => saved.has(category.id));
}
// 2026-11-27: 홈 카테고리 칩은 Figma 'Chip fill' 면 아이콘. 아이콘·글자 모두 icon-muted, 마우스 올림·포커스 icon-hover.
function homeCategoryChips(limit){
  const categories = savedHomeCategories().slice(0,limit);
  if (!categories.length) return '';
  return `<div class="chiprows homecategories" role="group" aria-label="저장한 카테고리 바로가기">${categories.map(category => `<button class="prefchip" data-homecategory="${esc(category.id)}"><span class="pm-home-category-art" aria-hidden="true"><span class="pm-chip-fill" style="--pm-chip-icon:url('img/category/${esc(PinmapCategories.get(category.id)?.id||'other')}-chip-fill.svg?v=20261127d')"></span></span><b>${esc(category.id)}</b></button>`).join('')}</div>`;
}
function layoutHomeCategories(){
  // 2026-11-23: 한 줄에 다 들어가면 한 줄, 아니면 최대 2줄로 나누고 줄마다 옆으로 밀어서 봐요.
  const host = document.querySelector('.homecategories');
  if (!host) return;
  const chips = [...host.querySelectorAll('.prefchip')];
  const controls = [...host.querySelectorAll(':scope > [data-home-widget-grab], :scope > [data-home-widget-remove]')];
  host.replaceChildren(...chips);
  const gap = 8, widths = chips.map(chip => chip.getBoundingClientRect().width);
  const total = widths.reduce((sum, w) => sum + w, 0) + Math.max(0, chips.length - 1) * gap;
  const rows = [document.createElement('div')];
  if (total > host.clientWidth + 1 && chips.length > 1) {
    rows.push(document.createElement('div'));
    let first = 0, used = 0;
    while (first < chips.length - 1 && used + widths[first] / 2 < total / 2) { used += widths[first] + gap; first++; }
    first = Math.max(1, first);
    rows[0].append(...chips.slice(0, first)); rows[1].append(...chips.slice(first));
  } else rows[0].append(...chips);
  rows.forEach(row => { row.className = 'hc-row'; });
  host.replaceChildren(...rows);
  host.append(...controls);
  host.classList.toggle('two-rows', rows.length > 1);
}
window.addEventListener('resize', layoutHomeCategories);
document.addEventListener('click', e => {
  const button = e.target.closest('[data-homecategory]'); if (!button) return;
  query = ''; collection = null; filter = button.dataset.homecategory;
  backHome = 'category'; page = 'library'; detailId = null; cfChipScroll = 0;
  render(); window.scrollTo(0, 0);
});

/* ---------- 홈 ---------- */
// 2026-11-23: '추가' 버튼은 홈 화면 대신 하단 메뉴 가운데에 있어요 (app.js nav()).
const homeAddMarkup = () => `<div class="home-add-menu t-goo-anchor" id="home-add-menu" data-open="false">
  <svg class="t-goo-layer" viewBox="0 0 200 140" aria-hidden="true" focusable="false"><defs>
    <filter id="pinmap-goo-filter" x="-60%" y="-60%" width="220%" height="220%" color-interpolation-filters="sRGB">
      <feGaussianBlur in="SourceGraphic" stdDeviation="6" result="blur"/>
      <feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7" result="goo"/>
      <feComposite in="SourceGraphic" in2="goo" operator="atop" result="shape"/>
      <feColorMatrix in="shape" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 60 -29.5" result="ring-solid"/>
      <feMorphology in="ring-solid" operator="dilate" radius="1" result="ring-a"/>
      <feFlood flood-color="#000000" flood-opacity="0.06" result="ring-c"/>
      <feComposite in="ring-c" in2="ring-a" operator="in" result="ring"/>
      <feGaussianBlur in="shape" stdDeviation="3" result="s2-b"/>
      <feOffset in="s2-b" dy="2" result="s2-o"/>
      <feFlood flood-color="#000000" flood-opacity="0.05" result="s2-c"/>
      <feComposite in="s2-c" in2="s2-o" operator="in" result="s2"/>
      <feGaussianBlur in="shape" stdDeviation="21" result="s3-b"/>
      <feOffset in="s3-b" dy="4" result="s3-o"/>
      <feFlood flood-color="#000000" flood-opacity="0.06" result="s3-c"/>
      <feComposite in="s3-c" in2="s3-o" operator="in" result="s3"/>
      <feMerge><feMergeNode in="s3"/><feMergeNode in="s2"/><feMergeNode in="ring"/><feMergeNode in="shape"/></feMerge>
    </filter></defs><g filter="url(#pinmap-goo-filter)">
      <circle class="t-goo-blob" cx="100" cy="100" r="20" style="--fx:-54px;--fy:-34px;--i:0"/>
      <circle class="t-goo-blob" cx="100" cy="100" r="20" style="--fx:0px;--fy:-64px;--i:1"/>
      <circle class="t-goo-blob" cx="100" cy="100" r="20" style="--fx:54px;--fy:-34px;--i:2"/>
      <circle class="t-goo-blob t-goo-blob-main" cx="100" cy="100" r="20"/>
    </g></svg>
  <div class="home-add-options" id="home-add-options" role="group" aria-label="콘텐츠 추가 방법" aria-hidden="true" inert>
    <button type="button" class="t-goo-item" style="--fx:-54px;--fy:-34px;--i:0" data-action="zipimport" aria-label="Instagram ZIP 가져오기" tabindex="-1">${icon('folder')}</button>
    <button type="button" class="t-goo-item" style="--fx:0px;--fy:-64px;--i:1" data-action="linkimport" aria-label="Instagram 링크로 저장" tabindex="-1">${icon('link')}</button>
    <button type="button" class="t-goo-item" style="--fx:54px;--fy:-34px;--i:2" data-action="screenshotimport" aria-label="캡처 화면으로 추가" tabindex="-1">${icon('galleryAdd')}</button>
  </div>
  <button type="button" class="home-add-fab t-goo-main" data-action="addoptions" aria-label="콘텐츠 추가하기" aria-expanded="false" aria-controls="home-add-options"><span class="t-goo-swap"><span class="t-goo-icon">${icon('plus')}</span></span></button>
</div>`;
function renderHomeLayout(editing=false){
  const chips = homeCategoryChips();
  const picks = homePicks();
  const accountError = PM_ENV.requiresAuth && !items.length && window.PinmapAccountLoadError;
  const accountLoading = PM_ENV.requiresAuth && !items.length && !window.PinmapAccountLoaded && !accountError;
  const emptyHome = PM_ENV.development && !items.length && !accountError && !accountLoading;
  const pickMarkup = `<div class="mainpick" role="group" aria-label="최근 저장한 콘텐츠">${picks.map((p, i) => pickCard(p, i, picks.length)).join('')}</div>`;
  const main = accountError
    ? '<div class="empty small" role="status"><p class="muted">저장한 콘텐츠를 불러오지 못했어요.</p><button class="tonal" data-action="accountretry">다시 불러오기</button></div>'
    : accountLoading
    ? '<div class="pm-loading pm-account-loading" role="status" aria-label="저장한 콘텐츠 불러오는 중"><span class="pm-spinner" aria-hidden="true"></span></div>'
    : picks.length
    ? `<div class="mainwrap">${pickMarkup}</div>`
    : emptyHome
    ? `<div class="mainwrap"><div class="mainpick" ${picks.length?'role="group" aria-label="최근 저장한 콘텐츠"':'data-placeholder="true" aria-hidden="true"'}>${picks.length?picks.map((p, i) => pickCard(p, i, picks.length)).join(''):emptyPickCards()}</div>${emptyHome ? `<section class="home-first-save" aria-label="첫 콘텐츠 추가"><h2>첫 콘텐츠를 저장해 볼까요?</h2><p>다시 보고 싶은 콘텐츠를 모아 보세요.</p><button type="button" class="home-share-help" data-action="sharehelp">공유로 저장하는 방법</button></section>` : ''}</div>`
    : `<div class="empty small"><p class="muted">아직 저장한 콘텐츠가 없어요.</p></div>`;
  if(accountError&&!editing)return main+stripBar()+chips;
  if(accountLoading&&!editing)return main;
  const featured=editing?main.replace(/^<div\b/,'<div data-home-layout-fixed inert'):main;
  const widgets=homeWidgetLayout([
    ['calendar',emptyHome&&!editing?`<div class="home-empty-calendar" inert aria-hidden="true">${calWidget()}</div>`:calWidget(),!emptyHome||editing],
    ['deadlines',stripBar()],['categories',chips],['recent',emptyHome&&!editing?'':subWidgets()],['end','']
  ],editing);
  return featured+`<div class="home-widget-flow">${widgets}</div>`;
}
pages.home = () => '<div class="homebrand"><img src="img/pinmap-wordmark.png" width="1353" height="304" alt="Pinmap"></div>'+renderHomeLayout();

const homeWidgetCatalog = {
  places:{title:'지도',icon:'map',size:'반폭'},
  calendar:{title:'캘린더',icon:'calendar',size:'반폭'},
  'calendar-wide':{title:'캘린더',icon:'calendar',size:'전체폭',wide:true},
  'places-wide':{title:'지도',icon:'map',size:'전체폭',wide:true},
  favorites:{title:'즐겨찾기',icon:'star'},
  'deadline-stack':{title:'마감 일정',icon:'clock',wide:true},
  featured:{title:'최근 저장',icon:'bookmark',wide:true},
  deadlines:{title:'마감 임박',icon:'clock'},
  categories:{title:'카테고리',icon:'folder',wide:true},
  recent:{title:'최근 저장한 목록',icon:'image',wide:true}
};
const homeWidgetTitle=({title,size})=>size?`${title} (${size})`:title;
const homeWidgetNote=text=>`<p class="home-widget-note">${esc(text)}</p>`;
function homeWidgetMetric(widget,attributes,value,unit,caption){
  return `<button type="button" class="home-widget-metric" ${attributes}><span class="home-metric-head">${icon(widget.icon)}<span>${widget.title}</span>${icon('chevright')}</span><strong>${esc(value)}${unit?`<small>${unit}</small>`:''}</strong><span class="home-metric-caption">${esc(caption)}</span></button>`;
}
let homePhotoFrontId=null;
function homeWidgetFavoriteStack(){
  const seen=new Set();
  const photos=[];
  const favorites=favoriteItems();
  for(const item of favorites){
    const url=item.photo||libPhoto(item.sourceItem);
    if(!url||seen.has(url))continue;
    seen.add(url);
    photos.push({id:item.id,url});
    if(photos.length===3)break;
  }
  const current=Math.max(0,photos.findIndex(item=>item.id===homePhotoFrontId));
  const star=`<span class="home-photo-widget-star" aria-hidden="true">${likeHeartIcon()}</span>`;
  return `<button type="button" class="home-photo-widget" data-page="favorites" aria-label="즐겨찾기 열기"${photos.length>1?' aria-keyshortcuts="ArrowLeft ArrowRight"':''}>
    ${photos.length?`<span class="home-photo-stack" aria-hidden="true">${photos.map((item,index)=>
      `<span class="home-photo-stack-card" data-photo-depth="${(index-current+photos.length)%photos.length}" data-photo-id="${esc(item.id)}"><img class="pm-cover-img" src="${esc(item.url)}" alt="" loading="lazy">${star}</span>`
    ).join('')}</span>`:`<span class="home-photo-widget-empty">${star}${favorites.length?'표시할 사진이 없어요.':'아직 추가한 항목이 없어요.'}</span>`}
  </button>`;
}

function advanceHomePhoto(button,step){
  const cards=[...button.querySelectorAll('[data-photo-depth]')];
  if(cards.length<2)return;
  for(const card of cards)card.dataset.photoDepth=String((Number(card.dataset.photoDepth)-step+cards.length)%cards.length);
  const front=cards.find(card=>card.dataset.photoDepth==='0');
  homePhotoFrontId=front.dataset.photoId;
}

let homePhotoPress=null,homePhotoSwipeClick=null,homePhotoWheelLock=0;
document.addEventListener('pointerdown',event=>{
  if(!event.isPrimary||event.button!==0)return;
  homePhotoSwipeClick=null;
  const button=event.target.closest('.home-photo-widget');
  if(button?.querySelector('[data-photo-depth="1"]')){
    homePhotoPress={button,id:event.pointerId,x:event.clientX,y:event.clientY,sliding:false};
  }
});
document.addEventListener('pointermove',event=>{
  const press=homePhotoPress;
  if(!press||press.id!==event.pointerId)return;
  if(!press.button.isConnected){homePhotoPress=null;return;}
  const dx=event.clientX-press.x,dy=event.clientY-press.y;
  if(!press.sliding){
    if(Math.max(Math.abs(dx),Math.abs(dy))<8)return;
    if(Math.abs(dy)>=Math.abs(dx)){homePhotoPress=null;return;}
    press.sliding=true;
    press.button.setPointerCapture(event.pointerId);
    press.button.classList.add('is-photo-sliding');
  }
  press.button.style.setProperty('--photo-pan',`${Math.max(-34,Math.min(34,dx*.28))}px`);
});
for(const type of ['pointerup','pointercancel'])document.addEventListener(type,event=>{
  const press=homePhotoPress;
  if(!press||press.id!==event.pointerId)return;
  homePhotoPress=null;
  if(!press.sliding)return;
  homePhotoSwipeClick=press.button;
  press.button.classList.remove('is-photo-sliding');
  press.button.style.removeProperty('--photo-pan');
  const dx=event.clientX-press.x;
  if(type==='pointerup'&&Math.abs(dx)>=24)advanceHomePhoto(press.button,dx<0?1:-1);
});
document.addEventListener('click',event=>{
  if(!event.detail||!homePhotoSwipeClick||!homePhotoSwipeClick.contains(event.target))return;
  homePhotoSwipeClick=null;
  event.preventDefault();
  event.stopImmediatePropagation();
},true);
document.addEventListener('dragstart',event=>{
  if(event.target.closest('.home-photo-widget'))event.preventDefault();
});
document.addEventListener('keydown',event=>{
  const button=event.target.closest('.home-photo-widget');
  if(!button||!['ArrowLeft','ArrowRight'].includes(event.key))return;
  event.preventDefault();
  advanceHomePhoto(button,event.key==='ArrowRight'?1:-1);
});
document.addEventListener('wheel',event=>{
  const button=event.target.closest('.home-photo-widget');
  if(!button?.querySelector('[data-photo-depth="1"]')||Math.abs(event.deltaX)<=Math.abs(event.deltaY))return;
  event.preventDefault();
  if(Math.abs(event.deltaX)<6||performance.now()<homePhotoWheelLock)return;
  homePhotoWheelLock=performance.now()+330;
  advanceHomePhoto(button,event.deltaX>0?1:-1);
},{passive:false});

let homeDeadlineSelection=null;
const homeDeadlineKey=event=>JSON.stringify([event.id,calKey(calDue(event)),event.title,event.dueLabel]);
const homeDeadlineDetailLabel=event=>`${dLabel(event)} ${event.title} 상세 보기`;
function homeDeadlineBanner(event,index,depth){
  const date=calDue(event);
  return `<div class="t-stack-banner" data-depth="${depth}" data-deadline-index="${index}" aria-hidden="true">
    <strong>${dLabel(event)}</strong>
    <span class="home-deadline-copy"><b>${esc(event.title)}</b><small>${date.getMonth()+1}월 ${date.getDate()}일${event.dueLabel?` · ${esc(event.dueLabel)}`:''}</small></span>
    ${icon('chevright')}
  </div>`;
}

function homeWidgetDeadlineStack(){
  const events=calDueList().filter(event=>calDue(event)>=calToday&&event.dueLabel!=='행사 시작'&&!event.eventCandidate);
  if(!events.length)return '<div class="home-deadline-widget"><p class="home-widget-note home-deadline-empty">다가오는 마감 일정이 없어요.</p></div>';
  const owner=window.PinmapAccountState?.userId||null;
  const index=homeDeadlineSelection?.owner===owner?Math.max(0,events.findIndex(event=>homeDeadlineKey(event)===homeDeadlineSelection.key)):0;
  const current=events[index];
  const cycles=events.length>1;
  return `<div class="home-deadline-widget">
    <div class="t-stack" data-current="${index}" data-home-deadline-stack>
      ${events.slice(0,3).map((_,depth)=>{
        const next=(index+depth)%events.length;
        return homeDeadlineBanner(events[next],next,depth);
      }).join('')}
      <button type="button" class="home-deadline-trigger" data-detail="${current.id}" aria-label="${esc(homeDeadlineDetailLabel(current))}" ${cycles?'data-home-deadline-cycle aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"':''}></button>
    </div>
    ${cycles?`${events.map((event,index)=>`<template data-home-deadline-banner data-id="${event.id}" data-key="${esc(homeDeadlineKey(event))}" data-label="${esc(homeDeadlineDetailLabel(event))}">${homeDeadlineBanner(event,index,0)}</template>`).join('')}<span class="sr" role="status" data-home-deadline-status></span>`:''}
  </div>`;
}

function homeDeadlinePose(layer){
  const {transform,opacity,filter}=getComputedStyle(layer);
  return {transform,opacity,filter};
}

function animateHomeDeadlineLayer(layer,from,duration){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return null;
  return layer.animate([from,homeDeadlinePose(layer)],{duration,easing:'cubic-bezier(.22,1,.36,1)'});
}

function clearHomeDeadlinePan(stack){
  stack.classList.remove('is-deadline-sliding');
  stack.style.removeProperty('--deadline-pan-x');
  stack.style.removeProperty('--deadline-pan-y');
  stack.style.removeProperty('--deadline-preview-x');
  stack.style.removeProperty('--deadline-progress');
}

// Keep the current layers in place so the visible preview can become the front card.
function stepHomeDeadline(button,step,axis='y'){
  const stack=button.parentElement;
  const widget=stack.parentElement;
  const templates=widget.querySelectorAll('[data-home-deadline-banner]');
  const next=(Number(stack.dataset.current)+step+templates.length)%templates.length;
  const template=templates[next];
  stack.querySelectorAll('.is-leaving').forEach(layer=>layer.remove());
  const visible=[...stack.querySelectorAll('.t-stack-banner')];
  const poses=new Map(visible.map(layer=>[layer,homeDeadlinePose(layer)]));
  const byIndex=new Map(visible.map(layer=>[Number(layer.dataset.deadlineIndex),layer]));
  const openMs=parseFloat(getComputedStyle(stack).getPropertyValue('--stack-open'));
  const translate=axis==='x'?'translateX':'translateY';
  clearHomeDeadlinePan(stack);
  visible.forEach(layer=>layer.getAnimations().forEach(animation=>animation.cancel()));
  for(let depth=0;depth<Math.min(3,templates.length);depth++){
    const index=(next+depth)%templates.length;
    const previous=byIndex.get(index);
    const layer=previous||templates[index].content.firstElementChild.cloneNode(true);
    byIndex.delete(index);
    layer.dataset.depth=String(depth);
    if(!previous)stack.prepend(layer);
    const start=poses.get(layer)||{
      ...homeDeadlinePose(layer),opacity:0,
      ...(depth===0?{transform:`${translate}(${step*42}px) scale(.97)`}:{})
    };
    animateHomeDeadlineLayer(layer,start,openMs*(depth===0?1:.82));
  }
  for(const layer of byIndex.values()){
    layer.style.setProperty('--deadline-exit',`${translate}(${-54*step}px) scale(.97)`);
    layer.classList.add('is-leaving');
    delete layer.dataset.depth;
    const animation=animateHomeDeadlineLayer(layer,poses.get(layer),openMs*.75);
    if(animation)animation.finished.then(()=>layer.remove(),()=>{});
    else layer.remove();
  }
  stack.dataset.current=String(next);
  homeDeadlineSelection={owner:window.PinmapAccountState?.userId||null,key:template.dataset.key};
  button.dataset.detail=template.dataset.id;
  button.setAttribute('aria-label',template.dataset.label);
  widget.querySelector('[data-home-deadline-status]').textContent=template.dataset.label;
}

let homeDeadlinePress=null,homeDeadlineSwipeClick=null,homeDeadlineWheel=null;
document.addEventListener('pointerdown',event=>{
  if(!event.isPrimary||event.button!==0)return;
  homeDeadlineSwipeClick=null;
  const button=event.target.closest('[data-home-deadline-cycle]');
  if(button)homeDeadlinePress={button,id:event.pointerId,x:event.clientX,y:event.clientY};
});
document.addEventListener('pointermove',event=>{
  const press=homeDeadlinePress;
  if(!press||press.id!==event.pointerId)return;
  if(!press.button.isConnected){homeDeadlinePress=null;return;}
  const dx=event.clientX-press.x,dy=event.clientY-press.y;
  const stack=press.button.parentElement;
  if(!press.axis){
    if(Math.max(Math.abs(dx),Math.abs(dy))<8)return;
    press.axis=Math.abs(dx)>Math.abs(dy)?'x':'y';
    press.button.setPointerCapture(event.pointerId);
    const front=stack.querySelector('.t-stack-banner[data-depth="0"]');
    const transform=getComputedStyle(front).transform;
    const pose=new DOMMatrixReadOnly(transform==='none'?undefined:transform);
    press.offsetX=pose.m41;
    press.offsetY=pose.m42;
    front.getAnimations().forEach(animation=>animation.cancel());
    stack.classList.add('is-deadline-sliding');
  }
  const horizontal=press.axis==='x';
  const pan=Math.max(-62,Math.min(62,(horizontal?dx:dy)*.8));
  stack.style.setProperty('--deadline-pan-x',`${press.offsetX+(horizontal?pan:0)}px`);
  stack.style.setProperty('--deadline-pan-y',`${press.offsetY+(horizontal?0:pan)}px`);
  stack.style.setProperty('--deadline-preview-x',`${horizontal?Math.max(0,-pan*.24):0}px`);
  stack.style.setProperty('--deadline-progress',Math.max(0,-pan/62));
});
for(const type of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,event=>{
  const press=homeDeadlinePress;
  if(!press||press.id!==event.pointerId)return;
  homeDeadlinePress=null;
  if(!press.axis||!press.button.isConnected)return;
  homeDeadlineSwipeClick=press.button;
  const stack=press.button.parentElement;
  const distance=press.axis==='x'?event.clientX-press.x:event.clientY-press.y;
  if(type==='pointerup'&&Math.abs(distance)>=24){
    stepHomeDeadline(press.button,distance<0?1:-1,press.axis);
    return;
  }
  const layers=[...stack.querySelectorAll('.t-stack-banner[data-depth="0"],.t-stack-banner[data-depth="1"]')];
  const poses=layers.map(homeDeadlinePose);
  clearHomeDeadlinePan(stack);
  layers.forEach((layer,index)=>animateHomeDeadlineLayer(layer,poses[index],220));
});
document.addEventListener('click',event=>{
  if(!event.detail||!homeDeadlineSwipeClick?.contains(event.target))return;
  homeDeadlineSwipeClick=null;
  event.preventDefault();
  event.stopImmediatePropagation();
},true);
document.addEventListener('keydown',event=>{
  const button=event.target.closest('[data-home-deadline-cycle]');
  if(!button||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key))return;
  event.preventDefault();
  const horizontal=event.key==='ArrowLeft'||event.key==='ArrowRight';
  stepHomeDeadline(button,event.key==='ArrowUp'||event.key==='ArrowLeft'?1:-1,horizontal?'x':'y');
});
document.addEventListener('wheel',event=>{
  const button=event.target.closest('[data-home-deadline-cycle]');
  if(!button||event.ctrlKey||(!event.deltaY&&!event.deltaX))return;
  event.preventDefault();
  const now=performance.now();
  if(homeDeadlineWheel?.button!==button||now-homeDeadlineWheel.time>180){
    homeDeadlineWheel={button,axis:Math.abs(event.deltaX)>Math.abs(event.deltaY)?'x':'y',delta:0,stepped:false};
  }
  homeDeadlineWheel.time=now;
  if(homeDeadlineWheel.stepped)return;
  const delta=homeDeadlineWheel.axis==='x'?event.deltaX:event.deltaY;
  homeDeadlineWheel.delta+=delta*(event.deltaMode===1?16:1);
  if(Math.abs(homeDeadlineWheel.delta)<24)return;
  homeDeadlineWheel.stepped=true;
  stepHomeDeadline(button,homeDeadlineWheel.delta>0?1:-1,homeDeadlineWheel.axis);
},{passive:false});

const homeWidgetMaps=new Map();
function syncHomeWidgetMaps(){
  for(const [host,preview] of homeWidgetMaps){
    if(host.isConnected&&!host.closest('dialog:not([open])'))continue;
    preview.map.remove();
    homeWidgetMaps.delete(host);
  }
  const providers=window.PinmapMapProviders,preview=window.PinmapMapPreview;
  if(!window.L||!providers||!preview)return;
  const view=preview.view();
  const region=providers.needsGoogle({lat:view.point[0],lng:view.point[1]})?'google':'naver';
  const places=preview.places().filter(place=>providers.placeProvider(place)===region);
  const hosts=[...document.querySelectorAll('[data-home-map-preview]')].filter(host=>
    !host.closest('dialog:not([open]),.home-widget-ghost'));
  if(!hosts.length)return;
  void preview.locate();
  for(const host of hosts){
    const caption=host.parentElement.querySelector('[data-home-map-caption]');
    caption.textContent=view.label;
    let entry=homeWidgetMaps.get(host);
    if(!entry){
      const map=L.map(host,{zoomControl:false,attributionControl:false,dragging:false,keyboard:false,
        scrollWheelZoom:false,doubleClickZoom:false,touchZoom:false,boxZoom:false,tapHold:false,zoomAnimation:false})
        .setView(view.point,view.zoom);
      entry={map,markers:L.layerGroup().addTo(map)};
      homeWidgetMaps.set(host,entry);
      window.attachPinmapBasemap(map);
    }
    const {map,markers}=entry;
    if(!map.getCenter().equals(view.point)||map.getZoom()!==view.zoom)map.setView(view.point,view.zoom);
    markers.clearLayers();
    const bounds=map.getBounds().pad(-.08);
    places.filter(place=>bounds.contains([place.lat,place.lng]))
      .sort((a,b)=>map.distance(view.point,[a.lat,a.lng])-map.distance(view.point,[b.lat,b.lng]))
      .slice(0,Number(host.dataset.homeMapPreview)).forEach(place=>{
        const marker=L.divIcon({className:'home-widget-map-marker',iconSize:[26,26],html:window.PinmapMapMarker.disc(place.categoryId)});
        L.marker([place.lat,place.lng],{icon:marker,interactive:false,keyboard:false}).addTo(markers);
      });
    if(view.current)L.circleMarker(view.point,{radius:6,weight:2.5,color:'#fff',fillColor:'#2789ef',
      fillOpacity:1,interactive:false,className:'lm-current-position-dot'}).addTo(markers);
  }
}
window.addEventListener('pinmap:map-preview-location',syncHomeWidgetMaps);
window.addEventListener('pinmap:account-loaded',syncHomeWidgetMaps);
window.addEventListener('pinmap:domestic-place-resolved',syncHomeWidgetMaps);
actions.homewidgetmap=()=>window.PinmapMapPreview?.open();

function homeWidgetAgenda(){
  const events=calDueList().filter(event=>calDue(event)>=calToday);
  const rows=events.slice(0,2).map(event=>{
    const date=calDue(event);
    const deadline=calDays(event)<=14&&event.dueLabel!=='행사 시작'&&event.dueLabel!=='행사 일정';
    return `<button class="home-agenda-row" type="button" data-detail="${event.id}">
      <span class="home-agenda-copy"><b>${esc(event.title)}</b><time>${date.getMonth()+1}월 ${date.getDate()}일 (${calWeekdays[date.getDay()]})</time></span>
      ${deadline?`<span class="home-agenda-deadline" aria-label="마감 ${esc(dLabel(event))}">${esc(dLabel(event))}</span>`:''}
    </button>`;
  }).join('');
  return `<div class="home-widget-tile home-widget-agenda">
    <button class="home-agenda-head" type="button" data-action="gocal" aria-label="캘린더 열기, 다가오는 일정 ${events.length}건"><span>다가오는 일정</span><strong>${events.length}<small>건</small></strong></button>
    ${rows||'<p class="home-agenda-empty">다가오는 일정이 없어요.</p>'}
  </div>`;
}

function homeWidgetDaySummary(){
  const tomorrow=new Date(calToday);
  tomorrow.setDate(tomorrow.getDate()+1);
  const events=calDueList();
  const todayEvents=events.filter(event=>calDays(event)===0);
  const tomorrowCount=events.filter(event=>calDue(event).getTime()===tomorrow.getTime()).length;
  const first=todayEvents[0];
  return `<div class="home-widget-tile home-widget-day">
    <div class="home-widget-day-date">
      <button type="button" class="home-widget-date-link" data-action="gocal" aria-label="캘린더 열기, ${calToday.getMonth()+1}월 ${calToday.getDate()}일">
        <span>${calWeekdays[calToday.getDay()]}요일</span><strong>${calToday.getDate()}</strong>
      </button>
      ${first?`<button class="home-widget-day-first" type="button" data-detail="${first.id}"><span>${esc(first.title)}</span></button>`:''}
    </div>
    <div class="home-widget-day-agenda">
      <div class="home-widget-day-today">
        <b>오늘 일정 ${todayEvents.length}건</b>
        ${todayEvents.slice(1,3).map(event=>`<button type="button" data-detail="${event.id}"><span>${esc(event.title)}</span></button>`).join('')}
        ${todayEvents.length>3?`<button type="button" data-action="gocal">+ ${todayEvents.length-3}건</button>`:''}
      </div>
      <button class="home-widget-day-tomorrow" type="button" data-action="gocal"><b>내일</b><span>일정 ${tomorrowCount}건</span></button>
    </div>
  </div>`;
}

function homeWidgetContent(id){
  const widget=homeWidgetCatalog[id];
  switch(id){
    case 'favorites': return homeWidgetFavoriteStack();
    case 'deadline-stack': return homeWidgetDeadlineStack();
    case 'featured': {
      const item=items[0];
      return item
        ? `<button type="button" class="home-widget-picture" data-detail="${item.id}">${libThumb(item)}<span><small>${widget.title}</small><b>${esc(item.title)}</b></span></button>`
        : homeWidgetMetric(widget,'data-action="golib"','0','개','저장한 콘텐츠가 여기에 보여요.');
    }
    case 'places':
    case 'places-wide':
      return `<div class="home-widget-tile home-widget-map">
        <div class="home-widget-map-canvas" data-home-map-preview="${widget.wide?6:3}" aria-hidden="true"></div>
        <button class="home-widget-map-open" type="button" data-action="homewidgetmap" aria-label="저장한 장소 지도 열기">
          <span class="home-widget-map-caption">${icon('pin')}<span data-home-map-caption>지도</span></span>
        </button>
      </div>`;
    case 'calendar': return homeWidgetAgenda();
    case 'calendar-wide': return homeWidgetDaySummary();
    case 'recent':
      return `<div class="home-widget-recent"><h3>${widget.title}</h3>${items.length?`<div class="home-widget-thumbs">${items.slice(0,3).map(rcard).join('')}</div>`:homeWidgetNote('아직 저장한 콘텐츠가 없어요.')}</div>`;
  }
}

let homeWidgetDrag=null;
const isHomeLayoutEditor=()=>page==='homelayout'&&!detailId;
const homeWidgetPlacements=()=>PinmapUserState.normalizeHomeWidgets(settings.pinnedHomeWidgets);
const homeHiddenWidgets=()=>PinmapUserState.normalizeHiddenHomeWidgets(settings.hiddenHomeWidgets);

function homeWidgetRemoveButton(id,isDefault=false){
  const widget=homeWidgetCatalog[id];
  const title=isDefault?widget.title:homeWidgetTitle(widget);
  return `<button type="button" class="home-widget-remove" data-home-widget-remove="${id}" ${isDefault?'data-home-widget-remove-default':''} aria-label="${isDefault?'기본 ':''}${title} 홈에서 빼기"><span aria-hidden="true">−</span></button>`;
}

function homeWidgetLayout(sections,editing){
  const placements=homeWidgetPlacements();
  const hidden=new Set(homeHiddenWidgets());
  const defaults=new Map(sections.map(([id,content,movable=true])=>[
    id,{content:hidden.has(id)&&movable?'':content,movable}
  ]));
  const moved=new Set(placements.filter(place=>place.isDefault&&defaults.get(place.id)?.movable).map(place=>place.id));
  const renderDefault=(id,relocated=false)=>{
    const {content,movable}=defaults.get(id);
    if(!content||(!relocated&&!editing))return content;
    return content.replace(/^(<[a-z]+)([^>]*)>/i,(_,tag,attributes)=>{
      const controls=editing&&movable?`<button type="button" class="home-widget-grab" data-home-widget-grab="${id}" data-home-widget-grab-default aria-label="기본 ${homeWidgetCatalog[id].title} 위치 옮기기"></button>${homeWidgetRemoveButton(id,true)}`:'';
      return `${tag}${attributes}${relocated?' data-home-widget-moved':''}${editing?` data-home-layout-preview${movable?` data-home-widget-default="${id}"`:''}`:''}>${controls}`;
    });
  };
  return sections.map(([slot])=>{
    const content=moved.has(slot)?'':renderDefault(slot);
    const cards=placements.filter(place=>place.slot===slot).map(({id,isDefault,column})=>{
      if(isDefault)return moved.has(id)?renderDefault(id,true):'';
      const widget=homeWidgetCatalog[id];
      const title=homeWidgetTitle(widget);
      const controls=editing?`
        <button type="button" class="home-widget-grab" data-home-widget-grab="${id}" aria-label="${title} 위치 옮기기"></button>
        ${homeWidgetRemoveButton(id)}`:'';
      return `<section class="home-widget${widget.wide?' is-wide':''}" data-home-widget-pinned="${id}"${column?` data-home-widget-column="${column}"`:''} aria-label="${title}"><div class="home-widget-preview" ${editing?'inert':''}>${homeWidgetContent(id)}</div>${controls}</section>`;
    }).join('');
    if(!cards&&(!editing||(!content&&!moved.has(slot)&&slot!=='end')))return content;
    const destination=slot==='end'?'홈 끝에 놓기':`${homeWidgetCatalog[slot].title} 앞에 놓기`;
    const target=editing?`<button type="button" class="home-widget-drop" data-home-widget-drop>${destination}</button>`:'';
    return `<div class="home-widget-slot" data-home-widget-slot="${slot}">${cards?`<div class="home-widget-grid home-widget-pins" aria-label="홈 위젯">${cards}</div>`:''}${target}</div>${content}`;
  }).join('');
}

function renderHomeWidgetEdit(){
  const y=scrollY;
  render();
  scrollTo(0,y);
}

let homeWidgetGalleryLoading=false;
const homeWidgetAccountLoading=()=>PM_ENV.requiresAuth&&!window.PinmapAccountLoaded&&!window.PinmapAccountLoadError;
function showHomeWidgets(){
  const sheet=$('#sheet');
  const y=sheet.open?sheet.scrollTop:0;
  if(!sheet.open){
    sheet.dataset.homeWidgetSheet='';
    sheet.setAttribute('aria-label','홈에 추가할 카드');
    sheet.addEventListener('close',()=>{
      if(sheet.open)return;
      delete sheet.dataset.homeWidgetSheet;
      sheet.removeAttribute('aria-label');
      syncHomeWidgetMaps();
    },{once:true});
  }
  homeWidgetGalleryLoading=homeWidgetAccountLoading();
  const previews={
    calendar:calWidget,
    deadlines:()=>stripBar(true),
    categories:()=>homeCategoryChips(4),
    recent:()=>homeWidgetContent('recent')
  };
  const restore=homeHiddenWidgets().map(id=>{
    const {title}=homeWidgetCatalog[id];
    const preview=previews[id]()||`<div class="home-widget-recent"><h3>${title}</h3>${homeWidgetNote('아직 표시할 콘텐츠가 없어요.')}</div>`;
    return `<section class="home-widget home-widget-restorable is-wide" aria-label="${title}"><div class="home-widget-preview" inert>${preview}</div><button type="button" class="home-widget-hold" data-home-widget-restore="${id}" aria-label="기본 ${title} 복원"></button></section>`;
  });
  const pinned=new Set(homeWidgetPlacements().filter(place=>!place.isDefault).map(place=>place.id));
  const cards=Object.entries(homeWidgetCatalog).filter(([id])=>!pinned.has(id)&&!['featured','recent','categories','deadlines'].includes(id)).map(([id,widget])=>
    `<section class="home-widget${widget.wide?' is-wide':''}" aria-label="${homeWidgetTitle(widget)}"><div class="home-widget-preview" inert>${homeWidgetContent(id)}</div><button type="button" class="home-widget-hold" data-home-widget-pin="${id}" aria-label="${homeWidgetTitle(widget)} 위치 선택"></button></section>`
  );
  const galleryCards=[...restore,...cards];
  const gallery=galleryCards.length?`<div class="home-widget-grid">${galleryCards.join('')}</div>`:homeWidgetNote('모든 카드가 홈에 있어요.');
  modal('홈에 추가할 카드',gallery);
  sheet.scrollTop=y;
  syncHomeWidgetMaps();
}

window.addEventListener('pinmap:account-loaded',()=>{
  if(!homeWidgetGalleryLoading||!$('#sheet').matches('[open][data-home-widget-sheet]'))return;
  const activeCard=document.activeElement?.dataset.homeWidgetPin;
  const activeRestore=document.activeElement?.dataset.homeWidgetRestore;
  showHomeWidgets();
  if(activeCard)$(`#sheet [data-home-widget-pin="${activeCard}"]`)?.focus({preventScroll:true});
  else if(activeRestore)$(`#sheet [data-home-widget-restore="${activeRestore}"]`)?.focus({preventScroll:true});
});

function saveHomeWidgetLayout(placements,hidden=homeHiddenWidgets()){
  if(PM_ENV.requiresAuth&&!window.PinmapAccountState?.userId){
    toast('계정 설정을 불러온 뒤 다시 변경해 주세요.');
    return;
  }
  settings.pinnedHomeWidgets=placements;
  settings.hiddenHomeWidgets=hidden;
  renderHomeWidgetEdit();
  if(PM_ENV.requiresAuth)void window.PinmapAccountState.persist();
  else afterChange();
}

function homeWidgetLayoutRect(card){
  const bounds=card.getBoundingClientRect();
  const transform=getComputedStyle(card).transform;
  // The visual position can be in flight while the card already occupies its new cell.
  const offset=transform==='none'?null:new DOMMatrixReadOnly(transform);
  return offset?new DOMRect(bounds.left-offset.m41,bounds.top-offset.m42,bounds.width,bounds.height):bounds;
}

function homeWidgetDropAt(x,y){
  const main=$('.home-layout-page');
  const bounds=main?.getBoundingClientRect();
  const toolbarBottom=main?.querySelector('.home-widget-toolbar')?.getBoundingClientRect().bottom||0;
  if(!bounds||x<bounds.left||x>bounds.right||y<Math.max(48,toolbarBottom)||y>innerHeight)return null;
  if(y<(main.querySelector('[data-home-layout-fixed]')?.getBoundingClientRect().bottom||0))return null;
  const drag=homeWidgetDrag;
  const column=drag.half?(x<bounds.left+bounds.width/2?'left':'right'):undefined;
  const contains=rect=>x>=rect.left&&x<=rect.right&&y>=rect.top&&y<=rect.bottom;
  if(drag.gap.isConnected&&contains(drag.gap.getBoundingClientRect()))return drag.target;
  const slots=[...main.querySelectorAll('[data-home-widget-slot]')];
  let onto=null,cardBounds=null,rowCard=null;
  for(const card of main.querySelectorAll('[data-home-widget-pinned],[data-home-widget-default]')){
    if(card===drag.source)continue;
    const rect=homeWidgetLayoutRect(card);
    if(column&&rect.width<bounds.width*.7&&y>=rect.top&&y<=rect.bottom)rowCard??={card,rect};
    if(!contains(rect))continue;
    onto=card;
    cardBounds=rect;
    break;
  }
  if(!onto&&rowCard)({card:onto,rect:cardBounds}=rowCard);
  const direct=onto?.closest('[data-home-widget-slot]')||(!onto&&slots.find(slot=>contains(slot.getBoundingClientRect())));
  if(direct){
    if(!onto)return {node:direct,column};
    const narrow=cardBounds.width<direct.offsetWidth*.75;
    const siblings=[...onto.parentElement.children].filter(element=>element!==drag.source&&element.matches('[data-home-widget-pinned],[data-home-widget-default]'));
    if(column&&narrow){
      const row=siblings.filter(card=>Math.abs(homeWidgetLayoutRect(card).top-cardBounds.top)<2);
      const before=column==='left'?row[0]:siblings[siblings.indexOf(row.at(-1))+1];
      return {node:direct,before,column};
    }
    const after=narrow?x>cardBounds.left+cardBounds.width/2:y>cardBounds.top+cardBounds.height/2;
    return {node:direct,before:after?siblings[siblings.indexOf(onto)+1]:onto,column};
  }
  if(onto?.dataset.homeWidgetDefault){
    const index=slots.findIndex(slot=>slot.dataset.homeWidgetSlot===onto.dataset.homeWidgetDefault);
    if(index>=0){
      return {node:slots[y>cardBounds.top+cardBounds.height/2?Math.min(index+1,slots.length-1):index],column};
    }
  }
  const distance=slot=>{
    const rect=slot.getBoundingClientRect();
    return Math.max(rect.top-y,y-rect.bottom,0);
  };
  const node=slots.reduce((best,slot)=>!best||distance(slot)<distance(best)?slot:best,null);
  return node?{node,column}:null;
}

function reflowHomeWidgetGap(drag,target){
  if(target?.node===drag.target?.node&&target?.before===drag.target?.before&&target?.column===drag.target?.column&&(!target||drag.gap.isConnected))return;
  const rows=[...document.querySelectorAll('.main [data-home-widget-default],.main [data-home-widget-pinned]')]
    .filter(row=>row!==drag.source);
  const move=()=>{
    const oldGrid=drag.gap.parentElement;
    if(target){
      if(target.column)drag.gap.dataset.homeWidgetColumn=target.column;
      else delete drag.gap.dataset.homeWidgetColumn;
      let grid=target.node.querySelector(':scope > .home-widget-grid');
      if(!grid){
        grid=document.createElement('div');
        grid.className='home-widget-grid home-widget-pins home-widget-gap-grid';
        target.node.prepend(grid);
      }
      grid.insertBefore(drag.gap,target.before||null);
    }else drag.gap.remove();
    if(oldGrid?.classList.contains('home-widget-gap-grid')&&!oldGrid.childElementCount)oldGrid.remove();
    drag.source?.classList.toggle('is-widget-out-of-flow',Boolean(target));
    drag.target=target;
  };
  if(window.PinmapFx)PinmapFx.flipRows(rows,move,{horizontal:true});
  else move();
}

function positionHomeWidgetDrag(){
  const drag=homeWidgetDrag;
  if(!drag?.ghost)return;
  const left=Math.max(8,Math.min(drag.x-drag.offsetX,innerWidth-drag.width-8));
  drag.ghost.style.transform=`translate3d(${left}px,${drag.y-drag.offsetY}px,0)`;
  if(!drag.moved)return;
  if(!drag.fromGallery&&!drag.source?.isConnected){
    drag.source=$(`[${drag.isDefault?'data-home-widget-default':'data-home-widget-pinned'}="${drag.id}"]`);
    drag.source?.classList.add('is-widget-lifted');
  }
  reflowHomeWidgetGap(drag,homeWidgetDropAt(drag.x,drag.y));
}

function scrollHomeWidgetDrag(){
  const drag=homeWidgetDrag;
  if(!drag?.ghost)return;
  const edge=100;
  const proximity=drag.y<edge?(drag.y-edge)/edge:Math.max(0,(drag.y-innerHeight+edge)/edge);
  const speed=Math.sign(proximity)*Math.min(18,Math.round(18*proximity**2));
  const before=scrollY;
  if(speed&&drag.moved)scrollBy(0,speed);
  if(drag.dirty||scrollY!==before)positionHomeWidgetDrag();
  drag.dirty=false;
  drag.frame=requestAnimationFrame(scrollHomeWidgetDrag);
}

function liftHomeWidget(button,press){
  const id=button.dataset.homeWidgetPin||button.dataset.homeWidgetGrab;
  if(!id||homeWidgetDrag)return;
  const fromGallery=Boolean(button.dataset.homeWidgetPin);
  const isDefault=button.hasAttribute('data-home-widget-grab-default');
  const card=button.closest('.home-widget,[data-home-widget-default]');
  const bounds=card.getBoundingClientRect();
  if(fromGallery){
    $('#sheet').close();
    if(press){
      const fixed=$('[data-home-layout-fixed]')?.getBoundingClientRect();
      const revealPoint=Math.max(100,Math.min(press.y-48,innerHeight*.42));
      if(fixed?.bottom>revealPoint)scrollBy({top:fixed.bottom-revealPoint,behavior:'instant'});
    }
  }
  const drag={id,isDefault,fromGallery,pointer:press?.id,moved:false,half:!isDefault&&!homeWidgetCatalog[id].wide};
  homeWidgetDrag=drag;
  document.body.classList.add('home-widget-dragging');
  if(!press){
    document.body.classList.add('home-widget-keyboard-placement');
    $('[data-home-widget-drop]')?.focus();
    return;
  }
  navigator.vibrate?.(12);
  const ghost=card.cloneNode(true);
  ghost.querySelectorAll('button[data-home-widget-pin],button[data-home-widget-grab],button[data-home-widget-remove]').forEach(node=>node.remove());
  ghost.removeAttribute('data-home-widget-default');
  ghost.removeAttribute('data-home-widget-moved');
  ghost.classList.add('home-widget-ghost');
  ghost.querySelectorAll('[id]').forEach(node=>node.removeAttribute('id'));
  ghost.inert=true;
  ghost.setAttribute('aria-hidden','true');
  ghost.style.width=`${bounds.width}px`;
  document.body.append(ghost);
  const gap=document.createElement('div');
  gap.className='home-widget-gap';
  gap.setAttribute('aria-hidden','true');
  gap.style.height=`${bounds.height}px`;
  if(isDefault||homeWidgetCatalog[id].wide)gap.classList.add('is-wide');
  Object.assign(drag,{ghost,gap,source:fromGallery?null:card,width:bounds.width,
    offsetX:press.x-bounds.left,offsetY:press.y-bounds.top,x:press.x,y:press.y});
  drag.source?.classList.add('is-widget-lifted');
  document.body.setPointerCapture(press.id);
  positionHomeWidgetDrag();
  drag.frame=requestAnimationFrame(scrollHomeWidgetDrag);
}

function landHomeWidget(card,from){
  if(!card?.isConnected||!from||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const rect=card.getBoundingClientRect();
  card.animate([{translate:`${from.left-rect.left}px ${from.top-rect.top}px`,opacity:.82},{translate:'0 0',opacity:1}],
    {duration:220,easing:'cubic-bezier(.2,.8,.3,1)'});
}

function finishHomeWidgetDrag(target,{reopen=false}={}){
  const drag=homeWidgetDrag;
  if(!drag)return;
  homeWidgetDrag=null;
  cancelAnimationFrame(drag.frame);
  const liftedBounds=drag.ghost?.getBoundingClientRect();
  drag.ghost?.remove();
  const gapGrid=drag.gap?.parentElement;
  drag.gap?.remove();
  if(gapGrid?.classList.contains('home-widget-gap-grid')&&!gapGrid.childElementCount)gapGrid.remove();
  drag.source?.classList.remove('is-widget-lifted','is-widget-out-of-flow');
  document.body.classList.remove('home-widget-dragging','home-widget-keyboard-placement');
  delete document.body.dataset.homeWidgetKeyboardColumn;
  if(drag.pointer!=null&&document.body.hasPointerCapture(drag.pointer))document.body.releasePointerCapture(drag.pointer);
  if(!target){
    if(reopen&&drag.fromGallery&&isHomeLayoutEditor()&&!$('#sheet').open)showHomeWidgets();
    else landHomeWidget(drag.source,liftedBounds);
    return;
  }
  const slot=target.node.dataset.homeWidgetSlot;
  const placements=homeWidgetPlacements().filter(place=>place.id!==drag.id||Boolean(place.isDefault)!==drag.isDefault);
  const beforeId=target.before?.dataset.homeWidgetDefault||target.before?.dataset.homeWidgetPinned;
  const beforeIsDefault=Boolean(target.before?.dataset.homeWidgetDefault);
  const index=placements.findIndex(place=>place.id===beforeId&&Boolean(place.isDefault)===beforeIsDefault);
  if(!drag.isDefault||slot!==drag.id||target.before){
    const placement=drag.isDefault?{id:drag.id,slot,isDefault:true}:{id:drag.id,slot};
    if(drag.half&&target.column)placement.column=target.column;
    placements.splice(index<0?placements.length:index,0,placement);
  }
  saveHomeWidgetLayout(placements);
  requestAnimationFrame(()=>{
    const card=$(`[${drag.isDefault?'data-home-widget-default':'data-home-widget-pinned'}="${drag.id}"]`);
    card?.scrollIntoView({block:'nearest'});
    landHomeWidget(card,liftedBounds);
    if(!drag.ghost)card?.querySelector('[data-home-widget-grab]')?.focus({preventScroll:true});
  });
}

let homeWidgetPress=null, homeWidgetPressTimer, homeWidgetClickBlockedUntil=0;
function clearHomeWidgetPress(){
  clearTimeout(homeWidgetPressTimer);
  homeWidgetPress=null;
}
function homeWidgetHoldArea(target){
  if(!isHomeLayoutEditor())return null;
  if($('#sheet').open)return target.closest('#sheet[data-home-widget-sheet] [data-home-widget-pin]');
  return target.closest('[data-home-widget-grab]');
}
function activateHomeWidgetPress(press){
  if(homeWidgetPress!==press||!press.area.isConnected||!homeWidgetHoldArea(press.area))return;
  clearTimeout(homeWidgetPressTimer);
  press.activated=true;
  homeWidgetClickBlockedUntil=Infinity;
  liftHomeWidget(press.area,press);
}
document.addEventListener('pointerdown',event=>{
  if(!event.isPrimary||event.button!==0)return;
  homeWidgetClickBlockedUntil=0;
  if(homeWidgetDrag)return;
  const area=homeWidgetHoldArea(event.target);
  if(!area)return;
  const press={area,id:event.pointerId,x:event.clientX,y:event.clientY,lastY:event.clientY,activated:false,
    immediate:event.pointerType!=='touch'};
  homeWidgetPress=press;
  if(event.pointerType==='touch')press.scroller=area.closest('#sheet')||window;
  homeWidgetPressTimer=setTimeout(()=>activateHomeWidgetPress(press),170);
});
document.addEventListener('pointermove',event=>{
  const press=homeWidgetPress;
  if(!press||event.pointerId!==press.id)return;
  const dx=event.clientX-press.x,dy=event.clientY-press.y;
  const distance=Math.hypot(dx,dy);
  const sideways=Math.abs(dx)>Math.abs(dy)*1.25;
  if(!press.activated&&!press.scrolling&&distance>7&&(press.immediate||sideways))activateHomeWidgetPress(press);
  const drag=homeWidgetDrag;
  if(drag?.pointer===event.pointerId){
    drag.x=event.clientX;drag.y=event.clientY;
    drag.moved ||= distance>7;
    drag.dirty=true;
    return;
  }
  if(press.activated||(!press.scrolling&&distance<=8))return;
  if(!press.scroller){clearHomeWidgetPress();return;}
  clearTimeout(homeWidgetPressTimer);
  press.scrolling=true;
  press.scroller.scrollBy(0,press.lastY-event.clientY);
  press.lastY=event.clientY;
});
for(const type of ['pointerup','pointercancel'])document.addEventListener(type,event=>{
  const press=homeWidgetPress;
  if(event.pointerId!==press?.id)return;
  const drag=homeWidgetDrag;
  if(press.activated)homeWidgetClickBlockedUntil=performance.now()+300;
  clearHomeWidgetPress();
  if(drag?.pointer!==event.pointerId)return;
  const {clientX:x,clientY:y}=event;
  const moved=drag.moved||Math.hypot(x-press.x,y-press.y)>7;
  const painted=drag.target&&!drag.dirty&&drag.x===x&&drag.y===y;
  // The release can arrive before the frame that previews the last position.
  const target=type==='pointerup'&&moved?(painted?drag.target:homeWidgetDropAt(x,y)):null;
  finishHomeWidgetDrag(target,{reopen:true});
});
document.body.addEventListener('lostpointercapture',event=>{
  if(event.target!==document.body||event.pointerId!==homeWidgetDrag?.pointer)return;
  clearHomeWidgetPress();
  homeWidgetClickBlockedUntil=0;
  finishHomeWidgetDrag(null,{reopen:true});
});
window.addEventListener('scroll',()=>{
  if(homeWidgetPress&&!homeWidgetPress.activated&&!homeWidgetPress.scrolling)clearHomeWidgetPress();
},{capture:true,passive:true});
document.addEventListener('contextmenu',event=>{
  const area=homeWidgetHoldArea(event.target);
  if(!area)return;
  event.preventDefault();
});
document.addEventListener('click',event=>{
  if(!isHomeLayoutEditor()||performance.now()>=homeWidgetClickBlockedUntil||event.detail===0)return;
  event.preventDefault();
  event.stopImmediatePropagation();
},true);
let pendingHomeWidgetRemoval=null;
function askHomeWidgetRemoval(button){
  finishHomeWidgetDrag(null);
  const id=button.dataset.homeWidgetRemove;
  const isDefault=button.hasAttribute('data-home-widget-remove-default');
  if(isDefault&&id==='featured')return;
  pendingHomeWidgetRemoval={id,isDefault};
  confirmPop(`‘${homeWidgetCatalog[id].title}’ 카드를 홈에서 뺄까요?`,
    isDefault?'카드 추가에서 복원할 수 있어요.':'카드 추가에서 다시 추가할 수 있어요.',
    'homewidgetremoveconfirm','홈에서 빼기','취소');
  const sheet=$('#sheet');
  sheet.querySelector('.cfkeep')?.focus();
  sheet.addEventListener('close',()=>{if(!sheet.open)pendingHomeWidgetRemoval=null;},{once:true});
}
actions.homewidgetremoveconfirm=()=>{
  if(!pendingHomeWidgetRemoval)return;
  const {id,isDefault}=pendingHomeWidgetRemoval;
  pendingHomeWidgetRemoval=null;
  $('#sheet').close();
  const placements=homeWidgetPlacements().filter(place=>place.id!==id||Boolean(place.isDefault)!==isDefault);
  saveHomeWidgetLayout(placements,isDefault?[...homeHiddenWidgets(),id]:homeHiddenWidgets());
  $('[data-home-widget-edit]')?.focus({preventScroll:true});
};
document.addEventListener('click',event=>{
  const button=event.target.closest('[data-home-widget-edit],[data-home-widget-remove],[data-home-widget-pin],[data-home-widget-grab],[data-home-widget-drop],[data-home-widget-restore]');
  if(!button||!isHomeLayoutEditor())return;
  if(button.hasAttribute('data-home-widget-edit')){
    finishHomeWidgetDrag(null);
    showHomeWidgets();
  }else if(button.dataset.homeWidgetRemove){
    askHomeWidgetRemoval(button);
  }else if(button.dataset.homeWidgetRestore){
    saveHomeWidgetLayout(homeWidgetPlacements(),homeHiddenWidgets().filter(id=>id!==button.dataset.homeWidgetRestore));
    showHomeWidgets();
    ($('#sheet [data-home-widget-restore]')||$('#sheet .dialoghead button'))?.focus({preventScroll:true});
  }else if(button.hasAttribute('data-home-widget-drop'))finishHomeWidgetDrag({
    node:button.closest('[data-home-widget-slot]'),column:document.body.dataset.homeWidgetKeyboardColumn
  });
  else if(event.detail===0)liftHomeWidget(button);
  else if(button.hasAttribute('data-home-widget-pin')){
    liftHomeWidget(button);
    finishHomeWidgetDrag({node:$('[data-home-widget-slot="end"]')});
  }
});
document.addEventListener('keydown',event=>{
  if(homeWidgetDrag?.half&&event.target.matches?.('[data-home-widget-drop]')&&['ArrowLeft','ArrowRight'].includes(event.key)){
    event.preventDefault();
    document.body.dataset.homeWidgetKeyboardColumn=event.key==='ArrowLeft'?'left':'right';
    return;
  }
  if(event.key!=='Escape'||!isHomeLayoutEditor()||!homeWidgetDrag||$('#sheet').open)return;
  event.preventDefault();
  const {id,isDefault,fromGallery}=homeWidgetDrag;
  finishHomeWidgetDrag(null);
  clearHomeWidgetPress();
  homeWidgetClickBlockedUntil=0;
  const source=fromGallery?$('[data-home-widget-edit]'):
    $(`[${isDefault?'data-home-widget-default':'data-home-widget-pinned'}="${id}"] [data-home-widget-grab]`);
  source?.focus({preventScroll:true});
});
window.addEventListener('pinmap:account-cleared',()=>{
  finishHomeWidgetDrag(null);
  clearHomeWidgetPress();
  homePhotoFrontId=null;
  homePhotoPress=null;
  homePhotoSwipeClick=null;
  homeWidgetClickBlockedUntil=0;
  const sheet=$('#sheet');
  if(sheet.open&&(sheet.hasAttribute('data-home-widget-sheet')||pendingHomeWidgetRemoval))sheet.close();
});

// Android 공유 안내: 실제 설치나 공유 수신이 연결된 것으로 표시하지 않아요.
actions.sharehelp = () => modal('공유로 저장하기', `<div class="home-share-guide">
  <p>안드로이드에서는 별도의 단축어가 필요 없어요.</p>
  <ol><li><b>저장할 콘텐츠에서 공유 누르기</b><span>인스타그램/유튜브 등에서 공유 메뉴를 열어요.</span></li><li><b>공유할 앱에서 핀맵 선택하기</b><span>공유받기 기능이 연결된 핀맵 앱을 설치한 뒤 사용할 수 있어요.</span></li><li><b>핀맵에서 내용 확인 후 저장하기</b><span>카테고리와 메모를 확인해 저장해요.</span></li></ol>
  <p class="home-share-note">현재 웹에서는 공유받기가 연결되지 않았어요. Instagram 링크는 복사해 추가창에 붙여넣고, 다른 콘텐츠는 캡처 화면으로 추가해 주세요.</p>
  <button type="button" data-action="save">Instagram 링크로 저장하기</button>
</div>`);

/* 캘린더 위젯의 날짜를 누르면 그 날짜가 선택된 캘린더로 */
document.addEventListener('click', e => { const d = e.target.closest('[data-calday]'); if (d && page === 'home') { calSel = d.dataset.calday; const date = calSelDate(); calMonth = new Date(date.getFullYear(),date.getMonth(),1); const y = window.scrollY; render(); window.scrollTo(0,y); } });

/* 홈의 캘린더 위젯 · 전체 보기로 들어간 화면: 왼쪽 위 ← 버튼으로 홈으로 */
let backHome = false;
actions.gocal = () => { backHome = true; go('calendar'); };
actions.golib = () => { backHome = true; go('library'); };
actions.backhome = () => { backHome = false; go('home'); };
document.addEventListener('click', e => { if (e.target.closest('.bottomnav [data-page], .rail [data-page]')) backHome = false; }, true);
const backBtn = () => backHome ? `<button class="subback pageback" data-action="backhome" aria-label="홈으로 돌아가기">${icon('back')}</button>` : '';
for (const p of ['calendar', 'library']) { const base = pages[p]; pages[p] = function(){ return backBtn() + base(); }; }

/* ---------- 메인 카드 캐러셀 ----------
   브라우저 스크롤 대신 위치값(pickPos) 하나로 카드 배치를 계산해요.
   · 끌면 손가락을 그대로 따라오고, 놓으면 0.5초 동안 부드럽게 제자리로
   · 처음과 끝이 이어져(무한 반복) 양옆 카드가 항상 보여요
   · 화면을 다시 그려도 보던 카드 그대로, 혼자 움직이지 않아요 */
let pickPos = 0, pickAnim = null, pickDrag = null, pickJustDragged = false,pickInterestKey=null;
function syncPickInterests(){
  const key=JSON.stringify([window.PinmapAccountState?.userId||null,homeInterestIds().slice().sort()]);
  if(key===pickInterestKey)return;
  pickInterestKey=key;pickPos=0;pickDrag=null;
}
const PICK = {scale:0.84, peek:38, dur:520}; // 10/19: 옆 카드 작게 · 가운데 카드 뒤에서 조금만 보이게
const pickTrack = () => document.querySelector('.mainpick');
const pickCount = () => pickTrack()?.children.length || 0;
const wrapIdx = (i, n) => ((Math.round(i) % n) + n) % n;
function pickOffset(i, pos, n){ // 카드 i가 가운데에서 몇 칸 떨어져 있는지 (-n/2 ~ n/2)
  let d = i - pos;
  if (n >= 3) { d = ((d % n) + n) % n; if (d > n / 2) d -= n; }
  return d;
}
function layoutPicks(){
  const track = pickTrack(); if (!track) return;
  const cs = [...track.children], n = cs.length; if (!n) return;
  const w = cs[0].offsetWidth, half = track.clientWidth / 2;
  // 옆 카드(1칸)는 바깥쪽 끝이 peek만큼 보이도록, 2칸째는 그 뒤로 숨어요
  // 옆 카드 바깥쪽 끝 = 가운데 카드 끝 + peek (화면 가장자리에 여백이 남아요)
  const x1 = Math.min(w / 2 + PICK.peek - w * PICK.scale / 2, half - w * PICK.scale / 2);
  cs.forEach((c, i) => {
    const d = pickOffset(i, pickPos, n), a = Math.abs(d), sg = Math.sign(d);
    const k = Math.min(a, 1), sc = 1 - k * (1 - PICK.scale);
    const x = a <= 1 ? d * x1 : sg * (x1 + (a - 1) * x1 * 0.35);
    c.style.transform = `translate3d(${x.toFixed(2)}px,0,0) scale(${sc.toFixed(4)})`;
    // 보조 카드는 흐리고 어둡게 두어 가운데 카드를 강조해요.
    c.style.opacity = a <= 1 ? String((1 - k * 0.18).toFixed(3)) : String(Math.max(0, 0.82 - (a - 1) * 1.6));
    c.style.filter = k > 0.01 ? `brightness(${(1 - k * 0.30).toFixed(3)}) blur(${(k * 2).toFixed(2)}px)` : '';
    c.style.zIndex = String(100 - Math.round(a * 10));
    c.style.visibility = a > 1.7 ? 'hidden' : '';
    c.setAttribute('aria-hidden', a > 0.5 ? 'true' : 'false'); c.tabIndex = track.dataset.placeholder==='true' || a > 0.5 ? -1 : 0;
  });
}
const easeOut = t => 1 - Math.pow(1 - t, 3);
function animatePick(to){
  cancelAnimationFrame(pickAnim);
  const from = pickPos, t0 = performance.now(), dist = Math.abs(to - from);
  if (dist < 0.001) { pickPos = to; layoutPicks(); return; }
  const dur = PICK.dur * Math.min(1, 0.55 + dist * 0.45);
  const step = now => {
    const t = Math.min(1, (now - t0) / dur);
    pickPos = from + (to - from) * easeOut(t); layoutPicks();
    if (t < 1) pickAnim = requestAnimationFrame(step);
    else { const n = pickCount(); pickPos = n >= 3 ? wrapIdx(to, n) : to; layoutPicks(); pickAnim = null; }
  };
  pickAnim = requestAnimationFrame(step);
}
function goPick(target){ // target: 이동할 위치 (현재 위치 기준 가까운 쪽으로)
  const n = pickCount(); if (!n) return;
  const to = n >= 3 ? target : Math.max(0, Math.min(n - 1, target));
  animatePick(to);
}
const renderBeforeHome = render;
render = function(){
  if(!isHomeLayoutEditor())finishHomeWidgetDrag(null);
  cancelAnimationFrame(pickAnim);
  pickAnim=null;
  syncPickInterests();
  renderBeforeHome();
  syncHomeWidgetMaps();
  layoutHomeCategories();
  for(const preview of document.querySelectorAll('[data-home-layout-preview]')){
    for(const child of preview.children){
      if(!child.matches('[data-home-widget-grab],[data-home-widget-remove]'))child.inert=true;
    }
  }
  const n=pickCount();
  if(n)pickPos=n>=3?wrapIdx(pickPos,n):Math.max(0,Math.min(n-1,Math.round(pickPos)));
  layoutPicks();
};
window.addEventListener('resize', layoutPicks);

// 끌어서 넘기기 (터치 · 마우스 공통). 세로로 움직이면 화면 스크롤에 양보해요
document.addEventListener('pointerdown', e => {
  const track = e.target.closest('.mainpick'); if (!track || track.dataset.placeholder==='true' || (e.pointerType === 'mouse' && e.button !== 0)) return;
  cancelAnimationFrame(pickAnim); pickAnim = null;
  pickDrag = {id:e.pointerId, x:e.clientX, y:e.clientY, pos:pickPos, mode:null, track, w:track.children[0]?.offsetWidth || 300, hist:[[performance.now(), e.clientX]]};
});
document.addEventListener('pointermove', e => {
  const d = pickDrag; if (!d || e.pointerId !== d.id) return;
  const dx = e.clientX - d.x, dy = e.clientY - d.y;
  if (!d.mode) {
    if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
    d.mode = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    if (d.mode === 'y') { pickDrag = null; goPick(Math.round(pickPos)); return; }
    try { d.track.setPointerCapture(e.pointerId); } catch {}
    d.track.classList.add('dragging');
  }
  e.preventDefault();
  const n = pickCount(); let pos = d.pos - dx / (d.w * 0.85);
  if (n < 3) { const lo = 0, hi = n - 1; if (pos < lo) pos = lo - (lo - pos) * 0.3; if (pos > hi) pos = hi + (pos - hi) * 0.3; } // 끝에서는 살짝만 늘어나요
  pickPos = pos; layoutPicks();
  d.hist.push([performance.now(), e.clientX]); if (d.hist.length > 6) d.hist.shift();
}, {passive:false});
function endPickDrag(e){
  const d = pickDrag; if (!d || e.pointerId !== d.id) return;
  pickDrag = null;
  if (d.mode !== 'x') return;
  d.track.classList.remove('dragging');
  pickJustDragged = true; setTimeout(() => { pickJustDragged = false; }, 60);
  const [t0, x0] = d.hist[0], v = (e.clientX - x0) / Math.max(1, performance.now() - t0); // px/ms
  const moved = d.pos - pickPos; // +면 다음 카드 쪽
  let target = Math.round(pickPos);
  if (Math.abs(v) > 0.35) target = Math.round(d.pos) + (v < 0 ? 1 : -1);        // 빠르게 튕기면 한 칸
  else if (Math.abs(moved) > 0.18) target = Math.round(d.pos) + (moved < 0 ? 1 : -1) * Math.max(1, Math.round(Math.abs(moved))); // 조금만 끌어도 한 칸
  goPick(target);
}
document.addEventListener('pointerup', endPickDrag);
document.addEventListener('pointercancel', endPickDrag);
// 트랙패드 · 마우스 가로 휠
let wheelAcc = 0, wheelLock = 0;
document.addEventListener('wheel', e => {
  const track=e.target.closest?.('.mainpick');
  if (!track || track.dataset.placeholder==='true' || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
  e.preventDefault();
  if (performance.now() < wheelLock) return;
  wheelAcc += e.deltaX;
  if (Math.abs(wheelAcc) > 40) { goPick(Math.round(pickPos) + (wheelAcc > 0 ? 1 : -1)); wheelAcc = 0; wheelLock = performance.now() + 450; }
}, {passive:false});
// 누르기: 가운데 카드는 상세, 옆 카드는 그 카드로 이동
document.addEventListener('click', e => {
  const card = e.target.closest('.mainpick .pick'); if (!card || card.classList.contains('pick-placeholder')) return;
  if (pickJustDragged) { e.preventDefault(); e.stopImmediatePropagation(); return; }
  const n = pickCount(), i = Number(card.dataset.i), d = pickOffset(i, pickPos, n);
  if (Math.abs(d) > 0.5) { e.preventDefault(); e.stopImmediatePropagation(); goPick(Math.round(pickPos) + Math.round(d)); }
}, true);
document.addEventListener('dragstart', e => { if (e.target.closest?.('.mainpick')) e.preventDefault(); });
document.addEventListener('keydown', e => {
  const track=e.target.closest?.('.mainpick');
  if (!track || track.dataset.placeholder==='true' || !['ArrowLeft','ArrowRight'].includes(e.key)) return;
  e.preventDefault(); goPick(Math.round(pickPos) + (e.key === 'ArrowRight' ? 1 : -1));
  setTimeout(() => pickTrack()?.querySelector('.pick[tabindex="0"]')?.focus(), PICK.dur);
});

/* ---------- 알림: 오른쪽에서 밀려 들어오는 전체 화면 ----------
   noti.js의 목록 · 읽음 처리는 그대로 쓰고, 아래 시트 대신 전체 화면으로 보여줘요 (왼쪽 위 ← 로 닫기) */
const NOTI_KINDS = [['due', '마감 임박'], ['place', '장소'], ['info', '정보']];
const notiKind = n => n.id.startsWith('due') ? 'due' : (n.id === 'near' || n.id === 'pending') ? 'place' : 'info';
function notiPanelHtml(){
  const list = notifications(), isNew = n => !settings.readNoti.includes(n.id);
  const fresh = list.filter(isNew), seen = list.filter(n => !isNew(n));
  const allOff = !settings.notiDeadline && !settings.notiNearby && !settings.notiReminder;
  const row = n => { const x = notiItem(n), unread = isNew(n);
    return `<button type="button" class="ntrow ${unread ? 'unread' : ''}" data-noti="${esc(n.id)}" aria-label="${esc(n.title)}${unread ? ', 안 읽음' : ''}">
      <span class="ntthumb">${x ? libThumb(x) : `<span class="ntemoji">${icon(notiBadge(n))}</span>`}</span>
      <span class="nttext"><b>${esc(n.title)}</b><span class="nttime">${esc(n.time)}</span><span class="ntbody">${esc(n.body)}</span></span>
      ${unread ? '<i class="ntdot" aria-hidden="true"></i>' : ''}</button>`; };
  const group = (label, arr) => arr.length ? `<section class="ntgroup"><h3>${label}</h3>${arr.map(row).join('')}</section>` : '';
  // 2026-11-04: 카테고리(마감 임박, 장소, 정보)별로 묶고, 묶음 안에서는 안 읽은 알림을 먼저 보여줘요
  const byKind = k => [...fresh, ...seen].filter(n => notiKind(n) === k);
  const body = list.length ? NOTI_KINDS.map(([k, label]) => group(label, byKind(k))).join('')
    : `<div class="ntempty">${icon('bell')}<b>${allOff ? '알림이 모두 꺼져 있어요' : '새 알림이 없어요'}</b><p>${allOff ? '알림 설정에서 필요한 알림을 켤 수 있어요.' : '마감 임박, 주변 장소 소식이 생기면 알려드릴게요.'}</p></div>`;
  return `<div class="npwrap">
    <header class="nphead"><button type="button" class="subback npback" data-action="notiback" aria-label="뒤로 가기">${icon('back')}</button><h1>알림${fresh.length ? ` <span>${fresh.length}</span>` : ''}</h1>
      ${fresh.length ? '<button type="button" class="npread" data-action="readall">모두 읽음</button>' : ''}</header>
    <div class="ntlist nplist">${body}</div>
  </div>`;
}
function closeNotiPanel(instant){
  const el = document.getElementById('notipanel'); if (!el) return;
  document.body.classList.remove('notipanel-open');
  if (instant) { el.remove(); return; }
  el.classList.remove('in'); setTimeout(() => el.remove(), 320);
}
notiSheet = function(){
  if ($('#sheet').open) $('#sheet').close();
  let el = document.getElementById('notipanel');
  if (el) { el.innerHTML = notiPanelHtml(); return; } // 열려 있으면 내용만 새로 그려요 (모두 읽음 등)
  el = document.createElement('section');
  el.id = 'notipanel'; el.className = 'ntsheet'; // 알림 시트(detail.css)의 목록 모양을 그대로 써요 el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', '알림');
  el.innerHTML = notiPanelHtml(); document.body.append(el);
  document.body.classList.add('notipanel-open');
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('in')));
  setTimeout(() => el.querySelector('.npback')?.focus(), 50);
};
actions.noti = notiSheet;
actions.notiback = () => closeNotiPanel();
const notiSettingsBase = actions.notisettings;
actions.notisettings = () => { closeNotiPanel(true); notiSettingsBase(); };
// 알림을 누르면 패널을 닫고 해당 화면으로 (이동은 my.js에서 처리)
document.addEventListener('click', e => { if (e.target.closest('#notipanel [data-noti]')) closeNotiPanel(true); }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.getElementById('notipanel')) closeNotiPanel(); });
// 2026-11-27: iOS Safari에서도 누르는 동안(:active) 카테고리 버튼 민트가 보이도록 터치 리스너를 둬요.
document.addEventListener('touchstart',()=>{},{passive:true});

/* 2026-12-01 '관심 맞춤' 칩: 누르면 아래 시트에 지금 반영 중인 관심 키워드와 '바꾸기' 버튼. */
function interestFitSheet(item){
  const cats = (item?homeInterestMatches(item):homeInterestIds()).map(id => PinmapCategories.get(id)).filter(Boolean);
  modal('관심 맞춤으로 보여드려요', `<div class="fitsheet">
    <p class="fitsheet-desc">이 콘텐츠의 분류·키워드가 선택한 관심사와 일치해요.</p>
    <div class="fitsheet-chips" role="list">${cats.map(c => `<span class="prefchip fitsheet-chip" role="listitem"><span class="pm-home-category-art" aria-hidden="true"><span class="pm-chip-fill" style="--pm-chip-icon:url('img/category/${c.id}-chip-fill.svg')"></span></span><b>${esc(c.label.split('·')[0])}</b></span>`).join('')}</div>
    <div class="cfpopbtns fitsheet-btns"><button class="cfok" data-action="close">닫기</button><button class="cfkeep" data-action="fitchange">바꾸기</button></div>
  </div>`);
}
actions.fitchange = () => { $('#sheet').close(); if (typeof kwDraft !== 'undefined') kwDraft = null; go('interestset'); };
document.addEventListener('click', e => {
  const chip = e.target.closest?.('[data-pickfit]');
  if (!chip) return;
  e.preventDefault(); e.stopImmediatePropagation();
  interestFitSheet(items.find(item=>String(item.id)===chip.closest('[data-detail]')?.dataset.detail));
}, true);
