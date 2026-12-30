// 2026-12-05 Figma 'Pinmap / Companion / route' Style=Fill — 마이 바로가기 누를 때 잠깐 보여 주는 면 아이콘
const myRouteFillIcon = () => `<svg class="my-route-fill" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7 5H15C16.0609 5 17.0783 5.42143 17.8284 6.17157C18.5786 6.92172 19 7.93913 19 9C19 10.0609 18.5786 11.0783 17.8284 11.8284C17.0783 12.5786 16.0609 13 15 13H9C8.20435 13 7.44129 13.3161 6.87868 13.8787C6.31607 14.4413 6 15.2044 6 16C6 16.7956 6.31607 17.5587 6.87868 18.1213C7.44129 18.6839 8.20435 19 9 19H17" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M7.7 5A2.7 2.7 0 1 0 2.3 5 2.7 2.7 0 0 0 7.7 5ZM21.7 19A2.7 2.7 0 1 0 16.3 19 2.7 2.7 0 0 0 21.7 19Z" fill="currentColor"/></svg>`;
if (typeof document !== 'undefined') {
  const myQuickRelease = () => document.querySelectorAll('.myv2-quick-item.is-pressed').forEach(b => b.classList.remove('is-pressed'));
  document.addEventListener('pointerdown', e => { const b = e.target.closest?.('.myv2-quick-item'); if (b) b.classList.add('is-pressed'); });
  ['pointerup','pointercancel','pointerleave'].forEach(t => document.addEventListener(t, () => setTimeout(myQuickRelease, 140), true));
}
// 마이 페이지 (프로필 · 온보딩 설정 · 모음 · 환경설정) + 알림
// interestOf, preferences, openOnboarding, STORAGE는 pinmap.js에 있고, 화면을 그릴 때 사용합니다.

/* ---------- 알림 ---------- */
// 설정에서 켠 알림만 만들어요.
// 일정 알림 켜짐 여부는 계정에 저장되는 id(backendId)로 기억해요.
const notiItemKey = x => String(x?.backendId ?? x?.id ?? '');
const hasSchedule = x => !!x && ((typeof calEventEntries === 'function' && calEventEntries(x).length > 0) || (typeof calDue === 'function' ? !!calDue(x) : !!x.deadline));
const dueNum = x => Number(String(x.deadline || '').replace(/\D/g, '')); // 'D-3' → 3 (calendar.js보다 먼저 쓰일 수 있어 따로 둬요)
function notifications(){
  const list = [];
  // 달력은 시작일과 종료일을 모두 표시하지만, 마감 알림은 종료일만 알립니다.
  const dates=settings.notiDeadline
    ? (typeof calDueList==='function'?calDueList().filter(x=>!x.eventCandidate&&calDue(x)>=calToday):items.filter(x=>x.deadline))
    : [];
  const seenEvents=new Set();
  // 2026-12-05: 마감 알림은 콘텐츠 상세에서 종 버튼으로 알림을 켠 일정만 보내요.
  const notiOnItems=new Set(settings.notiItems||[]);
  const evKey=e=>e.eventDate+'-'+String(e.title||'').normalize('NFKC').toLocaleLowerCase('ko').replace(/[^\p{L}\p{N}]/gu,'');
  // 같은 전시를 두 게시물로 저장했으면 달력에는 하나만 남으므로, 어느 쪽에서 알림을 켜도 알려드려요.
  const notiOnEvents=new Set(items.filter(item=>notiOnItems.has(notiItemKey(item))).flatMap(item=>typeof calEventEntries==='function'?calEventEntries(item).map(evKey):[]));
  dates.forEach(x=>{
    const source=items.find(item=>item.id===x.id)||x,days=typeof calDays==='function'?calDays(x):dueNum(x);
    if(!notiOnItems.has(notiItemKey(source))&&!(x.eventDate&&notiOnEvents.has(evKey(x))))return;
    if(days>3 || x.dueLabel==='행사 시작')return;
    const dateKey=x.eventDate||x.deadline;
    const eventKey=x.eventDate ? dateKey+'-'+String(x.title||'').normalize('NFKC').toLocaleLowerCase('ko').replace(/[^\p{L}\p{N}]/gu,'') : '';
    if(eventKey&&seenEvents.has(eventKey))return;
    if(eventKey)seenEvents.add(eventKey);
    list.push({id:'due-'+(source.backendId??source.id)+'-'+dateKey+'-'+(x.dueLabel||''),emoji:'⏰',
      title:['마감',days===0?'오늘':`D-${days}`,x.title].join(' '),body:(x.period?x.period+' 운영, ':'')+'끝나기 전에 확인해 보세요.',
      time:typeof calDue==='function'&&calDue(x)?fmtDay(calDue(x)):'다가오는 일정',detail:source.id});
  });
  if (settings.notiNearby) {
    const near = readyPlaces().filter(x => distanceOf(x) < 999).sort((a,b) => distanceOf(a)-distanceOf(b));
    if (near.length) list.push({id:'near', emoji:'📍', title:`${settings.placeLabels?.[mainPlace()]||mainPlace()||'선택한 지역'} 주변 저장 장소 ${near.length}곳`, body:`${near[0].title} 외, 선택한 지역에 저장한 장소예요.`, time:'저장한 지역 기준', page:'map'});
  }
  if (settings.notiReminder && items.length) {
    const old = items[items.length-1];
    list.push({id:'remind-'+(old.backendId??old.id), emoji:'🔖', title:'잊고 있던 저장, 다시 볼까요?', body:`${old.title}, ${savedAgo(old)} 저장`, time:savedAgo(old), detail:old.id});
  }
  return list;
}
unreadCount = () => notifications().filter(n => !settings.readNoti.includes(n.id)).length;

