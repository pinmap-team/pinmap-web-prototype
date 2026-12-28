// 2026-12-05 상세 공유(전송) 버튼: 기본은 선 아이콘, 누르고 있는 동안만 흰색 칠 아이콘
const dtPressEnd = () => document.querySelectorAll('.dtsharebtn.is-pressed').forEach(b => b.classList.remove('is-pressed'));
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', e => { const b = e.target.closest?.('.dtsharebtn'); if (b) b.classList.add('is-pressed'); });
  ['pointerup','pointercancel','pointerleave','blur'].forEach(t => document.addEventListener(t, dtPressEnd, true));
}
// 2026-12-05 상세 일정 알림: 꺼짐은 선 종, 켜짐은 칠한 종(즐겨찾기 별과 같은 t-like 효과)
const dtBellToggleIcon = () => {
  const bell = FIGMA_ICON_PATHS.bell, i = bell.indexOf('M 6,11');
  const fill = `${bell.slice(i)} Z ${bell.slice(0, i)}`;
  return `<svg class="icon pm-star t-like-heart dt-bell" xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path class="pm-star-line" d="${bell}" fill="none" stroke="currentColor"/><path class="pm-star-fill" d="${fill}" fill="currentColor" stroke="currentColor"/></svg>`;
};
// 콘텐츠 상세 화면 리디자인 (레퍼런스 시안 반영)
// 상세 정보와 게시물에서 찾은 장소를 표시합니다.
// app.js의 detail()을 이 파일에서 다시 정의합니다. library.js 다음에 불러와야 해요(사진·아이콘을 같이 씁니다).

// 저장한 곳 로고 (출처 이름이나 링크 주소로 판단, 모르는 곳은 첫 글자)
function dtLogo(src){
  const s = String(src).toLowerCase();
  if (/instagram|instagr\.am/.test(s)) return 'img/logo-instagram.png';
  if (/youtube|youtu\.be/.test(s)) return 'img/logo-youtube.png';
  if (/tiktok/.test(s)) return 'img/logo-tiktok.png';
  if (/^x$|^x\.com|twitter/.test(s)) return 'img/logo-x.png';
  return '';
}

