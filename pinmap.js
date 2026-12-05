// 핀맵 · 브라우저 저장, 온보딩, 관심사 기반 홈. 빌드 도구나 외부 API 없이 동작합니다.
const STORAGE = PM_ENV.storageKey;
const LEGACY_KEYS = PM_ENV.development ? [] : ['pinmap.v2', 'pinmap.v1'];

// 온보딩 3단계에서 고르는 관심사 · 활용 목적 (홈 구성에 사용)
const interestOptions = PinmapCategories.all.map(c=>({id:c.id,label:c.label,short:c.label}));
const interestIds = interestOptions.map(x => x.id);
const MAX_INTERESTS = Infinity; // 관심사 키워드 개수 제한 없음
const interestOf = id => interestOptions.find(x => x.id === (PinmapCategories.get(id)?.id || id)) || {short:'',label:'',emoji:''};
let preferences = [], onboardStep = 1, onboardDone = false, onboardDraft = [];

/* ---------- 브라우저 저장 · 이전 버전 변환 ---------- */
// 이전 유형(장소·상품·글·영상)을 새 저장 카테고리로 바꿉니다.
function migrateType(x){
  if (typeIds.includes(x.type)) return x.type;
  if (x.type === '장소') return /전시|팝업/.test(x.category) ? '전시/팝업' : /산책|여행|숙소/.test(x.category) ? '여행' : '맛집/카페';
  return {'상품':'쇼핑','글/영상':'생활 정보'}[x.type] || (x.type === '레시피' ? '레시피' : '기타');
}
// 2026-11-04: 유형 이름의 가운데점(맛집·카페)을 슬래시(맛집/카페)로 바꿨어요. 예전에 저장한 데이터도 같은 이름으로 읽어요.
const fixDots = raw => typeof raw === 'string' ? raw.replace(/(맛집|전시|공부|여행|글)·(카페|팝업|자료|약속|영상)/g, '$1/$2') : raw;
// 2026-11-10 AI 요약 예시 문구를 해요체로 바꿨어요. 이미 저장된 데이터도 같이 바꿔요.
const AI_SUMMARY_FIX = [
  ['큰 창 옆에서 커피 한 잔, 느긋한 오후.','큰 창 옆에서 커피 한 잔과 함께 느긋한 오후를 보내기 좋아요.'],
  ['공간의 분위기를 바꾸는 작은 빛.','공간의 분위기를 바꿔 주는 작은 조명이에요.'],
  ['퇴근 후에도 가볍게 만드는 한 접시.','퇴근 후에도 가볍게 만들 수 있는 한 접시예요.'],
  ['식물과 일상의 사물을 새롭게 보는 시간.','식물과 일상의 사물을 새롭게 볼 수 있는 전시예요.'],
  ['좋아하는 것을 모으고 나만의 언어로.','좋아하는 것을 모아 나만의 언어로 기록하는 방법이에요.'],
  ['도시 한가운데에서 만나는 초록.','도시 한가운데에서 초록을 만날 수 있는 곳이에요.'],
  ['주말 아침, 천천히 먹는 한 접시.','주말 아침에 천천히 먹기 좋은 한 접시예요.'],
  ['창문을 열면 바로 바다가 보이는 곳.','창문을 열면 바로 바다가 보이는 숙소예요.'],
  ['노트북도 들어가는 넉넉한 크기.','노트북도 들어가는 넉넉한 크기예요.'],
  ['좁은 방을 넓게 쓰는 선반 배치.','좁은 방을 넓게 쓰는 선반 배치 방법이에요.'],
  ['학기당 200만 원, 포트폴리오 제출','학기당 200만 원을 지원하고, 포트폴리오를 제출해야 해요.'],
  ['리빙 브랜드 12곳이 모인 2주 팝업','리빙 브랜드 12곳이 2주 동안 모이는 팝업이에요.']
];
const fixSummary = raw => typeof raw === 'string' ? AI_SUMMARY_FIX.reduce((t, [a, b]) => t.split(JSON.stringify(a).slice(1, -1)).join(JSON.stringify(b).slice(1, -1)), raw) : raw;
const validItems = list => Array.isArray(list) && list.every(x => x && Number.isFinite(x.id) && typeof x.title === 'string');
try {
  const saved = PM_ENV.development ? null : JSON.parse(fixSummary(fixDots(localStorage.getItem(STORAGE))));
  if (saved && validItems(saved.items) && saved.items.every(x => typeIds.includes(x.type))) {
    items = saved.items;
    preferences = Array.isArray(saved.preferences) ? [...new Set(saved.preferences.map(x=>PinmapCategories.get(x)?.id).filter(x => interestIds.includes(x)))].slice(0, MAX_INTERESTS) : [];
    onboardDone = saved.onboardDone === true;
    if (saved.settings && typeof saved.settings === 'object') settings = {...settings, ...saved.settings};
  } else {
    // 이전 버전의 저장 콘텐츠는 유지하고, 예시 콘텐츠의 새 정보(가격·기간 등)를 채웁니다.
    for (const key of LEGACY_KEYS) {
      const old = JSON.parse(fixDots(localStorage.getItem(key)));
      if (!old || !validItems(old.items)) continue;
      const samples = new Map(items.map(x => [x.id, x]));
      const migrated = old.items.map(x => {
        const s = samples.get(x.id), type = migrateType(x);
        const m = s ? {...s, ...x, type, category: s.category, art: s.art} : {...x, type, category: x.category && x.category !== x.type ? x.category : shortType(type)};
        if (m.type !== '장소' && !typeOf(m.type).place) delete m.pending;
        return m;
      });
      const ids = new Set(migrated.map(x => x.id));
      items = [...migrated, ...items.filter(x => !ids.has(x.id))];
      break;
    }
  }
} catch { /* 저장 공간을 쓸 수 없는 브라우저에서도 현재 화면에서는 동작합니다. */ }
items.forEach(x => normalizeSavedAt(x));
function persist() {
  items.forEach(x => normalizeSavedAt(x));
  if(PM_ENV.requiresAuth)return globalThis.PinmapAccountState?.persist() ?? Promise.resolve(false);
  if(PM_ENV.development)return;
  try { localStorage.setItem(STORAGE, JSON.stringify({items,preferences,onboardDone,settings})); }
  catch {
    if (persist.warned) return; persist.warned = true;
    if (window.pmNotice) window.pmNotice({title:'지금 화면에서만 보관돼요.', desc:'브라우저 저장 공간을 쓸 수 없어요.<br>창을 닫으면 방금 저장한 내용이 사라질 수 있어요.', okLabel:'확인', cancelLabel:''});
    else toast('브라우저 저장 공간을 쓸 수 없어서 지금 화면에서만 보관해요.');
  }
}
afterChange = persist;