function notiSheet(){
  const list = notifications(), allOff = !settings.notiDeadline && !settings.notiNearby && !settings.notiReminder;
  const rows = list.map(n => { const unread = !settings.readNoti.includes(n.id);
    return `<button class="notirow ${unread?'unread':''}" data-noti="${esc(n.id)}"><span class="notiemoji" aria-hidden="true">${n.emoji}</span><div><b>${esc(n.title)}</b><p>${esc(n.body)}</p><small>${n.time}${unread?', 새 알림':''}</small></div></button>`; }).join('');
  modal('알림', `${rows ? `<div class="notilist">${rows}</div>` : `<div class="empty small"><p class="muted">${allOff?'알림이 모두 꺼져 있어요.':'새 알림이 없어요.'}</p></div>`}
    <div class="dialogactions">${list.some(n=>!settings.readNoti.includes(n.id))?'<button class="textbtn" data-action="readall">모두 읽음</button>':''}<button class="tonal" data-action="notisettings">알림 설정</button></div>`);
}
const markRead = ids => { settings.readNoti = [...new Set([...settings.readNoti, ...ids])]; afterChange(); };

/* ---------- 마이 페이지 ---------- */
const sw = (key, label, desc) => `<label class="setrow"><div><b>${label}</b><small>${desc}</small></div><input type="checkbox" role="switch" data-setting="${key}" ${settings[key]?'checked':''}><i class="sw t-toggle" data-on="${!!settings[key]}" aria-hidden="true"><span class="t-toggle-thumb"></span></i></label>`;
// 마이: 첫 화면은 요약만 · 자세한 설정은 누르면 아래에서 올라오는 시트에서 바꿔요
const myRow = (act, emoji, label, value='') => `<button class="mrow" data-action="${act}"><span class="mrico" aria-hidden="true">${emoji}</span><span class="mrlabel">${label}</span>${value ? `<span class="mrval">${value}</span>` : ''}${icon('chevron')}</button>`;
pages.my = function(){
  window.PinmapBilling?.maybeRefresh();
  const billing = window.PinmapBilling?.view();
  const quota = billing?.account;
  const quotaLimit = quota?.active ? 300 : 50;
  const quotaUsed = Number.isInteger(quota?.used) ? Math.max(0,Math.min(quota.used,quotaLimit)) : null;
  const quotaPercent = quotaUsed === null ? 0 : Math.round(quotaUsed / quotaLimit * 100);
  const quotaTitle = quota?.active ? '월간 이용권 분석' : '무료 분석';
  const quotaDetail = PM_ENV.requiresAuth ? billing?.error ? '사용량을 불러오지 못했어요.' : quotaUsed === null ? '사용량을 확인하고 있어요.' : `${quotaUsed}회 사용, ${Math.max(0,quotaLimit-quotaUsed)}회 남음` : '로그인하면 사용량을 확인할 수 있어요.';
  // 2026-11-30 사용자 요청: 참고 이미지 레이아웃(프로필 줄 + 오른쪽 알약 버튼 → 사용량 막대 → 회색 숫자 상자 → 아이콘 4칸 → 접히는 2열 메뉴). 색·글꼴은 기존 토큰 그대로.
  const remain = quotaUsed === null ? null : Math.max(0, quotaLimit - quotaUsed);
  // 2026-12-05 바로가기(즐겨찾기·내 코스) 아이콘: 누르는 동안 면(칠) 아이콘으로
  const quick = (attr, ic, label) => `<button type="button" class="myv2-quick-item" ${attr}><span class="myv2-quick-ico" aria-hidden="true">${ic}</span><span>${label}</span></button>`;
  const link = (act, label) => `<button type="button" class="myv2-link" data-action="${act}">${label}</button>`;
  return `
  <div class="myv2">
  <section class="myv2-top" aria-label="내 정보">
    <div class="myv2-profile myprofile" role="group" aria-label="프로필">
      <button type="button" class="myprofile-photo" data-action="profilephoto" aria-label="프로필 사진 변경">${avatarHtml()}<span class="account-photo-edit" aria-hidden="true">${imageFillIcon()}</span></button>
      <input type="file" id="avatarfile" accept="image/*" hidden>
      <button type="button" class="myprofile-name" data-page="profile" aria-label="프로필 편집"><b>${esc(settings.nickname || '이름 설정')}${settings.nickname ? '님' : ''}</b></button>
      <button type="button" class="myv2-pill" data-page="account">계정 관리</button>
    </div>
    <div class="myv2-quota my-quota" role="button" tabindex="0" data-page="billing" aria-label="${quotaTitle} 사용량, 눌러서 ${window.PinmapNative ? '이용권 정보 보기' : '요금제 및 결제 보기'}">
      <p class="myv2-quota-label">이번 달 ${quotaTitle}</p>
      <p class="myv2-quota-value"><strong>${remain === null ? `${quotaLimit}회` : `${remain}회`}</strong> ${remain === null ? '제공' : '남음'}</p>
      <div class="my-quota-track myv2-track" role="progressbar" aria-label="${quotaTitle} 사용량" aria-valuemin="0" aria-valuemax="${quotaLimit}" ${quotaUsed === null ? '' : `aria-valuenow="${quotaUsed}"`}><span style="--quota-progress:${quotaPercent}%"></span></div>
      <div class="myv2-quota-scale"><span>0회</span><span>${quotaLimit}회</span></div>
      ${quotaUsed === null ? `<p class="myv2-quota-note" role="status">${esc(quotaDetail)}</p>` : ''}
    </div>
    <nav class="myv2-quick" aria-label="바로가기">
      ${quick('data-page="favorites"', likeHeartIcon(), '즐겨찾기')}
      ${quick('data-page="courses"', icon('route') + myRouteFillIcon(), '내 코스')}
    </nav>
  </section>
  <section class="myv2-group${myHelpOpen ? '' : ' is-closed'}" aria-label="도움말">
    <button type="button" class="myv2-group-head" data-action="myhelptoggle" aria-expanded="${myHelpOpen}"><h2>도움말</h2>${icon('chevron')}</button>
    <div class="myv2-links">
      ${link('guide','이용 가이드')}
      ${link('faq','자주 묻는 질문')}
      ${link('notice','공지사항')}
      ${link('terms','약관 및 정책')}
      ${link('appinfo','앱 정보')}
    </div>
  </section>
  </div>`;
};
let myHelpOpen = true;
actions.myhelptoggle = () => { myHelpOpen = !myHelpOpen; const g = document.querySelector('.myv2-group'); if (!g) return; g.classList.toggle('is-closed', !myHelpOpen); g.querySelector('.myv2-group-head')?.setAttribute('aria-expanded', String(myHelpOpen)); };