function dtEventDate(value){
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
  const [year,month,day] = value.split('-').map(Number), date = new Date(year,month-1,day);
  return date.getFullYear() === year && date.getMonth() === month-1 && date.getDate() === day ? value.replaceAll('-', '.') : '';
}
function dtProductCandidates(x){
  const brands=[['Sony','소니'],['DJI','디제이아이'],['Ricoh','리코'],['Canon','캐논'],['Nikon','니콘'],['Fujifilm','후지필름'],['Apple','애플'],['Samsung','삼성'],['LG'],['Logitech','로지텍'],['Bose','보스'],['JBL'],['GoPro','고프로'],['Sigma','시그마'],['Tamron','탐론'],['Leica','라이카'],['Panasonic','파나소닉'],['Xiaomi','샤오미'],['Dyson','다이슨'],['Garmin','가민'],['ASUS'],['Lenovo','레노버'],['Dell'],['HP'],['Anker','앤커']];
  brands.push(['iPhone','아이폰'],['iPad','아이패드'],['MacBook','맥북'],['Galaxy','갤럭시'],['AirPods','에어팟'],['Surface','서피스'],['ThinkPad','씽크패드'],['Pixel','픽셀'],['PlayStation','플레이스테이션'],['Xbox','엑스박스']);
  const identity=name=>{
    let value=name.normalize('NFKC').toLowerCase();
    brands.forEach(group=>group.forEach(alias=>{value=value.replaceAll(alias.toLowerCase(),group[0].toLowerCase());}));
    return value.replace(/\s+(?:카메라|렌즈|드론|짐벌|노트북|이어폰|헤드폰)$/,'').replace(/[^\p{L}\p{N}]/gu,'');
  };
  const products=new Map();
  const add=product=>{
    if(typeof product?.name!=='string')return;
    const name=product.name.normalize('NFKC').trim().replace(/\s+/g,' ').slice(0,100);
    if(name.length<2)return;
    const key=identity(name),previous=products.get(key);
    if(!previous)products.set(key,{...product,name});
    else if(!previous.url&&product.url)products.set(key,{...previous,...product,name:previous.name});
  };
  (Array.isArray(x.purchaseProducts)?x.purchaseProducts:[]).slice(0,20).forEach(add);
  const text=[x.title,x.searchSummary||x.desc].filter(value=>typeof value==='string').join('\n').slice(0,2000);
  if(/제품|상품|구매|장비|카메라|렌즈|드론|짐벌|노트북|이어폰|헤드폰|스마트폰|태블릿|키보드|마우스|모니터|청소기|공기청정기|워치|헤어드라이어|product|camera|laptop/i.test(text)){
    for(const match of text.matchAll(/(?:제품명|상품명|모델명)\s*[:：]\s*([^\n,;.!?]{2,80})/g))add({name:match[1]});
    const named=[],brandPattern=brands.flat().join('|');
    const brandModel=new RegExp(`(?:${brandPattern})\\s+[^\\n,;.!?]{0,32}?\\d[A-Za-z0-9]*(?:[-.]\\d+[A-Za-z]*)?(?:\\s+(?:pro|max|ultra|plus|ii|iii|iv|프로|맥스|울트라|플러스|미니))*`,'gi');
    for(const match of text.matchAll(brandModel)){
      if(/\s(?:19|20)\d{2}$/.test(match[0]))continue;
      named.push({name:match[0],start:match.index,end:match.index+match[0].length});
    }
    const model=/\b[A-Za-z]{2,}[A-Za-z0-9]*(?:-[A-Za-z0-9]+)*(?:\s+\d+(?:[-.]\d+)?[A-Za-z]*)?(?:\s+(?:pro|max|ultra|plus|ii|iii|iv))*\b/gi;
    for(const match of text.matchAll(model)){
      if(!/\d/.test(match[0])||/^(?:AI|ISO|FPS|HTTP|HTTPS)(?=\s|\d|\b)/i.test(match[0])||named.some(p=>match.index>=p.start&&match.index<p.end))continue;
      const before=named.filter(p=>p.end<=match.index&&match.index-p.end<35&&!/[.!?\n]/.test(text.slice(p.end,match.index))).at(-1);
      const prefix=before?.name.match(new RegExp(`^(?:${brandPattern})`,'i'))?.[0];
      named.push({name:(prefix?prefix+' ':'')+match[0],start:match.index,end:match.index+match[0].length});
    }
    named.sort((a,b)=>a.start-b.start).forEach(product=>add({name:product.name}));
  }
  return [...products.values()].slice(0,20);
}
function dtPurchaseInfo(x){
  const products=dtProductCandidates(x);
  if(!products.length)return '';
  const cover=typeof libThumb==='function'?libThumb(x):'';
  return `<section class="dtsec dt-extraction dt-products"><h2>게시물에서 찾은 구매 정보</h2><ul>${products.map(product=>{
    const name=String(product.name||'상품 정보').trim(),price=String(product.price||'').trim();
    let url='';try{const parsed=new URL(product.url);if(['https:','http:'].includes(parsed.protocol)&&!parsed.username&&!parsed.password&&parsed.hostname.includes('.')&&!/^\d+(?:\.\d+){3}$|\.(?:local|internal)$/i.test(parsed.hostname)&&!parsed.hostname.includes(':'))url=parsed.href;}catch{}
    const label=url?'구매 페이지':'네이버 쇼핑 검색';
    const href=url||`https://search.shopping.naver.com/search/all?query=${encodeURIComponent(name)}`;
    return `<li class="dt-extraction-product"><span class="dt-product-cover" aria-hidden="true">${cover}</span><span class="dt-product-copy"><strong>${esc(name)}</strong>${price?`<small>참고 가격 ${esc(price)}</small>`:''}</span><a class="dt-product-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(name)} ${label} 열기">${icon('link')}${label}</a></li>`;
  }).join('')}</ul></section>`;
}
// 2026-12-28: 게시물에서 가져온 글에 섞인 이모지·원문자 번호(❶ 등)·글머리 점(•)과 한 글자씩 띄운 자간을 정리해요.
function dtCleanText(value){
  let text=String(value??'').normalize('NFC')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2460}-\u{24FF}\u{3251}-\u{325F}\u{32B1}-\u{32BF}\u{2B00}-\u{2BFF}\u{1F1E6}-\u{1F1FF}\uFE0E\uFE0F\u20E3\u200B-\u200D\u2060]/gu,' ')
    .replace(/(^|[\n/|]\s*)[•·∙・‧◦▪▫●○■□►▶▷➤✓✔*\-–—][\s•·∙・‧◦▪▫●○■□►▶▷➤✓✔*\-–—]*/g,'$1')
    .replace(/[ \t\u00A0\u3000]+/g,' ').trim();
  const tokens=text.split(' '),out=[];
  for(let i=0;i<tokens.length;){
    let j=i;while(j<tokens.length&&/^[가-힣]$/.test(tokens[j]))j++;
    if(j-i>=3){let word=tokens.slice(i,j).join('');if(j<tokens.length&&/^[가-힣]{2,}$/.test(tokens[j])){word+=tokens[j];j++;}out.push(word);i=j;}
    else{out.push(tokens[i]);i++;}
  }
  return out.join(' ').replace(/\s+/g,' ').trim();
}
// 2026-12-28: 연도 없이 읽혀 2000년 등으로 들어온 날짜는 저장 시점 기준 연도로 보정해요.
function dtEventYearFix(value,ref){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return value;
  const year=Number(value.slice(0,4));if(year>=2015)return value;
  const base=ref instanceof Date&&!isNaN(ref)?ref:new Date();
  const month=Number(value.slice(5,7));let y=base.getFullYear();
  if(month<base.getMonth()+1-2)y+=1;
  return `${y}${value.slice(4)}`;
}
const DT_EVENT_ALERT_ICON='<svg class="icon dt-event-alert-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M 12,7.425 L 12,12.915 M 12,16.1175 L 12.009,16.1175 M 21.15,12 C 21.15,14.4267 20.186,16.754 18.47,18.47 C 16.754,20.1859 14.427,21.1499 12,21.1499 C 9.573,21.1499 7.246,20.1859 5.53,18.47 C 3.814,16.754 2.85,14.4267 2.85,12 C 2.85,9.5733 3.814,7.246 5.53,5.53 C 7.246,3.8141 9.573,2.8501 12,2.8501 C 14.427,2.8501 16.754,3.8141 18.47,5.53 C 20.186,7.246 21.15,9.5733 21.15,12" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function dtEventInfo(events,ref){
  if(!Array.isArray(events)||!events.length)return '';
  return `<section class="dtsec dt-extraction dt-events"><h2>게시물에서 찾은 행사 일정</h2><ul>${events.map((event,index) => {
    const start = dtEventDate(dtEventYearFix(event.start_date,ref)), end = dtEventDate(dtEventYearFix(event.end_date,ref));
    const hasDate=!!(start||end);
    const dateText=dtCleanText(event.date_text);
    const date = start ? `${start}${end && end !== start ? ' – ' + end : ''}` : end || dateText || '날짜 확인 필요';
    const kind = {exhibition:'전시',pop_up:'팝업',other:'행사'}[event.event_type] || '행사';
    const title=dtCleanText(event.title)||'행사 이름 확인 필요';
    const time=dtCleanText(event.time_text);
    // 시간 문구에 날짜가 들어 있으면(이틀 이상 일정) 날짜 줄 하나로 합치고 날짜별로 줄을 나눠요.
    const scheduleHasDates=/\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}[./]\d{1,2}\s*\(/.test(time);
    const schedule=scheduleHasDates?time.split(/\s*(?:\/|\||,|;)\s*(?=\d{1,2}\s*월|\d{1,2}[./]\d{1,2})/).map(part=>part.trim()).filter(Boolean):[];
    const venue=[dtCleanText(event.venue_name),dtCleanText(event.address)].filter(Boolean).join(', ');
    const tipId=`dt-event-tip-${index}`;
    const alert=hasDate||scheduleHasDates?'':`<span class="dt-event-alert"><button type="button" class="dt-event-alert-btn" data-dt-event-alert aria-label="${kind} 정보 확인 필요" aria-expanded="false" aria-controls="${tipId}">${DT_EVENT_ALERT_ICON}</button><span class="dt-event-tip" id="${tipId}" role="tooltip" hidden>${kind} 정보를 불러오지 못했어요.<br>확인이 필요해요.</span></span>`;
    const dateLine=scheduleHasDates
      ? `<p>${icon('calendar')}<span>${schedule.map(esc).join('<br>')}</span></p>`
      : `<p>${icon('calendar')}<span>${esc(date)}${hasDate ? '' : ' (확정 날짜 아님)'}</span></p>${time ? `<p>${icon('clock')}<span>${esc(time)}</span></p>` : ''}`;
    return `<li><div><strong>${esc(title)}</strong>${alert}</div>${dateLine}${venue ? `<p>${icon('pin')}<span>${esc(venue)}</span></p>` : ''}</li>`;
  }).join('')}</ul></section>`;
}
if(typeof document!=='undefined')document.addEventListener('click', event => {
  const button=event.target.closest?.('[data-dt-event-alert]');
  document.querySelectorAll('[data-dt-event-alert][aria-expanded="true"]').forEach(open=>{
    if(open===button)return;open.setAttribute('aria-expanded','false');open.nextElementSibling?.setAttribute('hidden','');
  });
  if(!button)return;
  const tip=button.nextElementSibling,show=button.getAttribute('aria-expanded')!=='true';
  button.setAttribute('aria-expanded',String(show));
  if(tip)tip.hidden=!show;
});

function dtGallery(x){
  const images = [...new Set((Array.isArray(x.photos) ? x.photos : []).filter(image => typeof image === 'string' && image.length <= 125000 && /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image)))].slice(0,20);
  if (images.length < 2 || pinmapAnalysisFailure(x)) return libThumb(x)+(x.galleryLoading?'<span class="dt-gallery-loading" role="status">사진을 불러오는 중…</span>':'');
  return `<div class="dt-gallery dt-gallery-mosaic" role="region" aria-label="게시물 사진" aria-roledescription="캐러셀">
    <img class="dt-gallery-backdrop" src="${esc(images[0])}" alt="" aria-hidden="true" draggable="false">
    <div class="dt-gallery-track" tabindex="0" aria-label="게시물 사진, 좌우 방향키로 넘기기">${images.map((image,index)=>`<div class="dt-gallery-slide" role="group" aria-label="${index+1} / ${images.length}"><img src="${esc(image)}" alt="게시물 사진 ${index+1}" loading="${index?'lazy':'eager'}" draggable="false"></div>`).join('')}</div>
    <div class="dt-gallery-controls"><span class="pickdots dt-gallery-dots${images.length>14?' is-long':''}" aria-hidden="true">${images.map((_,i)=>`<i class="${i===0?'on':''}"></i>`).join('')}</span><span class="sr dt-gallery-status" role="status" aria-live="polite">1 / ${images.length}</span></div>
  </div>`;
}
function dtGalleryIndex(track){
  const slides=Array.from(track.children);
  if(!slides.length)return 0;
  const first=slides[0].offsetLeft;
  return slides.reduce((best,slide,index)=>Math.abs(slide.offsetLeft-first-track.scrollLeft)<Math.abs(slides[best].offsetLeft-first-track.scrollLeft)?index:best,0);
}
function dtGallerySetActive(track,index){
  const gallery=track.closest('.dt-gallery');if(!gallery)return;
  gallery.querySelector('.dt-gallery-status').textContent=`${index+1} / ${track.children.length}`;
  gallery.querySelectorAll('.dt-gallery-dots i').forEach((dot,i)=>dot.classList.toggle('on',i===index));
}
function dtGallerySync(track){
  if(!track?.children.length)return;
  dtGallerySetActive(track,dtGalleryIndex(track));
}
function dtGalleryMove(track,step){
  if(!track?.children.length)return;
  const index=Math.max(0,Math.min(track.children.length-1,dtGalleryIndex(track)+step));
  const reducedMotion=typeof matchMedia==='function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  track.scrollTo({left:track.children[index].offsetLeft-track.children[0].offsetLeft,behavior:reducedMotion?'instant':'smooth'});
  dtGallerySetActive(track,index);
}

detail = function(){
  requestAnimationFrame(dtSheetLayout);
  const x = items.find(i => i.id === detailId);
  if (!x) { detailId = null; return pages[page](); }
  if(!pinmapAnalysisFailure(x))requestAnimationFrame(()=>window.PinmapEnsurePostGallery?.(x));
  const failure=pinmapAnalysisFailure(x);
  const restricted=!!failure;
  const t = typeOf(x.type);
  const src = x.source || 'SNS';
  const author = /^[A-Za-z0-9._]{1,30}$/.test(x.authorUsername || '') ? x.authorUsername : '';
  const authorPhoto = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(x.authorProfilePhoto || '') ? x.authorProfilePhoto : '';
  // Instagram videos can retain a /p/ URL. For a single-cover post, also use
  // the stored video type or the summary's explicit video/reel description.
  const singleCover=!Array.isArray(x.photos)||x.photos.length<2;
  const reel = /^https?:\/\/(?:www\.)?instagram\.com\/(?:reel|tv)\//i.test(x.url || '') || x.mediaType==='video'
    || (x.source==='Instagram'&&singleCover&&/영상|릴스|\b(?:video|reels?)\b/i.test(x.searchSummary||x.desc||''));
  const followsSheet=reel||restricted;
  const authorMeta = `<div class="dt-author-meta"><span class="dt-hero-author">${author?`<span class="dt-hero-avatar" aria-hidden="true">${authorPhoto?`<img src="${esc(authorPhoto)}" alt="">`:'@'}</span>`:''}<small class="dt-hero-username">${esc(author ? `@${author}` : src)}</small></span><small class="dt-saved-time">${esc(savedAgo(x))} 저장</small></div>`;
  const extracted = Array.isArray(x.extractionPlaces) ? x.extractionPlaces : [];
  const locations=Array.isArray(x.mapLocations)?x.mapLocations:[];
  const locationIndexes=PinmapPlaces.matchExtracted(extracted,locations);
  const extractedPlaces=PinmapPlaces.forExtracted(x);
  const extractionInfo = extracted.length ? `<section class="dtsec dt-extraction"><h2>게시물에서 찾은 장소</h2><ul>${extracted.map((place,i) => {
    const index=locationIndexes[i],favorite=extractedPlaces[i],located=!favorite.unlocated;
    const address=String((index>=0?locations[index]?.address:'')||place.address||'').trim();
    const searchName=String(place.name||address||'').trim();
    const addressInfo=(address ? `<span class="dt-extraction-address"><span>${esc(address)}</span></span>` : '')+(!located&&searchName ? '<span class="dt-extraction-address"><span>네이버 지도 검색</span></span>' : '');
    const cover=`<img class="dt-extraction-cover" src="${esc(favorite.photo||PM_ENV.placeholderImage)}" alt="">`;
    const placeCover=`<span class="dt-extraction-map-button">${cover}${located?`<span class="dt-extraction-map-indicator" aria-hidden="true">${icon('pin')}</span>`:''}</span>`;
    const placeCopy=`<span class="dt-extraction-copy"><span class="dt-extraction-heading"><strong>${esc(place.name || '이름 확인 필요')}</strong></span>${addressInfo}</span>`;
    const placeMain=located ? `<button type="button" class="dt-extraction-map-link" data-dt-map-place="${esc(favorite.id)}" aria-label="${esc(favorite.title)} 지도에서 보기">${placeCover}${placeCopy}</button>`
      : searchName ? `<a class="dt-extraction-map-link" href="https://map.naver.com/p/search/${encodeURIComponent(searchName)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(searchName)} 네이버지도에서 검색">${placeCover}${placeCopy}</a>`
      : `<span class="dt-extraction-map-link dt-extraction-no-map">${placeCover}${placeCopy}</span>`;
    return `<li class="dt-extraction-place">${placeMain}<button type="button" class="dt-extraction-heart lm-heart-motion t-like${favorite.favorite?' is-active':''}" data-fav-place-id="${esc(favorite.id)}" data-liked="${!!favorite.favorite}" aria-pressed="${!!favorite.favorite}" aria-label="${esc(favorite.title)} 장소 즐겨찾기"><span class="lm-heart-glyph t-like-icon">${likeHeartIcon()}</span></button></li>`;
  }).join('')}</ul></section>` : '';
  const eventInfo=dtEventInfo(x.events,x.savedAt?new Date(x.savedAt):new Date());
  // 2026-12-05: 메모는 바에서 바로 써요(누르면 입력창이 켜지고 키보드가 올라와요). 저장 정보 수정은 오른쪽 위 ⋯ > 수정에서만.
  const memoInfo = `<section class="dtsec dtmemo"><div class="dtsechead"><h2>내 메모</h2></div><label class="dtmemobox dtmemo-inline${esc(x.memo?'':' is-empty')}"><span class="auth-sr-only">내 메모</span><textarea class="dtmemo-input" data-memo-input rows="1" maxlength="300" placeholder="메모를 남겨주세요.">${esc(x.memo||'')}</textarea><button type="button" class="dtmemo-pen" data-action="memofocus" aria-label="메모 쓰기">${icon('pen')}</button></label></section>`;

  // 유형별 정보
  let info = '';
  if (x.period) info += `<section class="dtsec"><h2>운영 기간</h2><div class="dtrow">${icon('calendar')}<span>${esc(x.period)}</span>${x.deadline ? `<b class="dtdue">마감 ${esc(x.deadline)}</b>` : ''}</div></section>`;
  if (x.type === '레시피') info += `<section class="dtsec"><h2>간단 정보</h2><div class="dtrow dtrecipe">${icon('clock')}<span>${esc(x.recipe || '정보 없음')}</span></div><p class="dthint">자세한 조리법은 원본 콘텐츠에서 확인해요.</p></section>`;
  if (x.deleted) info += `<section class="dtsec"><h2>원본 콘텐츠</h2><div class="dtgone"><b>삭제된 게시물이에요.</b><p>원본을 열 수 없지만 ${t.place ? '장소 정보와 ' : ''}내 메모는 그대로 남아 있어요.</p></div></section>`;

  // 아래 고정 버튼: 원문 보러가기 또는 분석 실패 시 안내 동작
  const bottom = [];
  if(failure){
    const action=failure.action==='analysisretry'?'original':failure.action;
    const label=failure.action==='analysisretry'?'Instagram에서 확인':failure.actionLabel;
    bottom.push(`<button type="button" class="dtghost" data-action="${action}">${esc(label)}</button>`);
    bottom.push('<button type="button" class="dtprimary" data-action="dtclassifyretry">분류 재시도</button>');
  }
  else if (!x.deleted) {
    const originalLabel = failure?.action==='original' ? failure.actionLabel : x.source === '캡처' ? '캡처 미리보기' : '원문 보러가기';
    bottom.push(`<button class="dtprimary" data-action="original">${originalLabel}</button>`);
  }

  return `<article class="dt dt-photo${restricted?' dt-restricted':''}${bottom.length?'':' dt-no-actions'}">
    <div class="dtambient" aria-hidden="true">${libThumb(x)}${libThumb(x).replace('class="pm-cover-img"','class="pm-cover-img dtambient-repeat"')}</div>
    <div class="dthero">${dtGallery(x)}<div class="dtshade" aria-hidden="true"></div>
      <div class="dttop"><button class="dtbtn" data-action="back" aria-label="돌아가기">${icon('chevleft')}</button>
        <div class="dttopr">
          <button type="button" class="dtbtn dtfavorite lm-heart-motion t-like${x.favorite?' is-active':''}" data-action="fav" aria-label="${esc(x.title)} 게시물 즐겨찾기" title="즐겨찾기" data-liked="${!!x.favorite}" aria-pressed="${!!x.favorite}"><span class="lm-heart-glyph t-like-icon">${likeHeartIcon()}</span></button>
          ${typeof hasSchedule==='function'&&hasSchedule(x)?(()=>{const on=(settings.notiItems||[]).includes(notiItemKey(x))&&settings.notiDeadline;return `<button type="button" class="dtbtn dtnotibtn t-like${on?' is-active':''}" data-action="notiitem" data-liked="${on}" aria-pressed="${on}" aria-label="${esc(x.title)} 일정 알림 ${on?'끄기':'켜기'}" title="일정 알림"><span class="t-like-icon">${dtBellToggleIcon()}</span></button>`;})():''}
          <button type="button" class="dtbtn dtsharebtn" data-action="dtshare" aria-label="게시물 공유하기" title="공유"><svg class="icon dt-plane-line" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M19.23 3.82 4.73 8.27Q2.24 9.03 4.16 10.79L13.32 19.23Q15.24 20.99 16.12 18.54L20.83 5.5Q21.72 3.06 19.23 3.82ZM9.34 14.65 13.91 10.25" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>${icon('plane').replace('class="','class="dt-plane-fill ')}</button>
          <button class="dtbtn dtmorebtn" data-action="dtmore" aria-label="더보기" aria-haspopup="menu" aria-expanded="false" aria-controls="dtmenu">${icon('more')}</button>
        </div></div>
      <div class="dtsrc dthtitle">
        <span class="dthpill"><span class="pm-truncate">${esc(failure?failure.label:x.category || shortType(x.type))}</span></span>
        <h1>${esc(failure&&x.title==='Instagram 게시물'?'분석 결과가 없는 게시물':x.title)}</h1>
        ${followsSheet?'':authorMeta}
      </div>
    </div>
    <div class="dtmenu" id="dtmenu" role="menu" aria-label="콘텐츠 메뉴" hidden>
      <button type="button" role="menuitem" data-action="edit">${icon('pen')}<span class="dtmenu-label">수정</span></button>
      <button type="button" role="menuitem" class="dtmenu-danger" data-unsave="${x.id}">${icon('trash')}<span class="dtmenu-label">삭제</span></button>
    </div>
    ${followsSheet?`<div class="dt-sheet-stack"><div class="dt-sheet-lead">${authorMeta}</div>`:''}
    <section class="dtsheet" id="detail-info" aria-label="콘텐츠 상세 정보">
      <button type="button" class="dt-sheet-handle" data-action="dtsheettoggle" aria-label="상세 정보 펼치기" aria-controls="detail-info" aria-expanded="false"><span aria-hidden="true"></span></button>
      ${x.desc ? x.source === '직접 추가' || x.aiSummary === false
        ? `<section class="dtsum" data-dtsum><h2>${icon('spark')}장소 설명</h2>${dtSummaryBody(x.desc)}</section>`
        : `<section class="dtsum dtai-review" data-dtai-summary><h2 class="dtai">${dtAiSparkIcon()}<span class="dtai-title">AI 컨텐츠 요약</span></h2>${dtAiSummaryBody(x)}</section>` : ''}
      ${dtPurchaseInfo(x)}
      ${extractionInfo}
      ${eventInfo}
      ${memoInfo}
      ${info}
    </section>
    ${followsSheet?'</div>':''}
    ${bottom.length ? `<div class="dtbar ${failure?'dt-retry-actions ':''}${bottom.length === 1 ? 'one' : ''}">${bottom.join('')}</div>` : ''}
  </article>`;
};

actions.dtclassifyretry=async()=>{
  const item=items.find(x=>x.id===detailId);
  if(!item||!pinmapAnalysisFailure(item))return;
  const button=document.querySelector('[data-action="dtclassifyretry"]');
  try{
    await window.PinmapButton.run(button,()=>{
      if(typeof window.PinmapSubmitLinks!=='function')throw Error('분류 기능을 불러오지 못했어요. 다시 시도해 주세요.');
      return window.PinmapSubmitLinks(item.url);
    },'분류 재시도 중');
  }catch(error){toast(error.message||'분류를 다시 시도하지 못했어요.');}
};

document.addEventListener('scroll',event=>{if(event.target?.classList?.contains('dt-gallery-track'))dtGallerySync(event.target);},true);
document.addEventListener('keydown',event=>{
  const track=event.target.closest?.('.dt-gallery-track');if(!track||!['ArrowLeft','ArrowRight'].includes(event.key))return;
  event.preventDefault();dtGalleryMove(track,event.key==='ArrowRight'?1:-1);
});

// The information sheet rides over the sticky photo using native page scrolling.
let dtSheetDrag=null,dtSheetIgnoreClickUntil=0;
function dtSheetStop(){
  const title=document.querySelector('.dt-photo .dthtitle'),hero=document.querySelector('.dt-photo .dthero');
  if(!title||!hero)return 240;
  const bottom=title.getBoundingClientRect().bottom-hero.getBoundingClientRect().top;
  const lead=document.querySelector('.dt-sheet-lead .dt-author-meta');
  const metadataSpace=lead?lead.getBoundingClientRect().height+(parseFloat(getComputedStyle(title).rowGap)||0):0;
  return Math.min(Math.max(120,bottom+metadataSpace+24),Math.max(120,innerHeight-260));
}
function dtHeroLayout(){
  const hero=document.querySelector('.dt-photo .dthero'),title=document.querySelector('.dt-photo .dthtitle');
  if(!hero||!title)return;
  const track=hero.querySelector('.dt-gallery-mosaic .dt-gallery-track');
  if(!track){hero.style.removeProperty('--dt-hero-extra');return;}
  const previous=parseFloat(hero.style.getPropertyValue('--dt-hero-extra'))||0;
  const baseTop=parseFloat(getComputedStyle(track).top)-previous;
  if(!Number.isFinite(baseTop))return;
  const gap=parseFloat(getComputedStyle(title).rowGap)||0;
  const contentBottom=title.getBoundingClientRect().bottom-hero.getBoundingClientRect().top;
  hero.style.setProperty('--dt-hero-extra',`${Math.max(0,contentBottom+gap-baseTop)}px`);
}
function dtSheetLayout(){
  dtHeroLayout();
  const sheet=document.getElementById('detail-info');if(!sheet)return;
  sheet.style.setProperty('--dt-sheet-top',`${dtSheetStop()}px`);
  dtSheetSync();
}
function dtSheetTarget(){
  const sheet=document.getElementById('detail-info');
  return sheet?Math.max(0,sheet.getBoundingClientRect().top+scrollY-dtSheetStop()):0;
}
addEventListener('resize',dtSheetLayout);
document.fonts?.ready.then(dtSheetLayout);
function dtSheetScroll(expand){
  const top=expand?dtSheetTarget():0;
  if(!expand){const sheet=document.getElementById('detail-info');if(sheet)sheet.scrollTop=0;}
  scrollTo({top,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
}
actions.dtsheettoggle=()=>{
  if(performance.now()<dtSheetIgnoreClickUntil)return;
  dtSheetScroll(document.querySelector('.dt-sheet-handle')?.getAttribute('aria-expanded')!=='true');
};
function dtSheetSync(){
  const handle=document.querySelector('.dt-sheet-handle');if(!handle)return;
  const expanded=scrollY>=dtSheetTarget()-2;
  const sheet=handle.closest('.dtsheet');
  sheet.classList.toggle('is-expanded',expanded);
  if(!expanded&&sheet.scrollTop)sheet.scrollTop=0;
  sheet.classList.toggle('has-content-scroll',sheet.scrollTop>2);
  handle.setAttribute('aria-expanded',String(expanded));
  handle.setAttribute('aria-label',expanded?'상세 정보 접기':'상세 정보 펼치기');
}
document.addEventListener('scroll',event=>{
  const sheet=event.target;
  if(sheet?.id==='detail-info')sheet.classList.toggle('has-content-scroll',sheet.scrollTop>2);
},true);
// Keep all events in one trackpad gesture on its original axis.
let dtGalleryWheel=null,dtGalleryWheelTimer;
function dtGalleryPanWheel(event){
  const track=event.target.closest?.('.dt-gallery')?.querySelector('.dt-gallery-track');
  if(!track||(!event.deltaX&&!event.deltaY))return false;
  if(dtGalleryWheel?.track!==track){
    dtGalleryWheel?.track.classList.remove('is-wheel-panning');
    dtGalleryWheel={track,horizontal:Math.abs(event.deltaX)>Math.abs(event.deltaY)};
  }
  clearTimeout(dtGalleryWheelTimer);
  dtGalleryWheelTimer=setTimeout(()=>{
    dtGalleryWheel.track.classList.remove('is-wheel-panning');
    dtGalleryWheel=null;
  },160);
  if(!dtGalleryWheel.horizontal)return false;
  event.preventDefault();
  track.classList.add('is-wheel-panning');
  const factor=event.deltaMode===1?16:event.deltaMode===2?track.clientWidth:1;
  track.scrollBy({left:event.deltaX*factor,behavior:'instant'});
  return true;
}

// Vertical wheel/trackpad scrolling lifts the sheet before scrolling its contents.
document.addEventListener('wheel',event=>{
  if(event.ctrlKey||!event.target.closest?.('.dt-photo')||document.querySelector('#sheet[open]'))return;
  if(dtGalleryPanWheel(event)||event.deltaY<=0)return;
  const sheet=document.getElementById('detail-info');if(!sheet)return;
  const remaining=Math.max(0,dtSheetTarget()-scrollY);
  if(remaining<=2)return;
  const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?innerHeight:1);
  event.preventDefault();
  scrollTo({top:Math.min(dtSheetTarget(),scrollY+delta),behavior:'instant'});
  dtSheetSync();
  if(delta>remaining&&sheet.classList.contains('is-expanded'))sheet.scrollTop+=delta-remaining;
},{passive:false});

document.addEventListener('pointerdown',event=>{
  const handle=event.target.closest('.dt-sheet-handle');
  if(!handle||event.button!==0)return;
  dtSheetDrag={id:event.pointerId,handle,x:event.clientX,y:event.clientY,start:scrollY,axis:null};
  handle.setPointerCapture(event.pointerId);
});
document.addEventListener('pointermove',event=>{
  const drag=dtSheetDrag;if(!drag||event.pointerId!==drag.id)return;
  if(!drag.handle.isConnected){dtSheetDrag=null;return;}
  const delta=drag.y-event.clientY, dx=event.clientX-drag.x;
  if(!drag.axis&&Math.max(Math.abs(delta),Math.abs(dx))>6)drag.axis=Math.abs(delta)>Math.abs(dx)?'y':'x';
  if(drag.axis==='y'){event.preventDefault();scrollTo({top:Math.min(dtSheetTarget(),Math.max(0,drag.start+delta)),behavior:'instant'});}
},{passive:false});
function dtSheetRelease(event){
  const drag=dtSheetDrag;if(!drag||event.pointerId!==drag.id)return;
  dtSheetDrag=null;
  if(drag.handle.hasPointerCapture(event.pointerId))drag.handle.releasePointerCapture(event.pointerId);
  if(!drag.axis)return;
  dtSheetIgnoreClickUntil=performance.now()+250;
  if(event.type==='pointercancel'||!drag.handle.isConnected||drag.axis!=='y')return;
  const delta=drag.y-event.clientY;
  dtSheetScroll(Math.abs(delta)>32?delta>0:scrollY>dtSheetTarget()/2);
}
document.addEventListener('pointerup',dtSheetRelease);
document.addEventListener('pointercancel',dtSheetRelease);

// 2026-11-10 상단 미트볼(⋯) 메뉴: 공유 · 수정 · 삭제
const dtMenuSet = open => {
  const btn = document.querySelector('.dtmorebtn'), menu = document.getElementById('dtmenu');
  if (!btn || !menu) return;
  if (open) {
    const rect = btn.getBoundingClientRect();
    menu.style.setProperty('--dt-menu-top', `calc(${rect.bottom}px + var(--space-sm))`);
    menu.style.setProperty('--dt-menu-right', `max(var(--space-lg), ${innerWidth - rect.right}px)`);
  }
  menu.hidden = !open; btn.setAttribute('aria-expanded', String(open));
  if (open) menu.querySelector('[role="menuitem"]')?.focus();
};
actions.dtmore = () => dtMenuSet(document.getElementById('dtmenu')?.hidden !== false);
document.addEventListener('click', e => {
  const menu = document.getElementById('dtmenu');
  if (!menu || menu.hidden) return;
  if (e.target.closest('[role="menuitem"]')) { menu.hidden = true; document.querySelector('.dtmorebtn')?.setAttribute('aria-expanded', 'false'); return; }
  if (!e.target.closest('.dtmenu,.dtmorebtn')) dtMenuSet(false);
}, true);
document.addEventListener('keydown', e => {
  const menu = document.getElementById('dtmenu');
  if (!menu || menu.hidden) return;
  const list = [...menu.querySelectorAll('[role="menuitem"]')], i = list.indexOf(document.activeElement);
  if (e.key === 'Escape') { e.preventDefault(); dtMenuSet(false); document.querySelector('.dtmorebtn')?.focus(); }
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); list[(i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length]?.focus(); }
});
addEventListener('scroll', () => {if (document.getElementById('dtmenu')?.hidden === false) dtMenuSet(false);}, true);
addEventListener('resize', () => {if (document.getElementById('dtmenu')?.hidden === false) dtMenuSet(false);});

// 공유: 휴대폰 공유 메뉴 → 안 되면 제목 · 주소 · 링크를 복사
actions.dtshare = async () => {
  const x = items.find(i => i.id === detailId); if (!x) return;
  const text = [x.title, x.address && !x.pending ? x.address : '', x.url || ''].filter(Boolean).join('\n');
  try { if (navigator.share) { await navigator.share({title: x.title, text}); return; } } catch (e) { if (e?.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); toast('공유할 내용을 복사했어요.'); }
  catch { toast('이 브라우저에서는 공유할 수 없어요.'); }
};
paths.trash = 'M4 7h16 M10 11v6 M14 11v6 M6 7l1 13h10l1-13 M9 7V4h6v3';
paths.walk = (typeof FIGMA_ICON_PATHS !== 'undefined' && FIGMA_ICON_PATHS.walk) || paths.walk;

// 상세 상단은 게시물 즐겨찾기, 추출 장소 목록은 장소 즐겨찾기예요.
actions.fav = () => {
  const x = items.find(i => i.id === detailId); if (!x) return;
  const favorite = PinmapFavorites.toggle(x); if (favorite === null) return;
  const y = scrollY; render(); scrollTo(0, y);
  const button = document.querySelector('.dt-photo .dtfavorite');
  if (button) window.PinmapHeartMotion?.(button, favorite);
  toast(favorite ? '즐겨찾기에 추가했어요.' : '즐겨찾기에서 뺐어요.');
};
document.addEventListener('click',event=>{
  const button=event.target.closest('[data-fav-place-id]');if(!button||detailId==null)return;
  const item=items.find(entry=>entry.id===detailId);
  const place=[...PinmapPlaces.forItem(item),...PinmapPlaces.forExtracted(item)].find(entry=>entry.id===button.dataset.favPlaceId);
  if(!place)return;
  const favorite=PinmapFavorites.toggle(place);if(favorite===null)return;
  button.classList.toggle('is-active',favorite);button.setAttribute('aria-pressed',String(favorite));
  window.PinmapHeartMotion?.(button,favorite);
  toast(favorite?'장소를 즐겨찾기에 추가했어요.':'장소 즐겨찾기를 취소했어요.');
});

/* ---------- 저장 정보 수정 (흰 시트) ---------- */
// app.js의 수정 처리(#editform 제출)를 그대로 쓰도록 입력 이름(type · title · address · memo · collection)을 유지해요.
function editSheet(){
  const x = items.find(i => i.id === detailId); if (!x) return;
  const currentFolder=cfCustom().includes(x.collection)?'custom:'+x.collection:'category:'+folderOf(x);
  const label = (ic, text, extra='') => `<div class="eslabel">${icon(ic)}<span>${text}</span>${extra}</div>`;
  modal('', `<form id="editform" class="esform">
    <div class="eshead"><span class="esicon" aria-hidden="true">${icon('bookmark')}</span><div><h2>저장 정보 수정</h2></div><button type="button" class="esclose" data-action="close" aria-label="닫기">${icon('close')}</button></div>
    <div class="esbody">
      <div class="esfield">${label('all','카테고리')}
        <input type="hidden" name="type" id="es-type" value="${esc(x.type)}">
        <span class="esselect"><select name="folder" id="es-folder" aria-label="카테고리 및 폴더 선택">${cfCategories().map(f=>`<option value="category:${esc(f.id)}" data-icon="${esc(f.icon)}" ${currentFolder==='category:'+f.id?'selected':''}>${esc(f.id)}</option>`).join('')}${cfCustom().length?`<optgroup label="내가 만든 폴더">${cfCustom().map(name=>`<option value="custom:${esc(name)}" data-icon="folder" ${currentFolder==='custom:'+name?'selected':''}>${esc(name)}</option>`).join('')}</optgroup>`:''}<option value="new:" data-icon="folderplus">새 폴더 만들기</option></select></span>
      </div>
      <div class="esfield" id="es-newfolder" hidden><label for="es-newcol" class="eslabel">${icon('folderplus')}새 폴더 이름</label><span class="esinput"><input id="es-newcol" maxlength="30" placeholder="예: 이번 주말 가고 싶은 곳" autocomplete="off"></span><p class="eshint">수정 완료를 누르면 새 폴더를 만들고 여기에 담아요.</p><p id="es-folder-error" class="eserror" role="alert"></p></div>
      <label class="esfield">${label('text','제목')}
        <span class="esinput"><input name="title" id="es-title" value="${esc(x.title)}" required maxlength="50"></span><small class="escount" data-for="es-title"></small>
      </label>
      <label class="esfield" id="es-addrwrap" ${typeOf(x.type).place?'':'hidden'}>${label('pin','주소')}
        <span class="esinput withicon">${icon('pin')}<input name="address" id="es-address" value="${esc(x.address||'')}" maxlength="200" placeholder="원본에서 확인한 주소"></span>
      </label>
      <label class="esfield">${label('note','메모')}
        <span class="esinput area"><textarea name="memo" id="es-memo" rows="3" maxlength="200" placeholder="어떤 순간에 다시 보고 싶나요?">${esc(x.memo||'')}</textarea></span><small class="escount" data-for="es-memo"></small>
      </label>
      <input type="hidden" name="collection" id="es-col" value="${esc(x.collection||'')}">
      <p class="eshint">카테고리를 직접 바꾸면 ‘직접 분류’로 표시돼요.<br>새 주소의 지도 위치는 저장 전에 검색해요.</p><p id="es-save-error" class="eserror" role="alert"></p>
    </div>
    <div class="esfoot"><button type="button" class="escancel" data-action="close">취소</button><button class="essubmit" type="submit">수정 완료</button></div>
  </form>`);
  $('#sheet').classList.add('editsheet');
  esCounts();
}
actions.edit = editSheet;
paths.text = 'M5 6V4h14v2 M12 4v16 M9 20h6';
const esCounts = () => document.querySelectorAll('.esform .escount').forEach(c => {
  const el = document.getElementById(c.dataset.for); if (el) c.textContent = `${el.value.length}/${el.maxLength}`;
});

// First entry places the caret at the end; later taps can still reposition it.
const esCaretOnEntry = new WeakSet();
function esEditable(target){
  return target?.matches?.('#editform input:not([type="hidden"]), #editform textarea') && typeof target.setSelectionRange === 'function';
}
function esCaretToEnd(field){
  if(document.activeElement !== field)return;
  field.setSelectionRange(field.value.length,field.value.length);
  field.scrollLeft=field.scrollWidth;
}
document.addEventListener('pointerdown',e=>{
  if(!esEditable(e.target))return;
  esCaretOnEntry.delete(e.target);
  if(document.activeElement!==e.target)esCaretOnEntry.add(e.target);
},true);
document.addEventListener('focusin',e=>{
  if(esEditable(e.target))requestAnimationFrame(()=>esCaretToEnd(e.target));
});
document.addEventListener('click',e=>{
  if(!esEditable(e.target)||!esCaretOnEntry.has(e.target))return;
  esCaretOnEntry.delete(e.target);esCaretToEnd(e.target);
});
$('#sheet').addEventListener('close', () => $('#sheet').classList.remove('editsheet'));
document.addEventListener('input', e => {
  if (!e.target.closest?.('.esform')) return;
  esCounts();
  const err = $('#saveerror'); if (err) err.textContent = '';
  if (e.target.id === 'es-newcol') { if($('#es-folder'))$('#es-folder').value='new:'; $('#es-col').value = e.target.value.trim(); document.querySelectorAll('[data-escol]').forEach(b => { b.classList.remove('on'); b.setAttribute('aria-pressed','false'); }); }
});
document.addEventListener('change', e => {
  if(e.target.id === 'es-folder'){
    const value=e.target.value,newFolder=value==='new:';
    $('#es-newfolder').hidden=!newFolder;$('#es-newcol').required=newFolder;
    $('#es-folder-error').textContent='';
    if(newFolder){$('#es-col').value=$('#es-newcol').value.trim();$('#es-newcol').focus();}
    else if(value.startsWith('custom:'))$('#es-col').value=value.slice(7);
    else if(value.startsWith('category:')){
      const name=value.slice(9),type=PinmapCategories.presentation(name);
      $('#es-type').value=type;
      $('#es-addrwrap').hidden=!typeOf(type).place;
    }
    return;
  }
  if (e.target.id !== 'es-type') return;
  const ai = e.target.value === 'ai', t = typeOf(e.target.value);
  const emoji = $('.esform .esemoji'); if(emoji)emoji.textContent = ai ? '✨' : t.emoji;
  const folderSelect = $('#es-folder');
  if(folderSelect){ const folder = t.id==='맛집/카페' ? '카페' : t.id==='전시/팝업' ? '전시' : CF_FOLDERS.some(f=>f.id===t.id) ? t.id : ''; if(folder)folderSelect.value='category:'+folder; }
  const addr = $('#es-addrwrap'); if (addr) addr.hidden = !t.place;
});
document.addEventListener('click', e => {
  const c = e.target.closest('[data-escol]');
  if (c) {
    $('#es-col').value = c.dataset.escol; $('#es-newcol').hidden = true; $('#es-newcol').value = '';
    document.querySelectorAll('[data-escol]').forEach(b => { const on = b === c; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    return;
  }
  if (e.target.closest('[data-esnew]')) { const n = $('#es-newcol'); n.hidden = false; n.focus(); }
});

/* ---------- 새로 저장 (흰 시트) ---------- */
// app.js의 저장 처리(#saveform 제출)를 그대로 쓰도록 입력 이름(url · title · type · collection · memo)과 #saveerror를 유지해요.
function saveSheet(){
  const label = (ic, text, extra='') => `<div class="eslabel">${icon(ic)}<span>${text}</span>${extra}</div>`;
    modal('Instagram 링크로 저장', `<form id="saveform" class="esform" novalidate>
      <div class="esbody">
        <p class="add-import-intro">Instagram 게시물 또는 릴스 링크를 입력해 주세요. 여러 개는 줄을 바꿔 붙여넣을 수 있어요.</p>
        <label class="esfield">${label('link','게시물 주소 (URL)')}
          <span class="esinput withicon">${icon('link')}<textarea name="url" id="es-url" rows="2" placeholder="https://www.instagram.com/p/…/" required inputmode="url"></textarea></span>
        </label>
        <input type="hidden" name="title" value="">
        <input type="hidden" name="type" value="ai">
        <input type="hidden" name="collection" value="">
        <input type="hidden" name="memo" value="">
        <p class="eshint">이 브라우저에 저장돼요. 장소 및 일정 자동 추출은 로그인 화면에서 이용할 수 있어요.</p>
        <p class="eserror" id="saveerror" role="alert"></p>
      </div>
      <div class="esfoot"><button type="button" class="escancel" data-action="close">취소</button><button class="essubmit" type="submit">저장하기</button></div>
    </form>`);
    $('#sheet').classList.add('editsheet', 'add-import-sheet');

}
actions.save = saveSheet;
// 링크를 비워둔 채 저장하면 안내 (제목은 선택 사항이에요).
document.addEventListener('submit', e => {
  if (e.target.id !== 'saveform') return;
  const f = e.target, err = $('#saveerror');
  if (!f.url.value.trim()) { e.preventDefault(); e.stopImmediatePropagation(); err.textContent = '저장할 콘텐츠 링크를 붙여넣어 주세요.'; f.url.focus(); return; }
}, true);
paths.link = paths.link || 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1 M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1';

// 상세에서 사진 아래까지 스크롤하면 상태 표시줄 띠를 켜요
addEventListener('scroll', () => {
  const hero = document.querySelector('.dthero');
  const sheet=document.getElementById('detail-info');
  document.body.classList.toggle('dtscrolled',sheet?sheet.getBoundingClientRect().top<80:!!hero&&hero.getBoundingClientRect().bottom<120);
  dtSheetSync();
}, {passive: true});

// The button handles navigation. The basemap only renders the surrounding streets.
document.addEventListener('click', event => {
  const button=event.target.closest('[data-dt-map-place]');
  if(!button||detailId==null)return;
  window.pmMapFocus=button.dataset.dtMapPlace;
  window.pmMapOpenFocusedPlace=true;
  // 2026-12-28: 상세에서 지도로 넘어오면 지도 왼쪽 위 뒤로 가기로 같은 상세에 돌아가요.
  window.pmMapReturn={detail:detailId,page};
  go('map');
});
document.addEventListener('click', event => {
  const button=event.target.closest('[data-lm-return]');
  const back=window.pmMapReturn;
  if(!button||!back)return;
  window.pmMapReturn=null;
  page=back.page&&back.page!=='map'?back.page:'home';
  openDetail(back.detail);
});

/* 직접 추가한 장소 설명은 첫 문장을 접힌 상태로 보여 줍니다. */
// AI 요약에는 사용자가 지정한 세 개의 선형 별을 사용해요.
// 2026-11-27: AI 컨텐츠 요약 아이콘은 Figma 'Icon / spark / accent' Color=Gradient(Pinmap/gradients/accent)
// 2026-11-30: 민트가 더 오래 유지되도록 별 아이콘만 그라데이션 중간 정지점을 둔다.
function dtAiSparkIcon(){
  return `<svg class="icon dtai-spark" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="dtai-spark-gradient" x1="2.8501" y1="12" x2="21.1499" y2="12" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#5EE5C4"/><stop offset="0.55" stop-color="#5EE5C4"/><stop offset="1" stop-color="#5AB5F5"/></linearGradient></defs><path d="M 11.081,4.9948 C 11.427,4.1867 12.573,4.1867 12.919,4.9948 L 14.587,8.8874 C 14.689,9.1234 14.877,9.3114 15.113,9.4126 L 19.005,11.0809 C 19.813,11.4272 19.813,12.5728 19.005,12.9191 L 15.113,14.5874 C 14.877,14.6886 14.689,14.8766 14.587,15.1126 L 12.919,19.0052 C 12.573,19.8133 11.427,19.8133 11.081,19.0052 L 9.413,15.1126 C 9.311,14.8766 9.123,14.6886 8.887,14.5874 L 4.995,12.9191 C 4.187,12.5728 4.187,11.4272 4.995,11.0809 L 8.887,9.4126 C 9.123,9.3114 9.311,9.1234 9.413,8.8874 L 11.081,4.9948"/></svg>`;
}
function dtSummaryBody(text){
  const all = String(text || '').trim();
  const parts = all.split(/(?<=[.!?。])\s+/);
  const head = parts[0] || all, rest = parts.slice(1).join(' ');
  return `<button type="button" class="dtsum-head" data-dtsum-toggle aria-expanded="false"><span class="dtsum-line">${esc(head)}</span>${icon('chevron')}</button>${rest ? `<p class="dtsum-rest">${esc(rest)}</p>` : ''}`;
}
function dtAiSummaryBody(item){
  const title=String(item.title||'저장한 콘텐츠').trim(), body=String(item.desc||'').trim();
  const heading=String(item.summaryTitle||'').trim();
  const normalize=value=>value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  const keyline=heading&&normalize(heading)!==normalize(title)?`<strong class="dtai-keyline" title="${esc(heading)}">${esc(heading)}</strong>`:'';
  const keywords=[...(Array.isArray(item.keywords)?item.keywords:[]),item.category]
    .filter(value=>typeof value==='string').map(value=>value.normalize('NFKC').trim().replace(/\s+/g,' '))
    .filter(value=>value.length>=2&&value.length<=24&&!['분류보류','기타','미분류'].includes(value));
  const stopwords=new Set(['여러','보며','깨달','깨달은','숨겨진','대한','관련','소개','이야기','게시물','콘텐츠','컨텐츠','모음','정리','영상','사진','다양한','그리고','때문에','있어요','합니다']);
  const words=text=>(text.match(/[\p{L}\p{N}]{2,}/gu)||[])
    .map(word=>word.replace(/(?:에서|으로|에게|까지|부터|처럼|보다|들을|들이|을|를|은|는|이|가|의|에|와|과|도)$/u,''))
    .filter(word=>word.length>=2&&word.length<=24&&!stopwords.has(word));
  const tags=[...new Set([...keywords,...words(title).slice(0,2)])].slice(0,5);
  const kind={place:'장소',event:'행사',mixed:'장소 및 행사'}[item.contentKind]||'게시물';
  for(const word of [...words(body),item.type,item.source,kind,'저장 콘텐츠']){
    if(tags.length>=2)break;
    const value=typeof word==='string'?word.trim():'';
    if(value.length>=2&&value.length<=24&&!['기타','분류보류'].includes(value)&&!tags.includes(value))tags.push(value);
  }
  return `${keyline}<p class="dtai-body" id="dtai-summary-text">${esc(body)}</p><button type="button" class="dtai-summary-toggle" data-dtai-summary-toggle aria-controls="dtai-summary-text" aria-expanded="false" hidden>더보기</button><div class="dtai-tags" aria-label="콘텐츠 키워드">${tags.map(tag=>`<span class="dtai-tag">${esc(tag)}</span>`).join('')}</div>`;
}
function dtFitSummaries(){
  document.querySelectorAll('[data-dtai-summary]').forEach(box=>{
    box.dataset.fit='1';
    const body=box.querySelector('.dtai-body'),toggle=box.querySelector('[data-dtai-summary-toggle]');
    if(!body||!toggle)return;
    const lineHeight=parseFloat(getComputedStyle(body).lineHeight)||25;
    toggle.hidden=body.scrollHeight<=lineHeight*3+1;
  });
  document.querySelectorAll('[data-dtsum]:not([data-fit])').forEach(box => {
    box.dataset.fit = '1';
    const line = box.querySelector('.dtsum-line');
    const more = box.querySelector('.dtsum-rest') || (line && line.scrollWidth > line.clientWidth + 1);
    if (!more) { box.classList.add('is-single'); const b = box.querySelector('[data-dtsum-toggle]'); b?.setAttribute('tabindex', '-1'); b?.removeAttribute('aria-expanded'); }
  });
}
new MutationObserver(() => { if (document.querySelector('[data-dtsum]:not([data-fit]),[data-dtai-summary]:not([data-fit])')) requestAnimationFrame(dtFitSummaries); }).observe(document.body, {childList:true, subtree:true});
addEventListener('resize',dtFitSummaries);
document.fonts?.ready.then(dtFitSummaries);
document.addEventListener('click', event => {
  const aiToggle=event.target.closest('[data-dtai-summary-toggle]');
  if(aiToggle){
    const box=aiToggle.closest('[data-dtai-summary]');if(!box)return;
    const open=!box.classList.contains('is-summary-open');
    box.classList.toggle('is-summary-open',open);
    aiToggle.setAttribute('aria-expanded',String(open));aiToggle.textContent=open?'접기':'더보기';
    return;
  }
  const toggle = event.target.closest('[data-dtsum-toggle]'); if (!toggle) return;
  const box = toggle.closest('[data-dtsum]'); if (!box || box.classList.contains('is-single')) return;
  const open = !box.classList.contains('is-open'); box.classList.toggle('is-open', open); toggle.setAttribute('aria-expanded', String(open));
});