/* ---------- 관심사 기반 홈 ---------- */
// 홈 상단에서 고른 메인 동네 근처의 저장 장소 (place.js의 inMainPlace)
const nearPlaces = () => readyPlaces().filter(x => distanceOf(x) < 999 && inMainPlace(x)).sort((a,b) => distanceOf(a)-distanceOf(b));
const homeSections = {
  nearby: () => ({
    title:'지금 내 주변, 저장해둔 곳', sub:`${esc(mainPlace())} 기준 가까운 순`,
    more:'data-page="map"', moreLabel:'지도',
    hero:{title: nearPlaces().length ? '가까이에 저장한 곳' : '이 동네 저장 장소 모으기', desc: nearPlaces().length ? `${esc(mainPlace())} 근처에 저장한 장소 ${nearPlaces().length}곳` : `${esc(mainPlace())} 근처에는 아직 저장한 장소가 없어요`, btn:'지도에서 보기', attr:'data-page="map"'},
    list: nearPlaces()
  }),
  plan: () => ({
    title:'계획에 바로 쓰는 콘텐츠', sub:'마감이 있는 일정과 주말/여행 후보',
    more:'data-collection="이번 주말 성수"', moreLabel:'모음',
    hero:{title:'주말엔 저장해둔 성수로', desc:'카페부터 전시까지, 모아둔 후보로 하루를 계획해요.', btn:'모아둔 콘텐츠 보기', attr:'data-collection="이번 주말 성수"'},
    list: items.filter(x => !x.pending && (x.collection==='이번 주말 성수' || x.type==='여행' || x.deadline)).sort((a,b) => (b.deadline?1:0)-(a.deadline?1:0))
  }),
  shop: () => ({
    title:'사고 싶었던 것', sub:'장바구니 대신 저장해둔 상품',
    more:'data-libfilter="쇼핑"', moreLabel:'쇼핑', gallery:true,
    hero:{title:'사고 싶던 물건 모아보기', desc:'저장해둔 상품의 가격과 구매처를 한곳에서.', btn:'쇼핑 모아보기', attr:'data-libfilter="쇼핑"'},
    list: items.filter(x => x.type==='쇼핑')
  }),
  food: () => ({
    title:'오늘 뭐 먹지?', sub:'저장한 맛집/카페와 레시피',
    more:'data-libfilter="맛집/카페"', moreLabel:'맛집/카페',
    hero:{title:'나만의 맛집 리스트', desc:'저장한 맛집/카페와 레시피를 모았어요.', btn:'맛집/카페 보기', attr:'data-libfilter="맛집/카페"'},
    list: items.filter(x => !x.pending && (x.type==='맛집/카페' || x.type==='레시피'))
  }),
  study: () => ({
    title:'다시 볼 공부/자료', sub:'저장해둔 생활 정보와 레퍼런스',
    more:'data-libfilter="생활 정보"', moreLabel:'생활 정보', gallery:true,
    hero:{title:'공부 자료 모아뒀어요', desc:'나중에 보려던 글과 영상을 다시 꺼내 보세요.', btn:'자료 보기', attr:'data-libfilter="생활 정보"'},
    list: items.filter(x => x.type==='생활 정보' || x.type==='기타')
  }),
  idea: () => ({
    title:'영감이 필요할 때', sub:'레시피부터 생활 정보까지, 일상의 아이디어',
    more:'data-collection="일상에 영감"', moreLabel:'모음', gallery:true,
    hero:{title:'막힐 때 보는 영감 모음', desc:'저장해둔 아이디어로 새로운 하루를 시작해요.', btn:'영감 모음 보기', attr:'data-collection="일상에 영감"'},
    list: items.filter(x => x.collection==='일상에 영감' || x.type==='생활 정보')
  }),
  later: () => ({
    title:'다시 꺼내볼 때가 됐어요', sub:'저장한 지 오래된 콘텐츠부터',
    more:'data-page="library"', moreLabel:'컬렉션',
    hero:{title:'잊고 있던 저장 꺼내기', desc:'오래전에 담아둔 콘텐츠를 모았어요.', btn:'컬렉션 보기', attr:'data-page="library"'},
    list: [...items].reverse()
  })
};
// 마감 임박 배너: 현재 위치 바로 아래, 홈 제목 위에 표시합니다.
const dday = x => Number(String(x.deadline||'').replace(/\D/g,'')) || 99;
function dueBar() {
  const due = items.filter(x => x.deadline).sort((a,b) => dday(a)-dday(b));
  if (!due.length || dueDismissed) return '';
  const x = due[0];
  return `<div class="duebar" role="status"><button class="duemain" data-detail="${x.id}"><span class="duebadge">${esc(x.deadline)}</span><span class="duetext"><b>${esc(x.title)}</b><small>마감이 얼마 남지 않았어요${due.length>1?`, 외 ${due.length-1}개`:''}</small></span>${icon('arrow')}</button><button class="dueclose" data-action="duedismiss" aria-label="마감 임박 알림 닫기">${icon('close')}</button></div>`;
}
// 홈에서 지금 보고 있는 관심사 (저장하지 않아요 · 앱을 다시 열면 기본값으로 돌아와요)
let homeViewIds = null;
const homeView = () => (homeViewIds ??= [...preferences]);
actions.homeintreset = () => { homeViewIds = null; render(); };
document.addEventListener('click', e => {
  const b = e.target.closest('[data-homeint]'); if (!b) return;
  const id = b.dataset.homeint, v = homeView();
  if (v.includes(id) && v.length === 1) { toast('관심사를 하나 이상 선택해 주세요.'); return; }
  if (!v.includes(id) && v.length >= MAX_INTERESTS) { toast(`관심사는 한 번에 최대 ${MAX_INTERESTS}개까지 볼 수 있어요.`); return; }
  homeViewIds = v.includes(id) ? v.filter(x => x !== id) : [...v, id];
  const y = window.scrollY; render(); window.scrollTo(0, y);
});
/* ---------- 전체 화면 온보딩 (4단계) ---------- */
const photo = (kind, cls='') => `<div class="ob-tile photo ${cls}">${art(kind)}</div>`;
const loader = text => `<div class="ob-loader" role="status"><span class="pm-spinner" aria-hidden="true"></span><p>${text}</p></div>`;
// 같은 휴대폰 화면에서 콘텐츠 → 공유 메뉴 → 핀맵 선택을 차례로 보여줘요.
function onboardPhone(stage){
  const feed = `<div class="ob-phone-app"><img src="img/logo-instagram.png" alt=""><b>Instagram</b>${icon('more')}</div>
    <div class="ob-phone-posthead"><i></i><span>daily.place</span></div>
    <img class="ob-phone-photo" src="img/cafe.jpg" alt="">
    <div class="ob-phone-toolbar">${icon('heart')}${icon('comment')}<span class="${stage === 1 ? 'ob-phone-highlight' : ''}"><img src="${PM_IMG.send}" alt=""></span><span class="ob-phone-bookmark">${icon('bookmark')}</span></div>
    <div class="ob-phone-lines"><i></i><i></i></div>`;
  const sharing = stage === 2 ? `<div class="ob-phone-dim"></div><div class="ob-phone-sheet"><i class="ob-phone-grip"></i><b>게시물 공유</b>
    <div class="ob-phone-people"><i></i><i></i><i></i></div>
    <div class="ob-phone-options"><span>${icon('link')}<small>링크 복사</small></span><span class="ob-phone-selected">${icon('share')}<small>공유하기</small></span><span>${icon('comment')}<small>메시지</small></span></div></div>` : stage === 3 ? `<div class="ob-phone-dim"></div><div class="ob-phone-sheet ob-phone-system"><i class="ob-phone-grip"></i><div class="ob-phone-preview"><img src="img/cafe.jpg" alt=""><span>마음에 드는 콘텐츠<small>instagram.com</small></span></div>
    <div class="ob-phone-options"><span><img src="img/logo-instagram.png" alt=""><small>Instagram</small></span><span class="ob-phone-selected"><img src="img/pinmap-symbol-splash.svg" alt=""><small>핀맵</small></span><span>${icon('more')}<small>더보기</small></span></div><div class="ob-phone-copy">${icon('link')} 링크 복사</div></div>` : '';
  return `<div class="ob-phone-stage ob-phone-crop ob-phone-crop${stage}" aria-hidden="true"><div class="ob-phone"><div class="ob-phone-status"><b>9:41</b><i></i><span>▮▮ ▰</span></div><div class="ob-phone-feed">${feed}</div>${sharing}<i class="ob-phone-home"></i></div></div>`;
}
// 2026-11-23: 저장 방법은 휴대폰 한 대 안에서 눌리고 시트가 올라오며 저장되는 과정으로 보여줘요.
const OB_DEMO = [
  ['콘텐츠 발견', 'SNS를 보다가 마음에 드는 콘텐츠를 발견해요'],
  ['공유하기', '게시물 아래의 공유하기 버튼을 눌러요'],
  ['핀맵으로 보내기', '[핀맵]을 고르면 바로 저장돼요'],
  ['저장 완료', '저장한 콘텐츠는 핀맵에서 다시 찾아볼 수 있어요']
];
function onboardDemoPhone(){
  const feed = `<div class="ob-phone-app"><img src="img/logo-instagram.png" alt=""><b>Instagram</b>${icon('more')}</div>
    <div class="ob-phone-posthead"><i></i><span>daily.place</span></div>
    <img class="ob-phone-photo" src="img/cafe.jpg" alt="">
    <div class="ob-phone-toolbar">${icon('heart')}${icon('comment')}<span class="ob-demo-send"><img src="${PM_IMG.send}" alt=""></span><span class="ob-phone-bookmark">${icon('bookmark')}</span></div>
    <div class="ob-phone-lines"><i></i><i></i></div>`;
  const share = `<div class="ob-phone-sheet ob-demo-share"><i class="ob-phone-grip"></i><b>게시물 공유</b>
    <div class="ob-phone-people"><i></i><i></i><i></i></div>
    <div class="ob-phone-options"><span>${icon('link')}<small>링크 복사</small></span><span class="ob-phone-selected ob-demo-tap">${icon('share')}<small>공유하기</small></span><span>${icon('comment')}<small>메시지</small></span></div></div>`;
  const system = `<div class="ob-phone-sheet ob-phone-system ob-demo-system"><i class="ob-phone-grip"></i><div class="ob-phone-preview"><img src="img/cafe.jpg" alt=""><span>마음에 드는 콘텐츠<small>instagram.com</small></span></div>
    <div class="ob-phone-options"><span><img src="img/logo-instagram.png" alt=""><small>Instagram</small></span><span class="ob-phone-selected ob-demo-tap"><img src="img/pinmap-symbol-splash.svg" alt=""><small>핀맵</small></span><span>${icon('more')}<small>더보기</small></span></div><div class="ob-phone-copy">${icon('link')} 링크 복사</div></div>`;
  const saved = `<div class="ob-demo-saved"><img src="img/pinmap-symbol-splash.svg" alt="">핀맵에 저장했어요</div>`;
  return `<div class="ob-phone-stage ob-phone-crop ob-demo-stage" aria-hidden="true"><div class="ob-phone"><div class="ob-phone-status"><b>9:41</b><i></i><span>▮▮ ▰</span></div><div class="ob-phone-feed">${feed}</div><div class="ob-phone-dim ob-demo-dim"></div>${share}${system}${saved}<i class="ob-phone-home"></i></div></div>`;
}
const OB_SLIDES = [
  ['콘텐츠 발견', 'SNS를 보다가 마음에 드는 콘텐츠를 발견해요'],
  ['공유하기', '게시물 아래의 공유하기 버튼을 눌러요'],
  ['핀맵으로 보내기', '[핀맵]을 고르면 바로 저장돼요']
];
// 가로 카드: 지금 보이는 카드 번호, 다음 카드로 넘기기, 점 표시 갱신
function obSlideIndex(list){ const slides = list.querySelectorAll('.ob-slide'); if (slides.length < 2) return 0; const step = slides[1].offsetLeft - slides[0].offsetLeft; return Math.max(0, Math.min(slides.length - 1, Math.round(list.scrollLeft / step))); }
function obSyncDots(list){ const i = obSlideIndex(list); list.closest('.ob-carousel')?.querySelectorAll('.ob-dots i').forEach((d, n) => d.classList.toggle('on', n === i)); }
function obSlideNext(){
  const list = document.querySelector('#onboarding .ob-slides'); if (!list) return false;
  const slides = list.querySelectorAll('.ob-slide'), i = obSlideIndex(list);
  if (i >= slides.length - 1) return false;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  list.scrollTo({left: slides[i + 1].offsetLeft - slides[0].offsetLeft, behavior: reduce ? 'auto' : 'smooth'});
  return true;
}
document.addEventListener('scroll', e => { if (e.target?.classList?.contains('ob-slides')) obSyncDots(e.target); }, true);
// 2026-11-23: 저장 방법 데모는 2.4초마다 다음 장면으로 넘어가요(끝나면 처음부터). 화면을 누르면 6초 멈춰요.
let obAuto = null, obHoldUntil = 0;
function obDemoStep(demo, stage){
  demo.dataset.stage = String(stage);
  const [title, desc] = OB_DEMO[stage - 1];
  const num = demo.querySelector('.ob-num'), t = demo.querySelector('.ob-demo-title'), d = demo.querySelector('.ob-demo-desc');
  if (num) num.textContent = stage; if (t) t.textContent = title; if (d) d.textContent = desc;
  demo.querySelectorAll('.ob-dots i').forEach((dot, i) => dot.classList.toggle('on', i === stage - 1));
}
function obAutoplay(){
  clearInterval(obAuto); // 온보딩을 새로 열면 1단계부터 제 시간만큼 보여줘요.
  obAuto = setInterval(() => {
    if (Date.now() < obHoldUntil || document.hidden) return;
    document.querySelectorAll('.ob-demo:not(.howtobody .ob-demo)').forEach(demo => obDemoStep(demo, (Number(demo.dataset.stage) || 1) % OB_DEMO.length + 1));
  }, 2400);
}
document.addEventListener('pointerdown', e => { if (e.target.closest?.('.ob-demo')) obHoldUntil = Date.now() + 6000; }, true);
obAutoplay();
// 2026-11-23: 2/2 관심사는 목적별 8묶음으로 보여줘요. '분류보류'는 AI가 쓰는 칸이라 고르는 목록에서 빼요.
// 2026-11-23: 카테고리 하나씩이 아니라 묶음 단위로 골라요. 고른 묶음의 카테고리가 모두 관심사로 저장돼요(아이콘은 묶음의 대표 카테고리).
const obGroupCount = () => OB_GROUPS.filter(([, ids]) => ids.every(id => onboardDraft.includes(id))).length;
const OB_GROUPS = [
  ['맛집/카페', ['food', 'cafe']],
  ['나들이', ['nature', 'travel', 'stay']],
  ['문화/체험', ['exhibition', 'festival', 'activity']],
  ['쇼핑/스타일', ['fashion', 'beauty', 'interior']],
  ['건강/가족', ['fitness', 'pets', 'family']],
  ['배움/일', ['learning', 'career', 'finance']],
  ['생활/디지털', ['life', 'tech']],
  ['즐길 거리', ['creative', 'recipe', 'media', 'humor']]
];
// 2026-11-27: Figma 옵션 카드처럼 항목이 셋 이상이면 앞의 두 개를 첫 줄, 나머지를 둘째 줄에 둬요.
const obGroupDesc = ids => { const names = ids.map(id => interestOptions.find(o => o.id === id)?.label).filter(Boolean); return names.length > 2 ? `${names.slice(0, 2).join(', ')},<br>${names.slice(2).join(', ')}` : names.join(', '); };
function onboardScreen() {
  const s = onboardStep;
  // 2026-11-04: 세 단계를 세로 카드 대신 가로로 넘기는 큰 카드(레퍼런스: 라벨 칩 + 큰 이미지 + 점 표시)로 보여줘요.
  if (s === 1) return `
    <h1 class="ob-title" tabindex="-1">마음에 드는 콘텐츠를<br><em>발견</em>했나요?</h1>
    <div class="ob-carousel ob-demo" data-stage="1">
      <ol class="ob-slides" aria-label="저장하는 방법">
        <li class="ob-slide" aria-live="polite">
          <span class="ob-chip"><span class="ob-num">1</span><span class="ob-demo-title">${OB_DEMO[0][0]}</span></span>
          ${onboardDemoPhone()}
          <p class="ob-slide-desc ob-demo-desc">${OB_DEMO[0][1]}</p>
        </li>
      </ol>
      <div class="ob-dots" aria-hidden="true">${OB_DEMO.map((_, i) => `<i class="${i === 0 ? 'on' : ''}"></i>`).join('')}</div>
    </div>
    <div class="ob-actions"><button class="filled ob-next" data-ob="next">다음</button></div>`;
  if (s === 2) return `
    <h1 class="ob-title ob-mixtitle" tabindex="-1"><b>저장한 콘텐츠</b>를<br>언제 다시 찾아보나요?</h1>
    <p class="ob-desc">고른 키워드의 콘텐츠를 홈에서 먼저 보여 드려요.<br>여러 개를 골라도 돼요<span class="ob-pickcount" aria-live="polite">${obGroupCount() ? `${obGroupCount()}개 선택했어요` : ''}</span></p>
    <div class="ob-options ob-groupcards" role="group" aria-label="관심사, 활용 목적">
      ${OB_GROUPS.map(([title, ids], i) => { const on = ids.every(id => onboardDraft.includes(id)); return `<button class="ob-option ob-groupcard ${on?'on':''}" role="checkbox" aria-checked="${on}" data-ob-group="${i}"><span class="ob-emoji" aria-hidden="true">${PinmapCategories.icon(ids[0],on)}</span><span class="ob-grouptext"><span class="ob-label">${title}</span><small>${obGroupDesc(ids)}</small></span></button>`; }).join('')}
    </div>
    <div class="ob-actions"><button class="filled ob-next" data-ob="next">${onboardPreview ? '종료하기' : '시작하기'}</button></div>`;
  // 마지막 화면: 문구 없이, 저장 카드에서 핀맵으로 점이 하나씩 채워지며 이어지는 애니메이션
  return '';
}
// 데스크톱 미리보기 안에서도 현재 보이는 창 높이에 안내 화면을 맞춰요.
function fitOnboardingViewport(){
  const el = $('#onboarding'); if (!el) return;
  let height = window.innerHeight;
  // 2026-11-23: 휴대폰 틀 iframe은 창 크기에 맞춰 통째로 축소되므로 바깥 창 높이와 비교하지 않아요 (버튼이 맨 아래에서 떠 보이던 문제).
  el.style.setProperty('--ob-viewport', `${height}px`);
  const stages = [...el.querySelectorAll('.ob-phone-stage')];
  const imageHeight = stages.length ? Math.min(...stages.map(stage => stage.clientHeight)) : 100;
  const zoom = Math.max(.6, Math.min(2, imageHeight / 54));
  el.style.setProperty('--ob-phone-zoom', String(zoom / .82));
  // 가로 카드 안의 휴대폰은 잘라내지 않고 이미지 영역 높이에 맞춰 통째로 보여줘요 (휴대폰 원본 높이 246px 기준).
  const slideStage = el.querySelector('.ob-slide .ob-phone-stage');
  if (slideStage) el.style.setProperty('--ob-slide-zoom', String(Math.max(.8, Math.min(1.8, (slideStage.clientHeight - 24) / 240))));
}
window.addEventListener('resize', fitOnboardingViewport);
try {
  if (window.parent !== window) {
    window.parent.addEventListener('resize', fitOnboardingViewport);
    window.addEventListener('pagehide', () => window.parent.removeEventListener('resize', fitOnboardingViewport));
  }
} catch {}
document.fonts?.ready.then(fitOnboardingViewport);
function drawOnboarding() {
  const el = $('#onboarding');
  if (!el) return;
  el.innerHTML = `<div class="ob-screen step${onboardStep+1}${onboardPreview ? ' ob-preview' : ''}">
    <div class="ob-top">
      <div class="ob-topleft"></div>
      ${onboardPreview ? '<button class="ob-skip" data-ob="exit">종료하기</button>' : '<button class="ob-skip" data-ob="skip">건너뛰기</button>'}
    </div>
    ${onboardScreen()}
  </div>`;
  fitOnboardingViewport();
  obAutoplay();
  el.scrollTop = 0;
  el.querySelector('.ob-title')?.focus?.();
}
let onboardPreview = false; // 이용 가이드 > 온보딩 다시 보기: 고른 관심사를 반영하지 않고, 끝나면 가이드로
let onboardFull = false; // 처음부터 본 온보딩일 때만 끝나고 튜토리얼을 보여줘요
let onboardFinishing = false;
function openOnboarding(step = 1) {
  onboardFinishing = false;
  onboardFull = step === 1; onboardPreview = false;
  onboardDraft = onboardFull ? [] : [...preferences];
  // 2026-11-30 사용자 요청: '마음에 드는 콘텐츠를 발견했나요?'(1단계) 화면을 없애고 관심사 고르기 한 화면만 보여줘요.
  onboardStep = 2;
  if ($('#sheet').open) $('#sheet').close();
  let el = $('#onboarding');
  if (!el) {
    el = document.createElement('section');
    el.id = 'onboarding';
    el.setAttribute('role','dialog');
    el.setAttribute('aria-modal','true');
    el.setAttribute('aria-label','핀맵 시작하기');
    document.body.append(el);
  }
  document.body.classList.add('onboarding-open');
  $('#app').inert = true;
  drawOnboarding();
}
function closeOnboarding() {
  $('#onboarding')?.remove();
  document.body.classList.remove('onboarding-open');
  $('#app').inert = false;
}
async function finishOnboarding() {
  if (onboardPreview) { onboardPreview = false; closeOnboarding(); go('guide'); return; }
  if (onboardFinishing) return;
  onboardFinishing = true;
  onboardDone = true;
  const saved = await persist();
  if (!saved) { onboardDone = false; onboardFinishing = false; return; }
  closeOnboarding();
  go('home');
  // 2026-11-23: 온보딩이 끝나도 코치마크는 띄우지 않아요.
  if (!onboardFull && preferences.length) toast('관심사 기본값을 바꿨어요.');
}
intro = function() { openOnboarding(1); };
// 온보딩 다시 보기 (처음 온보딩과 같은 화면이지만 연습용: 관심사 저장 안 함 · 끝나면 이용 가이드)
function openOnboardingPreview(){ openOnboarding(1); onboardPreview = true; onboardFull = false; onboardDraft = []; drawOnboarding(); }