/* ---------- 마이 설정 시트 (하단 시트) ---------- */
let mySheet = null; // 지금 열린 설정 시트 (설정을 바꾸면 다시 그려요)
function openMySheet(fn){ mySheet = fn; fn(); $('#sheet').classList.add('bottomsheet'); }
function notiSettings(){
  modal('알림 설정', `<div class="mycard settings">
    ${window.PinmapNative?.nearby
      ? sw('notiNearby','저장한 장소 근처 알림',settings.notiNearby&&['permission','error'].includes(window.PinmapNative.nearby.state)
        ? '이 기기에서는 아직 켜지지 않았어요. 껐다가 다시 켜 주세요'
        : '저장한 장소 근처에 도착하면 앱을 닫아도 알려드려요. 선택한 지역의 저장 장소는 앱 안 알림 목록에도 표시해요')
      : sw('notiNearby','저장 지역 주변 목록','선택한 지역의 저장 장소를 앱 안 알림 목록에 표시해요')}
    ${sw('notiDeadline','마감 임박 알림','콘텐츠 상세에서 종을 눌러 알림을 켠 일정만, 끝나기 3일 전에 알려드려요')}
    ${sw('notiReminder','다시 보기 리마인드','잊고 있던 저장 콘텐츠를 가끔 꺼내드려요')}
  </div>`);
}
$('#sheet').addEventListener('close', () => { mySheet = null; });