/* ---------- 상세 메모 바 바로 쓰기 (2026-12-05) ---------- */
function dtMemoFit(input){ if (!input) return; input.style.height = 'auto'; input.style.height = `${input.scrollHeight}px`; }
actions.memofocus = () => { const input = document.querySelector('[data-memo-input]'); if (!input) return; input.focus(); const n = input.value.length; input.setSelectionRange(n, n); };
document.addEventListener('focusin', e => { const input = e.target.closest?.('[data-memo-input]'); if (!input) return; input.closest('.dtmemobox')?.classList.add('is-editing'); dtMemoFit(input); });
document.addEventListener('input', e => { const input = e.target.closest?.('[data-memo-input]'); if (input) dtMemoFit(input); });
document.addEventListener('keydown', e => { const input = e.target.closest?.('[data-memo-input]'); if (input && e.key === 'Escape') { input.value = items.find(i => i.id === detailId)?.memo || ''; input.blur(); } });
document.addEventListener('focusout', async e => {
  const input = e.target.closest?.('[data-memo-input]'); if (!input) return;
  const box = input.closest('.dtmemobox'); box?.classList.remove('is-editing');
  const x = items.find(i => i.id === detailId); if (!x) return;
  const memo = input.value.trim().slice(0, 300);
  box?.classList.toggle('is-empty', !memo);
  if (memo === (x.memo || '')) return;
  try { await window.PinmapContentPersistence.saveMemo(x, memo); toast(memo ? '메모를 저장했어요.' : '메모를 지웠어요.'); }
  catch (error) { input.value = x.memo || ''; toast(error.message || '메모를 저장하지 못했어요.'); }
});