actions.interests = () => openOnboarding(2);

document.addEventListener('click',e=>{
  const groupCard=e.target.closest('[data-ob-group]');
  if(groupCard){
    const ids=OB_GROUPS[Number(groupCard.dataset.obGroup)]?.[1]||[];
    const on=!ids.every(id=>onboardDraft.includes(id));
    onboardDraft=on?[...new Set([...onboardDraft,...ids])]:onboardDraft.filter(id=>!ids.includes(id));
    groupCard.classList.toggle('on',on);groupCard.setAttribute('aria-checked',on);
    const pictogram=groupCard.querySelector('.ob-emoji');if(pictogram)pictogram.innerHTML=PinmapCategories.icon(ids[0],on);
    const count=document.querySelector('#onboarding .ob-pickcount');if(count)count.textContent=obGroupCount()?`${obGroupCount()}개 선택했어요`:'';
    window.PinmapFx?.replay(groupCard,'pm-press');if(on)window.PinmapFx?.replay(pictogram,'pm-pop');window.PinmapFx?.replay(count,'pm-roll');
    return;
  }
  const choice=e.target.closest('[data-ob-interest]');
  if(choice){
    const id=choice.dataset.obInterest;
    if(!onboardDraft.includes(id)&&onboardDraft.length>=MAX_INTERESTS){toast(`관심사는 최대 ${MAX_INTERESTS}개까지 고를 수 있어요.`);return;}
    onboardDraft=onboardDraft.includes(id)?onboardDraft.filter(v=>v!==id):[...onboardDraft,id];
    const on=onboardDraft.includes(id);
    choice.classList.toggle('on',on);choice.setAttribute('aria-checked',on);
    const pictogram=choice.querySelector('.ob-emoji');if(pictogram)pictogram.innerHTML=typeof PinmapCategories!=='undefined'?PinmapCategories.icon(id,on):(window.obIcon?obIcon(id,on):'');
    const count=document.querySelector('#onboarding .ob-pickcount');if(count)count.textContent=onboardDraft.length?`${onboardDraft.length}개 선택했어요`:'';
    window.PinmapFx?.replay(choice,'pm-press');if(on)window.PinmapFx?.replay(pictogram,'pm-pop');window.PinmapFx?.replay(count,'pm-roll');
    
    
    return;
  }
  const step=e.target.closest('[data-ob]');
  if(!step)return;
  const v=step.dataset.ob;
  if(v==='exit'&&onboardPreview){void finishOnboarding();return;}
  if(v==='skip'){if(onboardFull&&!onboardPreview)preferences=[...onboardDraft];homeViewIds=null;void finishOnboarding();return;}
  if(v==='back'){onboardStep=Math.max(1,onboardStep-1);drawOnboarding();return;}
  if(v==='next'){
    if(onboardStep===2){if(!onboardPreview){preferences=[...onboardDraft];homeViewIds=null;}void finishOnboarding();return;}
    onboardStep=Math.min(2,onboardStep+1);drawOnboarding();
  }
});
render();
// 로그인 계정의 저장된 상태를 읽은 뒤 auth-app.js가 첫 방문 온보딩을 엽니다.

// 추천 카드 넘길 때 아래 점 표시 갱신
document.addEventListener('scroll', e => {
  const car = e.target.closest?.('.herocar'); if (!car) return;
  const i = Math.round(car.scrollLeft / (car.firstElementChild?.offsetWidth + 10 || 1));
  car.nextElementSibling?.querySelectorAll('i').forEach((d, k) => d.classList.toggle('on', k === i));
}, true);