/* ---------- 일정별 알림 (2026-12-05) ---------- */
// 콘텐츠 상세의 종 버튼으로 이 게시물(일정)만 마감 알림을 켜고 꺼요. 켜면 '마감 임박 알림' 설정도 함께 켜져요.
actions.notiitem = () => {
  const x = items.find(i => i.id === detailId); if (!x) return;
  const key = notiItemKey(x), list = new Set(settings.notiItems || []);
  const on = !(list.has(key) && settings.notiDeadline);
  on ? list.add(key) : list.delete(key);
  settings.notiItems = [...list];
  if (on) settings.notiDeadline = true;
  const y = scrollY; afterChange(); render(); scrollTo(0, y);
  const button = document.querySelector('.dttop .dtnotibtn');
  if (button) window.PinmapHeartMotion?.(button, on);
  toast(on ? '이 일정의 마감 알림을 켰어요.' : '이 일정의 마감 알림을 껐어요.');
};

/* ---------- 동작 ---------- */
Object.assign(actions, {
  noti: notiSheet,
  readall: () => { markRead(notifications().map(n => n.id)); notiSheet(); render(); },
  notisettings: () => go('notiset'),
  notisheet: () => go('notiset'),
  coachagain: () => { go('home'); setTimeout(() => {if(page==='home')startCoach(true);}, 300); },
  appinfo: () => go('appinfo'),
  howto: () => openOnboarding(1),
  profile: () => go('profile'),
  resetask: () => go('account'),
  resetdata: () => go('account'),
  logout: () => actions.logoutask?.()
});

document.addEventListener('click', e => {
  const n = e.target.closest('[data-noti]');
  if (n) {
    const item = notifications().find(x => x.id === n.dataset.noti);
    markRead([n.dataset.noti]); $('#sheet').close();
    if (item?.detail) { page = page === 'my' ? 'library' : page; openDetail(item.detail); }
    else if (item?.page) go(item.page);
    else render();
    return;
  }
});
document.addEventListener('change', e => {
  const key = e.target.dataset?.setting;
  if (!key) return;
  if (!['notiDeadline','notiNearby','notiReminder'].includes(key)) return;
  const track = e.target.nextElementSibling;
  track?.classList.add('is-init');
  if (track) track.dataset.on = String(e.target.checked);
  settings[key] = e.target.checked;
  afterChange();
  // 현재 설정 페이지의 스위치를 유지해야 전환이 끝까지 보입니다.
  // 저장 실패 시 계정 어댑터가 설정을 되돌리고 화면을 다시 그립니다.
  if (mySheet) window.setTimeout(() => { if (track?.isConnected) mySheet?.(); }, 350);
});
// 2026-11-30: '무료 분석' 박스 전체가 요금제 및 결제로 가는 버튼이에요(Enter·Space로도 열려요).
document.addEventListener('keydown', e => {
  const box = e.target.closest?.('.my-quota[role="button"]');
  if (!box || !['Enter',' '].includes(e.key)) return;
  e.preventDefault(); box.click();
});
