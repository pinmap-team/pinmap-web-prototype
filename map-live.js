/* Saved place map, searchable category chips, and the drawn place/course sheet. */
(() => {
  const originalRender = render;
  let categoryObserver;
  let liveMap, pinLayer, locationMarker, locationHeadingMarker, placeController, mapProviderController, courseRouteLayer;
  let clusterMarkers=[];
  let expandedKey=null, pendingPopupKey=null, restorePopupAfterAccountLoad=false, sheetStage='half', sheetHeight=null, sheetDrag=null, suppressSheetClickUntil=0, selectionZoomPending=false;
  let pendingDomesticFocus=null;
  const failedDomesticFocus=new Set();
  let mapLocationName=null, searchOpen=false, panelTab='places', favoritesOnly=false, selectedCourseId=null, activeRegion='';
  // 2026-11-24: 목록 아이콘 왼쪽 점은 선이 아니라 칠한 원(Figma Icon / list).
  const listIcon=()=>`<svg class="icon pm-list-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h11 M9 12h11 M9 18h11"/><circle class="pm-list-dot" cx="4.5" cy="6" r="1.3"/><circle class="pm-list-dot" cx="4.5" cy="12" r="1.3"/><circle class="pm-list-dot" cx="4.5" cy="18" r="1.3"/></svg>`;
  let listOpen=false, listGesture=null; // 2026-11-10 목록 시트 · 직접 핀 찍기
  let followNextFix=false;
  const markerEntries=new Map();
  let userPosition = null;
  const locationTracker=window.PinmapLocation.createTracker();
  let previewLocationPending=false, resolvedMapAddress=null;
  let userHeading = null, locationWatch = null, orientationActive = false, orientationGranted = false;
  let locationBusy = false;
  // A neutral city view remains until permission yields a real GPS fix.
  const defaultCenter=[37.5445,127.044], defaultZoom=15;
  let center = [...defaultCenter], zoom = defaultZoom, category = 'all';
  let pendingCategoryFit=false,categoryOverview=false,categoryProvider='',waitingCategoryProvider=false;
  // Keep the world tall enough to cover the visible map at every viewport size.
  const worldView={center:[0,0],zoom:0};
  let lastDomesticView={center:[...center],zoom};
  let pendingProviderView='';
  let manualMapView=false;
  const worldFloor=height=>Math.max(0,Math.ceil(Math.log2((Math.max(1,height)+24)/256)*10)/10);
  function updateWorldFloor(){
    if(!liveMap)return;
    worldView.zoom=worldFloor(liveMap.getSize().y);
    liveMap.setMinZoom(categoryOverview?0:worldView.zoom);
    liveMap.setMaxBounds(categoryOverview?null:[[-85.05112878,-540],[85.05112878,540]]);
  }
  let searchResults = null, searchQuery = '';
  const savedCoords = PM_ENV.development ? [] : [
    {id:1, lat:37.5461, lng:127.0434, kind:'cafe', image:'img/cafe.jpg'},
    {id:4, lat:37.5441, lng:127.0495, kind:'event', image:'img/exhibit.jpg'},
    {id:6, lat:37.5445, lng:127.0374, kind:'walk', image:'img/park.jpg'},
    {id:8, lat:37.5490, lng:127.0460, kind:'eat', image:'img/brunch.jpg'},
    {id:13, lat:37.5447, lng:127.0557, kind:'event', image:'img/popup-store.jpg'}, // 성수 오브젝트 팝업 (예시 위치)
    {id:9, lat:37.7720, lng:128.9470, kind:'walk', image:'img/sea-room.jpg'}  // 바다 앞 작은 숙소 · 강릉 (예시 위치)
  ];
  const mapCategories = () => {
    const saved = new Set(savedPlaces().map(place=>place.categoryId));
    return [['all','전체'],...PinmapCategories.all.filter(c=>saved.has(c.id)).map(c=>[c.id,c.label])];
  };
  const categoryIcon = (kind,active=false) => kind==='all'?`<img class="pm-category-icon" src="img/category/all-${active?'active-dark':'inactive'}.svg?v=20261127d" width="20" height="20" alt="" aria-hidden="true">`:PinmapCategories.chipIcon(({eat:'food',event:'exhibition',walk:'nature',shop:'fashion'}[kind]||kind),active);
  // 2026-11-27 지도 원형 마커: 아이콘마다 그림의 실제 중심을 원 가운데에 맞춘 marker.svg(Figma 'Map marker / 카테고리')를 써요.
  const markerGlyph = kind => { const c=PinmapCategories.get(({eat:'food',event:'exhibition',walk:'nature',shop:'fashion'}[kind]||kind))||PinmapCategories.get('other'); return `<img class="pm-category-icon lm-marker-glyph" src="img/category/${c.id}-marker.svg?v=20261127d" width="18" height="18" alt="" aria-hidden="true">`; };
  const markerDisc = glyph => `<span class="lm-drawn-marker-disc" aria-hidden="true">${glyph}</span>`;
  const categoryMarkerDisc = kind => markerDisc(markerGlyph(kind));
  const favoriteMarkerGlyph = () => `<svg class="lm-favorite-marker-glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="${FIGMA_ICON_PATHS.favStarFill}" fill="currentColor"/></svg>`;
  window.PinmapMapMarker = {disc:categoryMarkerDisc};
  const mapChipIcon = (kind,active=false) => kind==='all' ? categoryIcon('all',active) : PinmapCategories.chipIcon(kind,active);
  // 2026-11-27 Figma 'Icon / pin' · 'Icon / route'(선 아이콘). 선택돼도 채우지 않고 같은 선 모양을 써요.
  // 2026-11-30 Figma 'Map tab / 근처 장소 · pin'·'Map tab / 코스 · route': 기본은 선, 선택하면 면(핀은 같은 바깥 크기로 채우고 가운데 구멍, 코스는 양 끝 점을 채움).
  const placeTabIcon = active => `<svg class="icon lm-tab-icon lm-place-tab-icon${active?' is-active':''}" viewBox="0 0 24 24" aria-hidden="true">${active?'<path class="lm-tab-solid" fill-rule="evenodd" d="M19.32 10.17C19.32 15.66 12 21.15 12 21.15C12 21.15 4.68 15.66 4.68 10.17C4.68 8.229 5.451 6.367 6.824 4.994C8.197 3.621 10.059 2.85 12 2.85C13.941 2.85 15.803 3.621 17.176 4.994C18.549 6.367 19.32 8.229 19.32 10.17ZM15.05 10.17C15.05 11.855 13.685 13.22 12 13.22C10.315 13.22 8.95 11.855 8.95 10.17C8.95 8.485 10.315 7.12 12 7.12C13.685 7.12 15.05 8.485 15.05 10.17Z"/>':'<path class="lm-tab-line" d="M19.3202 10.1701C19.3202 15.6601 12.0002 21.1501 12.0002 21.1501C12.0002 21.1501 4.68018 15.6601 4.68018 10.1701C4.68018 8.2291 5.45118 6.3671 6.82418 4.9941C8.19718 3.6211 10.0592 2.8501 12.0002 2.8501C13.9412 2.8501 15.8032 3.6211 17.1762 4.9941C18.5492 6.3671 19.3202 8.2291 19.3202 10.1701Z M9.25488 10.17C9.25488 8.65399 10.4838 7.42505 11.9999 7.42505C13.5159 7.42505 14.7449 8.65399 14.7449 10.17C14.7449 11.6861 13.5159 12.915 11.9999 12.915C10.4838 12.915 9.25488 11.6861 9.25488 10.17Z"/>'}</svg>`;
  const courseTabIcon = active => `<svg class="icon lm-tab-icon lm-course-tab-icon${active?' is-active':''}" viewBox="0 0 24 24" aria-hidden="true"><path class="lm-tab-line" d="M7 5H15C16.061 5 17.078 5.421 17.828 6.172C18.579 6.922 19 7.939 19 9C19 10.061 18.579 11.078 17.828 11.828C17.078 12.579 16.061 13 15 13H9C8.204 13 7.441 13.316 6.879 13.879C6.316 14.441 6 15.204 6 16C6 16.796 6.316 17.559 6.879 18.121C7.441 18.684 8.204 19 9 19H17"/>${active?'<path class="lm-tab-fill" d="M2.1499 4.9999C2.1499 3.42585 3.42585 2.1499 4.9999 2.1499C6.57396 2.1499 7.8499 3.42585 7.8499 4.9999C7.8499 6.57396 6.57396 7.8499 4.9999 7.8499C3.42585 7.8499 2.1499 6.57396 2.1499 4.9999Z M16.1499 18.9999C16.1499 17.4258 17.4258 16.1499 18.9999 16.1499C20.574 16.1499 21.8499 17.4258 21.8499 18.9999C21.8499 20.574 20.574 21.8499 18.9999 21.8499C17.4258 21.8499 16.1499 20.574 16.1499 18.9999Z"/>':'<path class="lm-tab-line" d="M3 5C3 3.8954 3.8954 3 5 3C6.1046 3 7 3.8954 7 5C7 6.1046 6.1046 7 5 7C3.8954 7 3 6.1046 3 5Z M17 19C17 17.8954 17.8954 17 19 17C20.1046 17 21 17.8954 21 19C21 20.1046 20.1046 21 19 21C17.8954 21 17 20.1046 17 19Z"/>'}</svg>`;
  const localPhoto = kind => PM_ENV.development ? PM_ENV.placeholderImage : ({eat:'img/brunch.jpg',cafe:'img/cafe.jpg',event:'img/exhibit.jpg',walk:'img/park.jpg',shop:'img/lamp.jpg'})[kind] || 'img/park.jpg';
  const kindOf = tag => /restaurant|food|fast_food|bar|pub/.test(tag) ? 'eat' : /cafe|coffee|bakery/.test(tag) ? 'cafe' : /museum|gallery|theatre|artwork/.test(tag) ? 'event' : /park|garden|forest|wood/.test(tag) ? 'walk' : /shop|mall|market/.test(tag) ? 'shop' : 'walk';
  const round = (name, symbol) => `<button class="lm-round" data-lm="locate" aria-label="${name}" title="${name}">${icon(symbol)}</button>`;
  const safe = value => esc(value || '');
  const LM_RECENT_KEY='pinmap.map.recent-searches.v1';
  let recentSearches=[];
  try{const stored=JSON.parse(localStorage.getItem(LM_RECENT_KEY)||'[]');if(Array.isArray(stored))recentSearches=stored.filter(x=>typeof x==='string'&&x.trim()&&x.length<=80).slice(0,8);}catch{}
  function persistRecentSearches(){try{localStorage.setItem(LM_RECENT_KEY,JSON.stringify(recentSearches));}catch{}}
  function rememberSearch(q){const text=String(q||'').trim().replace(/\s+/g,' ').slice(0,80);if(!text)return;recentSearches=[text,...recentSearches.filter(x=>x.toLocaleLowerCase()!==text.toLocaleLowerCase())].slice(0,8);persistRecentSearches();}
  function mapRecentContent(){return recentSearchMarkup(recentSearches,{pick:'data-lm-recent',remove:'data-lm-recent-remove',clear:'data-lm-recent-clear',target:'장소'});}
  function refreshRecentSearches(){const panel=$('#lm-recent');if(!panel)return;panel.hidden=!searchOpen||!!$('#lm-search input')?.value.trim();panel.innerHTML=mapRecentContent();}
  document.addEventListener('click',event=>{
    if(page!=='map')return;
    const pick=event.target.closest('[data-lm-recent]'),remove=event.target.closest('[data-lm-recent-remove]');
    if(pick){const q=recentSearches[Number(pick.dataset.lmRecent)];if(!q)return;const input=$('#lm-search input');input.value=q;input.blur();searchPlaces(q,true);return;}
    if(remove){recentSearches.splice(Number(remove.dataset.lmRecentRemove),1);persistRecentSearches();refreshRecentSearches();$('#lm-recent .cf-recent-remove')?.focus();return;}
    if(event.target.closest('[data-lm-recent-clear]')){recentSearches=[];persistRecentSearches();refreshRecentSearches();$('#lm-search input')?.focus();}
  });
  const savedPlaces = () => {
    return PinmapPlaces.all(items).map(place=>{
      const item=place.sourceItem,loc=item.mapLocations?.[place.locationIndex];
      const sample=savedCoords.find(entry=>entry.id===item.id);
      return {id:item.id,backendId:item.backendId,placeId:place.id,locationIndex:place.locationIndex,
        categoryId:PinmapCategories.of(item).id,lat:place.lat,lng:place.lng,
        kind:item.mapKind||sample?.kind||kindOf(item.category||''),
        image:place.photo||libPhoto(item)||sample?.image||localPhoto(item.mapKind||''),
        sourceTitle:item.title,title:place.title,address:place.address||'주소 확인 필요',
        areaHint:loc?.area_hint||'',coordinateSource:loc?.coordinate_source||loc?.provider||'',
        resolutionStatus:loc?window.PinmapDomesticPlaces?.status(loc):undefined,
        countryCode:loc?.country_code||loc?.countryCode||'',category:item.category||item.type,
        description:item.desc||'',searchSummary:item.searchSummary||'',
        savedLabel:loc?.review_required?'지도 검색 위치(확인 필요)':savedAgo(item)+' 저장',
        source:'저장한 콘텐츠',saved:true,favorite:place.favorite};
    });
  };
  function content() {
    if(!mapCategories().some(([id])=>id===category))category='all';
    return `<section class="live-map lm-drawn-map${searchOpen?' is-searching':''}${window.pmMapReturn?' has-return':''}" aria-label="지도에서 장소 탐색"><div id="live-map-canvas"></div><div class="lm-place-popup t-dropdown" data-origin="bottom-center" id="lm-place-popup" hidden></div>
      <header class="lm-header">
        <h1 class="lm-sr-only">지도에서 저장한 장소 찾기</h1>
        ${window.pmMapReturn?`<button type="button" class="lm-return" data-lm-return aria-label="상세로 돌아가기" title="뒤로 가기">${icon('chevleft')}</button>`:''}<form class="lm-drawn-search" id="lm-search" role="search">${icon('search')}<input name="q" type="search" enterkeyhint="search" aria-label="지도 저장 장소 검색" placeholder="근처 장소 검색" value="${safe(searchQuery)}" autocomplete="off" maxlength="80"><button type="button" class="lm-drawn-clear" data-lm="clear-search" aria-label="검색어 지우기" ${searchQuery?'':'hidden'}>${icon('close')}</button></form>
        <section class="cf-recent lm-recent" id="lm-recent" aria-label="최근 지도 검색어" ${searchOpen&&!searchQuery.trim()?'':'hidden'}>${mapRecentContent()}</section>
        <div class="lm-categories" role="group" aria-label="지도 카테고리">${mapCategories().map(([id,label]) => `<button type="button" data-lm-cat="${id}" class="prefchip ${category===id?'selected':''}" aria-pressed="${category===id}"><span class="lm-category-art" aria-hidden="true">${mapChipIcon(id,category===id)}</span><b>${safe(label)}</b></button>`).join('')}</div>
      </header>
      <details class="lm-map-credits"><summary aria-label="지도 출처 보기" title="지도 출처 보기">${icon('info')}</summary><div class="lm-map-credits-panel"><strong>지도 출처</strong><p data-map-credit>지도 연결 중</p></div></details>
      <div class="lm-status" role="status" hidden></div>
      <div class="lm-search-results" id="lm-search-results" role="status" aria-live="polite" hidden></div>
      <div class="lm-provider-tabs t-tabs" role="tablist" aria-label="지도 종류"><span class="lm-provider-tabs-pill t-tabs-pill" aria-hidden="true"></span><button type="button" class="t-tab" role="tab" data-lm="map-provider" data-provider="naver" aria-label="네이버 지도" title="네이버 지도" aria-selected="${window.PinmapMapProviders.isKoreanCoordinate({lat:center[0],lng:center[1]})}"><img class="lm-provider-logo lm-provider-logo-naver" src="img/naver-n-logo.png" alt="" aria-hidden="true"></button><button type="button" class="t-tab" role="tab" data-lm="map-provider" data-provider="google" aria-label="구글 지도" title="구글 지도" aria-selected="${!window.PinmapMapProviders.isKoreanCoordinate({lat:center[0],lng:center[1]})}"><img class="lm-provider-logo lm-provider-logo-google" src="img/google-g-logo.png" alt="" aria-hidden="true"></button></div>
      <div class="lm-drawn-actions"><button type="button" class="lm-drawn-favorites lm-heart-motion t-like${favoritesOnly?' is-active':''}" data-lm="favorite-filter" data-liked="${favoritesOnly}" aria-label="즐겨찾기 장소만 보기" aria-pressed="${favoritesOnly}" ${panelTab==='courses'?'hidden':''}><span class="lm-heart-glyph t-like-icon">${likeHeartIcon()}</span></button>${round('현재 위치로 이동','target')}</div>
      <div class="lm-list-scrim" data-lm="close-list" hidden></div><section class="lm-list-sheet" id="lm-list-sheet" role="dialog" aria-label="저장한 장소 목록" hidden></section>
      <section class="lm-selected-host" id="lm-selected-place" aria-label="이 근방 저장된 장소"></section></section>`;
  }
  function status(message) { const el = $('#app .lm-status'); if (el) { el.textContent = message; el.hidden = !/못|실패|입력|확인|검색하고/.test(message); } }
  function syncProviderTabs(provider,animate=true){
    const bar=$('#app .lm-provider-tabs'),pill=bar?.querySelector('.lm-provider-tabs-pill');
    const active=bar?.querySelector(`[data-provider="${provider}"]`);
    if(!pill||!active)return;
    bar.querySelectorAll('.t-tab').forEach(tab=>tab.setAttribute('aria-selected',String(tab===active)));
    if(!animate||!pill.dataset.ready)pill.style.transition='none';
    pill.style.transform=`translateY(${active.offsetTop}px)`;
    pill.style.height=`${active.offsetHeight}px`;
    if(!animate||!pill.dataset.ready){void pill.offsetWidth;pill.style.removeProperty('transition');pill.dataset.ready='true';}
  }
  window.addEventListener('resize',()=>{updateWorldFloor();syncProviderTabs(mapProviderController?.current||mapRegion(),false);});
  function updateMapState(state) {
    const notice=$('#app .lm-status');
    const credit=$('#app [data-map-credit]');
    if(state.error){pendingProviderView='';waitingCategoryProvider=false;}
    if(['google','naver'].includes(state.current))syncProviderTabs(state.current);
    if(credit&&['google','naver'].includes(state.current))credit.textContent=`지도 © ${state.current==='naver'?'NAVER':'Google'}`;
    if(notice && /^(구글 지도|네이버 지도|지도 설정|지도 연결)/.test(notice.textContent)){
      notice.textContent='';
      notice.hidden=true;
    }
    if(['google','naver'].includes(state.current)){
      if(activeVisibleProvider!==state.current){
        activeVisibleProvider=state.current;
        if(liveMap&&pinLayer){
          markers();
          showResults();
          renderCourseRoute();
          if(listOpen)renderList();
        }
      }else syncMarkerVisibility();
    }else syncMarkerVisibility();
    if(pendingProviderView===state.current&&liveMap){
      pendingProviderView='';
      const view=state.current==='google'?worldView:lastDomesticView;
      if(!waitingCategoryProvider)liveMap.flyTo(view.center,view.zoom,{duration:state.current==='google'?1.2:.7});
    }
    if(waitingCategoryProvider&&state.current===categoryProvider&&liveMap){
      waitingCategoryProvider=false;
      requestAnimationFrame(fitCategoryPlaces);
    }
  }
  let activeVisibleProvider='';
  function syncMarkerVisibility(provider=visibleProvider()) {
    if(!pinLayer||!liveMap)return;
    clusterMarkers.forEach(marker=>pinLayer.removeLayer(marker));
    clusterMarkers=[];
    const eligible=[...markerEntries.values()].filter(entry=>window.PinmapMapProviders.placeProvider(entry.place)===provider);
    const selected=eligible.filter(entry=>placeKey(entry.place)===expandedKey);
    const groups=PinmapMapClusters.group(eligible.filter(entry=>placeKey(entry.place)!==expandedKey),entry=>liveMap.latLngToLayerPoint([entry.place.lat,entry.place.lng]));
    const visible=new Set([...selected,...groups.filter(group=>group.length===1).flat()]);
    for(const entry of markerEntries.values()){
      if(visible.has(entry)){
        if(!pinLayer.hasLayer(entry.marker))entry.marker.addTo(pinLayer);
        updateMarker(entry,placeKey(entry.place)===expandedKey);
      }else if(pinLayer.hasLayer(entry.marker))pinLayer.removeLayer(entry.marker);
    }
    for(const group of groups){
      if(group.length<2)continue;
      const point=[group.reduce((sum,entry)=>sum+entry.place.lat,0)/group.length,group.reduce((sum,entry)=>sum+entry.place.lng,0)/group.length];
      const marker=L.marker(point,{title:`저장한 장소 ${group.length}곳, 지도 확대`,icon:clusterIcon(group),bubblingMouseEvents:false});
      marker.on('click',()=>{
        if(liveMap.getZoom()<18)liveMap.flyTo(point,Math.min(liveMap.getZoom()+2,18),{duration:.45});
        else expandPlace(group[0].place,true,false,true);
      });
      marker.addTo(pinLayer);
      clusterMarkers.push(marker);
    }
  }
  function alignCategoryIndicator(bar) {
    const selected=bar?.querySelector('[data-lm-cat].selected');
    const indicator=bar?.querySelector('.lm-category-indicator');
    if(!selected||!indicator)return;
    const bounds=bar.getBoundingClientRect(),button=selected.getBoundingClientRect();
    const scale=bounds.width/bar.offsetWidth;
    if(!Number.isFinite(scale)||scale<=0)return;
    const left=(button.left-bounds.left+button.width/2)/scale+bar.scrollLeft-indicator.offsetWidth/2;
    bar.style.setProperty('--lm-category-position',`${left}px`);
  }
  function selectCategory(next) {
    category=next;
    const bar=document.querySelector('.lm-categories');
    bar?.querySelectorAll('[data-lm-cat]').forEach(button=>{
      const selected=button.dataset.lmCat===next;
      if(selected)button.scrollIntoView({block:'nearest',inline:'nearest',behavior:'smooth'});
      button.classList.toggle('selected',selected);
      button.setAttribute('aria-pressed',String(selected));
      const art=button.querySelector('.lm-category-art');
      if(art)art.innerHTML=mapChipIcon(button.dataset.lmCat,selected);
    });
    alignCategoryIndicator(bar);
  }
  function providerPlaces() {
    const list = searchResults || savedPlaces();
    return list.filter(x => category === 'all' || (x.categoryId || PinmapCategories.get(x.kind)?.id) === category);
  }
  const mapRegion=()=>window.PinmapMapProviders.isKoreanCoordinate(liveMap?.getCenter()||{lat:center[0],lng:center[1]})?'naver':'google';
  const visibleProvider=()=>['google','naver'].includes(mapProviderController?.current)?mapProviderController.current:mapRegion();
  const placeOnRegion=place=>window.PinmapMapProviders.placeProvider(place)===visibleProvider();
  function visiblePlaces() {
    return providerPlaces().filter(x => placeOnRegion(x)&&(!favoritesOnly || x.favorite));
  }
  const searchResultPlaces=()=>searchResults?.filter(place=>placeOnRegion(place)&&(!favoritesOnly||place.favorite))||[];
  function syncProviderPlaces() {
    const bounds=liveMap?.getBounds().pad(1);
    const list=visiblePlaces();
    mapProviderController?.setPlaces(bounds?list.filter(place=>bounds.contains([place.lat,place.lng])):list);
  }
  const placeKey=place=>place.saved&&place.placeId?place.placeId:`search:${place.id}${place.locationIndex==null?'':':'+place.locationIndex}`;
  const externalMapProvider=place=>window.PinmapMapProviders.isKoreanCoordinate(place)?'naver':'google';
  const externalMapLabel=place=>externalMapProvider(place)==='naver'?'네이버지도 바로가기':'구글지도 바로가기';
  let popupDismissTimer=null, popupGlassObserver=null;
  function externalPlaceMapUrl(place) {
    const name=String(place?.title||'').trim();
    if(!name)return '';
    if(externalMapProvider(place)==='naver')return `https://map.naver.com/p/search/${encodeURIComponent(name)}`;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}`;
  }
  const placePopupGlassPath=(width,height,tailX=width/2,side='bottom')=>{
    const w=Math.round(width),h=Math.round(height),r=Math.min(22,w/4,h/4),x=Math.max(r+16,Math.min(w-r-16,Math.round(tailX))),y=h+18;
    if(side==='top')return `path("M ${r} 18 H ${x-16} C ${x-8} 18 ${x-6} 0 ${x} 0 C ${x+6} 0 ${x+8} 18 ${x+16} 18 H ${w-r} Q ${w} 18 ${w} ${18+r} V ${y-r} Q ${w} ${y} ${w-r} ${y} H ${r} Q 0 ${y} 0 ${y-r} V ${18+r} Q 0 18 ${r} 18 Z")`;
    return `path("M ${r} 0 H ${w-r} Q ${w} 0 ${w} ${r} V ${h-r} Q ${w} ${h} ${w-r} ${h} H ${x+16} C ${x+8} ${h} ${x+6} ${y} ${x} ${y} C ${x-6} ${y} ${x-8} ${h} ${x-16} ${h} H ${r} Q 0 ${h} 0 ${h-r} V ${r} Q 0 0 ${r} 0 Z")`;
  };
  function setPopupGlassPath(popup,path){
    popup.style.setProperty('--lm-popup-glass-path',path);
    popup.querySelector?.('.lm-popup-shadow path')?.setAttribute('d',path.slice(6,-2));
  }
  const placePopupContent=place=>`<svg class="lm-popup-shadow" aria-hidden="true"><defs><filter id="lm-popup-outer-shadow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur in="SourceAlpha" stdDeviation="16"/><feOffset dy="10"/><feComposite in2="SourceAlpha" operator="out" result="outer"/><feFlood flood-color="black"/><feComposite in2="outer" operator="in"/></filter></defs><path/></svg><div class="lm-place-popup-card" role="dialog" aria-label="${safe(place.title)} 장소 정보">
    <button type="button" class="lm-place-popup-close" data-lm="close-place" aria-label="장소 창 닫기">${icon('close')}</button>
    <div class="lm-place-popup-main"><img src="${safe(place.image||localPhoto(place.kind))}" alt=""><div class="lm-place-popup-copy"><strong>${safe(place.title)}</strong><span>${icon('bookmark')}<span class="lm-place-popup-text">${safe(place.category||'장소')} · ${safe(place.savedLabel||'저장한 장소')}</span></span><span>${icon('pin')}<span class="lm-place-popup-text">${safe(place.address||'주소 정보 없음')}</span></span></div></div>
    <div class="lm-place-popup-actions"><button type="button" data-lm="open-place" data-place-key="${safe(placeKey(place))}">상세 보기</button><button type="button" data-lm="external-map" data-place-key="${safe(placeKey(place))}">${externalMapLabel(place)}</button></div>
  </div>`;
  function positionPlacePopup() {
    if(typeof liveMap==='undefined'||!liveMap||typeof expandedKey==='undefined'||!expandedKey)return;
    const popup=$('#lm-place-popup'),marker=markerEntries.get(expandedKey)?.marker.getElement();
    const disc=marker?.querySelector('.lm-drawn-marker-disc');
    if(!popup||popup.hidden||!disc)return;
    const card=popup.querySelector('.lm-place-popup-card');
    if(!card)return;
    const mapRect=liveMap.getContainer().getBoundingClientRect(),discRect=disc.getBoundingClientRect();
    const width=card.offsetWidth,height=card.offsetHeight,markerX=discRect.left+discRect.width/2-mapRect.left;
    if(!width||!height)return;
    const centerX=Math.max(width/2+8,Math.min(mapRect.width-width/2-8,markerX));
    const above=discRect.top-mapRect.top-height-24,side=above>=80?'bottom':'top';
    const top=side==='bottom'?above:discRect.bottom-mapRect.top+24;
    popup.style.left=`${centerX}px`;
    popup.style.setProperty('top',`${top}px`,'important');
    popup.dataset.tailSide=side;
    setPopupGlassPath(popup,placePopupGlassPath(width,height,markerX-(centerX-width/2),side));
  }
  function openPlacePopup(place) {
    const popup=$('#lm-place-popup');if(!popup)return;
    pendingPopupKey=null;
    if(popupDismissTimer)clearTimeout(popupDismissTimer);
    popupDismissTimer=null;
    popup.classList?.remove('is-closing');
    popup.classList?.add('is-open');
    popup.inert=false;
    popup.innerHTML=placePopupContent(place);
    popup.hidden=false;
    popupGlassObserver?.disconnect();
    const card=popup.querySelector?.('.lm-place-popup-card');
    if(card){
      const syncGlass=()=>{
        if(card.offsetWidth&&card.offsetHeight)setPopupGlassPath(popup,placePopupGlassPath(card.offsetWidth,card.offsetHeight));
        positionPlacePopup();
      };
      syncGlass();
      if(typeof ResizeObserver==='function'){
        popupGlassObserver=new ResizeObserver(syncGlass);
        popupGlassObserver.observe(card);
      }
    }
    if(typeof requestAnimationFrame==='function')requestAnimationFrame(positionPlacePopup);
  }
  function markerIcon(place,expanded=false) {
    const favorite=favoritesOnly&&place.favorite;
    return L.divIcon({className:`lm-photo-marker lm-drawn-marker${favorite?' is-favorite':''}${expanded?' is-selected':''}`,
      html:`<span class="lm-drawn-marker-body">${favorite?markerDisc(favoriteMarkerGlyph()):categoryMarkerDisc(place.categoryId||place.kind)}<span class="lm-drawn-marker-label">${safe(place.title)}</span></span>`,
      iconSize:[86,64],iconAnchor:[43,18]});
  }
  function clusterIcon(group) {
    const count=group.length;
    return L.divIcon({className:`lm-drawn-cluster${favoritesOnly?' is-favorite':''}`,html:`<span class="lm-drawn-cluster-disc" data-count="${count}">+${count}</span>`,iconSize:favoritesOnly?[40,40]:[34,34],iconAnchor:favoritesOnly?[20,20]:[17,17]});
  }
  function fitMapPlaces(places,emptyMessage,paddingX=32,sheetHeightLimit=null) {
    if(!liveMap)return false;
    const points=places.filter(place=>Number.isFinite(place.lat)&&Number.isFinite(place.lng));
    if(!points.length){if(emptyMessage)toast(emptyMessage);return false;}
    const canvas=liveMap.getContainer().getBoundingClientRect();
    const header=$('#app .lm-header')?.getBoundingClientRect();
    const sheet=$('#lm-selected-place .lm-sheet')?.getBoundingClientRect();
    const height=canvas.bottom-canvas.top;
    const top=Math.min(Math.max(24,(header?.bottom||canvas.top+132)-canvas.top+20),Math.max(24,height-144));
    // Keep the badges above the sheet and its two round controls.
    const sheetTop=sheetHeightLimit?Math.max(sheet?.top??canvas.bottom,canvas.bottom-sheetHeightLimit):sheet?.top??canvas.bottom-162;
    const bottom=Math.min(Math.max(24,canvas.bottom-sheetTop+148),Math.max(24,height-top-96));
    liveMap.fitBounds(points.map(place=>[place.lat,place.lng]),{paddingTopLeft:[paddingX,top],paddingBottomRight:[paddingX,bottom],maxZoom:15,animate:true});
    return true;
  }
  function fitFavoritePlaces() {
    fitMapPlaces(visiblePlaces(),'지도에 표시할 즐겨찾기 장소가 없어요.');
  }
  function fitCategoryPlaces() {
    if(!liveMap)return;
    const requested=categoryProvider||mapProviderController?.requested;
    if(requested&&mapProviderController?.current!==requested){waitingCategoryProvider=true;return;}
    manualMapView=true;followNextFix=false;
    const places=visiblePlaces();
    liveMap.setMinZoom(0);
    liveMap.setMaxBounds(null);
    const sheet=$('#lm-selected-place .lm-sheet');
    const halfHeight=Math.min(383,Math.max(162,liveMap.getContainer().getBoundingClientRect().height-144));
    const lowerSheet=sheet&&sheet.getBoundingClientRect().height>halfHeight+1;
    if(lowerSheet)setSheetStage('half');
    fitMapPlaces(places,pendingCategoryFit?'':'지도에 표시할 장소가 없어요.',48,lowerSheet?halfHeight:null);
  }
  function updateMarker(entry,expanded) {
    // Keep the existing photo/SVG nodes and Leaflet anchor so CSS can interpolate.
    entry.marker.setZIndexOffset(expanded?2000:0);
    const element=entry.marker.getElement();
    element?.classList.toggle('is-selected',expanded);
    element?.setAttribute('aria-label',`${entry.place.title}, ${entry.place.category}, 장소 정보 보기`);
    element?.setAttribute('aria-current',String(expanded));
    element?.setAttribute('aria-controls','lm-selected-place');
  }
  function clearSelection(resetProvider=true,animatePopup=false) {
    pendingPopupKey=null;
    const popup=$('#lm-place-popup');
    popupGlassObserver?.disconnect();popupGlassObserver=null;
    if(popupDismissTimer)clearTimeout(popupDismissTimer);
    popupDismissTimer=null;
    if(popup){
      if(animatePopup&&!popup.hidden&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
        popup.classList.remove('is-open');popup.classList.add('is-closing');
        popup.inert=true;
        popupDismissTimer=setTimeout(()=>{
          popupDismissTimer=null;
          if(!popup.classList.contains('is-closing'))return;
          popup.hidden=true;popup.replaceChildren();popup.classList.remove('is-closing');popup.inert=false;
        },150);
      }else{
        popup.hidden=true;popup.replaceChildren();popup.classList?.remove('is-open','is-closing');popup.inert=false;
      }
    }
    if(expandedKey&&markerEntries.has(expandedKey))updateMarker(markerEntries.get(expandedKey),false);
    expandedKey=null;
    document.querySelectorAll('.lm-drawn-place-row.is-selected').forEach(row=>row.classList.remove('is-selected'));
    $('#app .live-map')?.classList.remove('has-selected-place');
    if(resetProvider)mapProviderController?.selectPlace(null);
  }
  function nearbyPlaces() {
    const bounds=liveMap?.getBounds().pad(1);
    return savedPlaces().filter(place=>placeOnRegion(place)&&(category==='all'||(place.categoryId || PinmapCategories.get(place.kind)?.id)===category)&&(!bounds||bounds.contains([place.lat,place.lng])));
  }
  function setSheetStage(stage) {
    sheetStage=stage;sheetHeight=null;
    const sheet=$('#lm-selected-place .lm-sheet');if(!sheet)return;
    sheet.style.removeProperty('--lm-sheet-height');sheet.classList.remove('is-dragging','is-peek','is-half','is-full');sheet.classList.add('is-'+stage);
    sheet.closest('.live-map')?.style.setProperty('--lm-drawn-sheet-height',stage==='peek'?'162px':stage==='full'?'100%':'383px');
    const handle=sheet.querySelector('.lm-sheet-handle');
    handle?.setAttribute('aria-expanded',String(stage!=='peek'));
  }
  function setSheetHeight(height) {
    const sheet=$('#lm-selected-place .lm-sheet');if(!sheet)return;
    sheetHeight=Math.max(162,Math.min(sheet.parentElement.clientHeight,height));
    sheetStage=sheetHeight<=230?'peek':sheetHeight>=sheet.parentElement.clientHeight-1?'full':'half';
    sheet.classList.remove('is-peek','is-half','is-full');sheet.classList.add('is-'+sheetStage);
    sheet.style.setProperty('--lm-sheet-height',sheetHeight+'px');
    sheet.closest('.live-map')?.style.setProperty('--lm-drawn-sheet-height',sheetHeight+'px');
    sheet.querySelector('.lm-sheet-handle')?.setAttribute('aria-expanded',String(sheetHeight>162));
  }
  function raiseSheetForPlacePopup() {
    const sheet=$('#lm-selected-place .lm-sheet');if(!sheet)return;
    const halfHeight=Math.min(383,Math.max(162,sheet.parentElement.clientHeight-144));
    if(sheet.getBoundingClientRect().height<halfHeight-1)setSheetStage('half');
  }
  function closePopupWhenSheetRaised(previousHeight,nextHeight) {
    const sheet=$('#lm-selected-place .lm-sheet'),popup=$('#lm-place-popup');
    if(!sheet||!expandedKey||(popup?.hidden!==false&&!pendingPopupKey))return;
    const halfHeight=Math.min(383,Math.max(162,sheet.parentElement.clientHeight-144));
    if(nextHeight<halfHeight-1||nextHeight<=previousHeight+1)return;
    clearSelection(true,true);
    syncMarkerVisibility();
    refreshSheetPlaces();
  }
  function bindSheetHandle(sheet) {
    const handle=sheet.querySelector('.lm-sheet-handle');
    handle.addEventListener('pointerdown',event=>{
      if(event.pointerType==='mouse'&&event.button!==0)return;
      sheetDrag={id:event.pointerId,y:event.clientY,height:sheet.getBoundingClientRect().height,moved:false};
      handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener('pointermove',event=>{
      if(!sheetDrag||event.pointerId!==sheetDrag.id)return;
      const delta=sheetDrag.y-event.clientY;
      if(Math.abs(delta)>6)sheetDrag.moved=true;
      if(!sheetDrag.moved)return;
      event.preventDefault();sheet.classList.add('is-dragging');
      setSheetHeight(sheetDrag.height+delta);
      closePopupWhenSheetRaised(sheetDrag.height,sheetHeight);
    });
    const finish=event=>{
      if(!sheetDrag||event.pointerId!==sheetDrag.id)return;
      const drag=sheetDrag;sheetDrag=null;
      if(!drag.moved)return;
      suppressSheetClickUntil=Date.now()+350;
      sheet.classList.remove('is-dragging');
      setSheetHeight(drag.height+drag.y-event.clientY);
      closePopupWhenSheetRaised(drag.height,sheetHeight);
    };
    handle.addEventListener('pointerup',finish);handle.addEventListener('pointercancel',finish);
    handle.addEventListener('click',()=>{
      if(Date.now()<suppressSheetClickUntil)return;
      const stages=['peek','half','full'];
      const previousHeight=sheet.getBoundingClientRect().height,next=stages[(stages.indexOf(sheetStage)+1)%stages.length];
      setSheetStage(next);
      closePopupWhenSheetRaised(previousHeight,next==='peek'?162:next==='full'?sheet.parentElement.clientHeight:Math.min(383,Math.max(162,sheet.parentElement.clientHeight-144)));
    });
    handle.addEventListener('keydown',event=>{
      if(!['ArrowUp','ArrowDown'].includes(event.key))return;
      event.preventDefault();const stages=['peek','half','full'];
      const previousHeight=sheet.getBoundingClientRect().height,next=stages[Math.max(0,Math.min(stages.length-1,stages.indexOf(sheetStage)+(event.key==='ArrowUp'?1:-1)))];
      setSheetStage(next);
      closePopupWhenSheetRaised(previousHeight,next==='peek'?162:next==='full'?sheet.parentElement.clientHeight:Math.min(383,Math.max(162,sheet.parentElement.clientHeight-144)));
    });
  }
  const favoriteButton = place => place.saved ? `<button type="button" class="lm-carousel-heart lm-heart-motion t-like${place.favorite?' is-active':''}" data-lm="toggle-favorite" data-place-key="${safe(placeKey(place))}" data-liked="${!!place.favorite}" aria-pressed="${!!place.favorite}" aria-label="${safe(place.title)} 장소 즐겨찾기"><span class="lm-heart-glyph t-like-icon">${likeHeartIcon()}</span></button>` : '';
  function playHeartMotion(button, liked) {
    button.dataset.liked=String(liked);
    button.querySelector('.lm-heart-burst')?.remove();
    button.classList.remove('is-bursting','is-unfavoriting');
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    // Restart the icon motion when the same star is tapped again before it finishes.
    void button.offsetWidth;
    if(!liked){
      button.classList.add('is-unfavoriting');
      window.setTimeout(()=>button.classList.remove('is-unfavoriting'),240);
      return;
    }
    const burst=document.createElement('span');
    burst.className='lm-heart-burst t-like-particles';
    burst.setAttribute('aria-hidden','true');
    for(let index=0;index<8;index++){
      const dot=document.createElement('i');
      const angle=(index*45-90)*Math.PI/180;
      const distance=20+(index%3-1)*3;
      dot.style.setProperty('--px',`${Math.round(Math.cos(angle)*distance)}px`);
      dot.style.setProperty('--py',`${Math.round(Math.sin(angle)*distance)}px`);
      dot.style.setProperty('--pdelay',`${index%2*25}ms`);
      burst.append(dot);
    }
    button.append(burst);
    button.classList.add('is-bursting');
    window.setTimeout(()=>{if(!burst.isConnected)return;burst.remove();button.classList.remove('is-bursting');},650);
  }
  window.PinmapHeartMotion = playHeartMotion;
  function courseGroup(title, courses, emptyText) {
    return PinmapMapCourseList.section(title,courses,emptyText,safe,{selectedId:selectedCourseId});
  }
  function sortedSheetPlaces() {
    const active=markerEntries.get(expandedKey)?.place;
    const point=active&&Number.isFinite(active.lat)&&Number.isFinite(active.lng)?active:liveMap?.getCenter();
    return (favoritesOnly ? visiblePlaces() : searchResults ? visiblePlaces() : nearbyPlaces())
      .sort((a,b)=>point ? (a.lat-point.lat)**2+(a.lng-point.lng)**2-(b.lat-point.lat)**2-(b.lng-point.lng)**2 : 0);
  }
  const placeListMarkup=list=>list.length?list.map(place=>`<article class="lm-drawn-place-row${placeKey(place)===expandedKey?' is-selected':''}" data-lm="select-place" data-place-key="${safe(placeKey(place))}">${PinmapPlacePhotos.markup(place.backendId,place.locationIndex,place.image||localPhoto(place.kind),'lm-drawn-place-photo')}<div class="lm-drawn-place-copy"><button type="button" class="lm-drawn-place-main" aria-label="${safe(place.title)} 지도에서 보기"><span class="lm-drawn-place-heading"><strong>${safe(place.title)}</strong><small>${safe(place.category||'장소')}</small></span></button><button type="button" class="lm-drawn-place-address" data-lm="open-place" data-place-key="${safe(placeKey(place))}" aria-label="${safe(place.title)} 상세 보기, ${safe(place.address||'주소 정보 없음')}">${safe(place.address||'주소 정보 없음')}</button><span class="lm-drawn-place-description">${safe(place.description||place.searchSummary||'')}</span></div>${favoriteButton(place)}</article>`).join(''):'<p class="lm-drawn-empty">이 근처에 저장한 장소가 없어요.</p>';
  function refreshSheetPlaces(scrollToTop=false) {
    const container=$('#lm-selected-place .lm-drawn-place-list');
    if(!container){renderSheet();return;}
    const panel=container.closest('#lm-panel-places'),previousScroll=panel?.scrollTop||0;
    container.innerHTML=placeListMarkup(sortedSheetPlaces());
    if(panel)panel.scrollTop=scrollToTop?0:previousScroll;
  }
  function renderSheet() {
    const host=$('#lm-selected-place');if(!host)return;
    window.unmountCourseThumbnails?.();
    const list=sortedSheetPlaces();
    const courses=window.PinmapCourses?.list?.()||[];
    const courseGroups=PinmapMapCourseList.group(courses);
    if(!courses.some(saved=>saved.id===selectedCourseId))selectedCourseId=courses[0]?.id||null;
    host.setAttribute('aria-label','근처 장소와 코스');
    host.innerHTML=`<section class="lm-sheet is-${sheetStage}" aria-label="지도 목록">
      <button type="button" class="lm-sheet-handle" aria-label="지도 목록 높이 조절" aria-expanded="${sheetStage!=='peek'}"><span></span></button>
      <div class="lm-drawn-tabs t-tabs" role="tablist" aria-label="지도 목록 종류"><span class="lm-drawn-tab-pill t-tabs-pill" aria-hidden="true"></span><button type="button" class="t-tab" role="tab" id="lm-tab-places" data-lm="show-places" aria-selected="${panelTab==='places'}" aria-controls="lm-panel-places">${placeTabIcon(panelTab==='places')}<span>근처 장소</span></button><button type="button" class="t-tab" role="tab" id="lm-tab-courses" data-lm="show-courses" aria-selected="${panelTab==='courses'}" aria-controls="lm-panel-courses">${courseTabIcon(panelTab==='courses')}<span>코스</span></button></div>
      <div class="lm-sheet-scroll t-page-slide" data-map-panel="${panelTab}"><section id="lm-panel-places" class="t-page" data-page-id="1" role="tabpanel" aria-labelledby="lm-tab-places" aria-hidden="${panelTab!=='places'}" ${panelTab==='places'?'':'inert'}><div class="lm-drawn-place-list">${placeListMarkup(list)}</div></section>
      <section id="lm-panel-courses" class="t-page" data-page-id="2" role="tabpanel" aria-labelledby="lm-tab-courses" aria-hidden="${panelTab!=='courses'}" ${panelTab==='courses'?'':'inert'}><div class="lm-drawn-course-list">${courseGroup('앞으로 갈 코스',courseGroups.upcoming,'예정된 코스가 없어요.')}<button type="button" class="pm-course-add" data-course-new aria-label="코스 추가하기">${icon('plus')}</button>${courseGroup('지난 코스',courseGroups.past,'지난 코스가 없어요.')}</div></section></div>
    </section>`;
    if(sheetHeight===null)setSheetStage(sheetStage);else setSheetHeight(sheetHeight);
    bindSheetHandle(host.querySelector('.lm-sheet'));
    syncTabPill(false);
    if(panelTab==='courses')requestAnimationFrame(()=>window.mountCourseThumbnails?.());
    renderCourseRoute();
  }
  function syncTabPill(animate=true){
    const bar=$('#lm-selected-place .lm-drawn-tabs'),pill=bar?.querySelector('.lm-drawn-tab-pill');
    const active=bar?.querySelector('[aria-selected="true"]');
    if(!pill||!active)return;
    if(!animate)pill.style.transition='none';
    pill.style.width=`${active.offsetWidth}px`;
    pill.style.transform=`translateX(${active.offsetLeft}px)`;
    if(!animate){void pill.offsetWidth;pill.style.removeProperty('transition');}
  }
  function switchPanelTab(next){
    if(next===panelTab)return;
    if(next==='courses'){clearSelection();refreshSheetPlaces();}
    panelTab=next;
    const favoriteFilter=$('#app .lm-drawn-favorites');
    if(favoriteFilter)favoriteFilter.hidden=next==='courses';
    const scroll=$('#lm-selected-place .lm-sheet-scroll');
    if(!scroll){renderSheet();return;}
    scroll.dataset.mapPanel=next;
    for(const tab of ['places','courses']){
      const selected=tab===next,button=$(`#lm-tab-${tab}`),panel=$(`#lm-panel-${tab}`);
      button?.setAttribute('aria-selected',String(selected));
      panel?.setAttribute('aria-hidden',String(!selected));
      if(panel)panel.inert=!selected;
    }
    $('#lm-tab-places')?.querySelector('.lm-place-tab-icon')?.replaceWith((()=>{const template=document.createElement('template');template.innerHTML=placeTabIcon(next==='places');return template.content.firstChild;})());
    $('#lm-tab-courses')?.querySelector('.lm-course-tab-icon')?.replaceWith((()=>{const template=document.createElement('template');template.innerHTML=courseTabIcon(next==='courses');return template.content.firstChild;})());
    syncTabPill();
    renderCourseRoute();
    if(next==='courses')requestAnimationFrame(()=>window.mountCourseThumbnails?.());
    else window.setTimeout(()=>{if(panelTab==='places')window.unmountCourseThumbnails?.();},250);
  }
  window.addEventListener('resize',()=>{if(page==='map')syncTabPill(false);});
  function renderCourseRoute() {
    if(!liveMap||!courseRouteLayer)return;
    courseRouteLayer.clearLayers();
    if(panelTab!=='courses'){if(pinLayer&&!liveMap.hasLayer(pinLayer)){pinLayer.addTo(liveMap);syncMarkerVisibility();}return;}
    if(pinLayer&&liveMap.hasLayer(pinLayer))liveMap.removeLayer(pinLayer);
    if(!selectedCourseId)return;
    const saved=(window.PinmapCourses?.list?.()||[]).find(value=>value.id===selectedCourseId);
    if(!saved)return;
    const shown=saved?.places.filter(place=>{
      const location=place.sourceItem?.mapLocations?.[place.locationIndex];
      return placeOnRegion({...place,countryCode:location?.country_code||location?.countryCode||'',
        coordinateSource:location?.coordinate_source||location?.provider||''});
    })||[];
    const points=shown.map(place=>[place.lat,place.lng]).filter(point=>point.every(Number.isFinite));
    if(points.length>1)L.polyline(points,{color:'#282828',weight:2.5,opacity:1,lineJoin:'round',lineCap:'round',interactive:false}).addTo(courseRouteLayer);
    shown.forEach(place=>{
      if(!Number.isFinite(place.lat)||!Number.isFinite(place.lng))return;
      L.marker([place.lat,place.lng],{interactive:false,keyboard:false,icon:L.divIcon({
        className:'lm-drawn-marker',html:`<span class="lm-drawn-marker-body">${markerDisc(icon('pin'))}<span class="lm-drawn-marker-label">${safe(place.title)}</span></span>`,
        iconSize:[86,64],iconAnchor:[43,18]
      })}).addTo(courseRouteLayer);
    });
  }
  function renderList(){
    const sheet=$('#lm-list-sheet');if(!sheet)return;
    const list=visiblePlaces();
    sheet.innerHTML=`<div class="lm-list-head"><h2>${searchResults?'검색 결과':'이 근처 저장한 곳'} <span>${list.length}곳</span></h2><button type="button" class="lm-list-close" data-lm="close-list" aria-label="목록 닫기">${icon('close')}</button></div><ul class="lm-list">${list.map(place=>`<li><div class="lm-list-row" data-lm="open-place" data-place-key="${safe(placeKey(place))}">${PinmapPlacePhotos.markup(place.backendId,place.locationIndex,place.image||localPhoto(place.kind))}<button type="button" class="lm-list-copy" data-lm="open-place" data-place-key="${safe(placeKey(place))}"><span><b>${safe(place.title)}</b><small>${safe(place.category||'검색 결과')}</small><em>${safe(place.address||'주소 정보 없음')}</em></span></button></div>${favoriteButton(place)}</li>`).join('')}</ul>`;
  }
  function setList(open,focus=true){
    listOpen=open;const sheet=$('#lm-list-sheet'),map=$('#app .live-map');if(!sheet)return;
    if(open)renderList();
    sheet.hidden=!open;const scrim=$('#app .lm-list-scrim');if(scrim)scrim.hidden=!open;map?.classList.toggle('is-listing',open);
    $('#lm-selected-place .lm-list-tab')?.setAttribute('aria-expanded',String(open));
    if(focus)requestAnimationFrame(()=>(open?sheet.querySelector('.lm-list-close'):$('#lm-selected-place .lm-list-tab'))?.focus());
  }
  // 아래 카드 · 목록 손잡이를 위/아래로 밀면 목록 시트를 열고 닫아요(가로로 넘기는 동작과 구분)
  document.addEventListener('pointerdown',event=>{
    if(page!=='map')return;
    const zone=event.target.closest('#lm-selected-place .lm-list-tab,#lm-list-sheet');
    if(zone)listGesture={id:event.pointerId,x:event.clientX,y:event.clientY,closing:!!zone.closest('#lm-list-sheet')};
  });
  document.addEventListener('pointerup',event=>{
    if(!listGesture||listGesture.id!==event.pointerId)return;
    const g=listGesture;listGesture=null;
    const dx=event.clientX-g.x,dy=event.clientY-g.y;
    if(Math.abs(dx)<40||Math.abs(dx)<Math.abs(dy)*1.2)return; // 왼쪽 책갈피를 오른쪽으로 밀면 열고, 목록을 왼쪽으로 밀면 닫아요
    suppressSheetClickUntil=Date.now()+350;
    if(!g.closing&&dx>0)setList(true);else if(g.closing&&dx<0)setList(false);
  });
  document.addEventListener('pointercancel',()=>{listGesture=null;});
  document.addEventListener('keydown',event=>{
    if(page!=='map'||event.key!=='Escape')return;
    if(listOpen)setList(false);
    else if(searchOpen){searchOpen=false;$('#app .live-map')?.classList.remove('is-searching');$('#lm-search input')?.blur();refreshRecentSearches();}
  });
  function expandPlace(place,moveMap=true,scrollCard=true,showPopup=false) {
    if(!placeOnRegion(place))return;
    if(pendingDomesticFocus&&pendingDomesticFocus.placeId!==placeKey(place))pendingDomesticFocus=null;
    const key=placeKey(place),entry=markerEntries.get(key);if(!entry)return;
    if(expandedKey!==key){clearSelection(false);expandedKey=key;syncMarkerVisibility();updateMarker(entry,true);window.PinmapFx?.landCard(key);}
    mapProviderController?.selectPlace(place);
    refreshSheetPlaces(true);
    const resultsPanel=$('#lm-search-results');if(resultsPanel)resultsPanel.hidden=true;
    if(showPopup)raiseSheetForPlacePopup();
    if(moveMap||showPopup){
      const previousZoom=liveMap.getZoom(),zoom=moveMap?Math.max(previousZoom,15):previousZoom,size=liveMap.getSize();
      // The anchor is 18px below the marker disc's top edge. At y=390 the
      // 178px card sits at y=170, with its tail 6px above the disc.
      const badgeY=Math.min(390,Math.max(230,size.y-180));
      const point=liveMap.latLngToContainerPoint?.([place.lat,place.lng]);
      const needsFocus=zoom!==previousZoom||!point||Math.abs(point.x-size.x/2)>2||Math.abs(point.y-badgeY)>2;
      if(showPopup){
        if(needsFocus&&typeof liveMap.once==='function'){
          pendingPopupKey=key;
          const popup=$('#lm-place-popup');if(popup){popup.hidden=true;popup.classList?.remove('is-open');}
          liveMap.once('moveend',()=>{if(expandedKey===key&&pendingPopupKey===key)openPlacePopup(place);});
        }else openPlacePopup(place);
      }
      if(needsFocus){
        const centerPoint=liveMap.project([place.lat,place.lng],zoom).add([0,size.y/2-badgeY]);
        if(zoom!==previousZoom)selectionZoomPending=true;
        liveMap.setView(liveMap.unproject(centerPoint,zoom),zoom,{animate:true});
      }
    }
  }
  function addLoadedMarker(place){
    const key=placeKey(place),existing=markerEntries.get(key);
    if(existing){
      const moved=existing.place.lat!==place.lat||existing.place.lng!==place.lng;
      const changed=moved||existing.place.coordinateSource!==place.coordinateSource||existing.place.address!==place.address;
      existing.place=place;
      if(moved)existing.marker.setLatLng([place.lat,place.lng]);
      if(expandedKey===key)mapProviderController?.selectPlace(place);
      return changed;
    }
    const marker=L.marker([place.lat,place.lng],{title:place.title,icon:markerIcon(place),bubblingMouseEvents:false});
    const entry={place,marker};markerEntries.set(key,entry);
    marker.on('click',()=>expandPlace(entry.place,false,true,true));
    return true;
  }
  function syncPartialPlaces(){
    if(page!=='map'||detailId||!liveMap||!pinLayer)return;
    const pendingFocus=window.pmMapFocus;
    if(typeof pendingFocus==='string'&&savedPlaces().some(place=>place.placeId===pendingFocus)){render();return;}
    const list=visiblePlaces();
    let added=false;
    for(const place of list)if(addLoadedMarker(place))added=true;
    if(!added)return;
    syncProviderPlaces();
    syncMarkerVisibility();
    refreshSheetPlaces();
    status(`${list.length}개 저장 장소`);
  }
  function markers() {
    if (!liveMap) return;
    clearSelection();markerEntries.clear();pinLayer.clearLayers();clusterMarkers=[];
    const list = visiblePlaces();
    syncProviderPlaces();
    list.forEach(addLoadedMarker);
    syncMarkerVisibility();
    refreshSheetPlaces();
    status(searchResults ? `${list.length}개 저장 장소 검색 결과` : `${list.length}개 저장 장소`);
  }
  function mount(followLocation=true) {
    if (!window.L) { status('지도 라이브러리를 불러오지 못했어요.'); return; }
    liveMap = L.map('live-map-canvas',{
      zoomControl:false, zoomAnimation:true, markerZoomAnimation:true,minZoom:0,zoomSnap:.1,zoomDelta:.5,
      maxBounds:[[-85.05112878,-540],[85.05112878,540]],maxBoundsViscosity:1,
      wheelPxPerZoomLevel:100
    }).setView(center,zoom);
    updateWorldFloor();
    const cancelCategoryFit=()=>{pendingCategoryFit=false;waitingCategoryProvider=false;categoryProvider='';};
    liveMap.getContainer().addEventListener('pointerdown',cancelCategoryFit,{passive:true});
    liveMap.getContainer().addEventListener('wheel',cancelCategoryFit,{passive:true});
    liveMap.on('resize',updateWorldFloor);
    const dismissPopupOnMapGesture=()=>{
      pendingDomesticFocus=null;
      if($('#lm-place-popup')?.hidden!==false&&!pendingPopupKey)return;
      clearSelection(true,true);
      syncMarkerVisibility();
      refreshSheetPlaces();
    };
    liveMap.on('dragstart',()=>{manualMapView=true;followNextFix=false;dismissPopupOnMapGesture();});
    liveMap.on('zoomstart',()=>{
      if(selectionZoomPending)return;
      dismissPopupOnMapGesture();
    });
    liveMap.on('zoomend',()=>{selectionZoomPending=false;});
    activeRegion=mapRegion();
    mapProviderController=window.attachPinmapBasemap(liveMap,updateMapState,{preferredProvider:categoryOverview?categoryProvider:''});
    requestAnimationFrame(()=>syncProviderTabs(mapRegion(),false));
    courseRouteLayer=L.layerGroup().addTo(liveMap);
    pinLayer = L.layerGroup().addTo(liveMap); markers(); drawLocation();
    window.PinmapDomesticPlaces?.resolve(items);
    locate({recenter:followLocation&&!manualMapView&&!mapLocationName&&!searchResults,automatic:true});
    liveMap.on('moveend', () => { center=[liveMap.getCenter().lat,liveMap.getCenter().lng]; zoom=liveMap.getZoom(); const region=mapRegion();if(region==='naver'&&mapProviderController?.current==='naver')lastDomesticView={center:[...center],zoom};if(region!==activeRegion){activeRegion=region;markers();renderCourseRoute();showResults();}else{syncProviderPlaces();syncMarkerVisibility();if(searchOpen&&searchQuery&&!expandedKey)searchPlaces(searchQuery);else refreshSheetPlaces();} if($('#lm-place-popup')?.hidden===false)requestAnimationFrame(positionPlacePopup); });
    requestAnimationFrame(() => {liveMap?.invalidateSize();updateWorldFloor();});
  }
  // Account pages can finish loading after the map opens. Rebuild its pins and
  // categories once the final set of saved places is available.
  window.addEventListener('pinmap:account-content-partial',syncPartialPlaces);
  window.addEventListener('pinmap:domestic-place-resolved',event=>{
    if(pendingDomesticFocus&&event.detail?.itemId===pendingDomesticFocus.itemId&&event.detail?.index===pendingDomesticFocus.index){
      const {placeId:focus}=pendingDomesticFocus;
      pendingDomesticFocus=null;
      window.pmMapFocus=focus;
      if(event.detail?.status!=='matched')failedDomesticFocus.add(focus);
      if(page==='map'&&!detailId)render();
      return;
    }
    syncPartialPlaces();
  });
  window.addEventListener('pinmap:account-loaded', () => {
    if (page !== 'map' || detailId || !liveMap) return;
    const selected = markerEntries.get(expandedKey)?.place;
    const popup=$('#lm-place-popup');
    const restorePopup=Boolean(selected?.saved && popup && (!popup.hidden||pendingPopupKey===placeKey(selected)));
    if (selected?.saved) window.pmMapFocus = selected.placeId;
    restorePopupAfterAccountLoad=restorePopup;
    render();
  });
  pages.map=content; // Register the active map renderer with the shared route policy.
  render = function() {
    categoryObserver?.disconnect();
    popupGlassObserver?.disconnect();popupGlassObserver=null;
    sheetDrag=null;expandedKey=null;pendingPopupKey=null;selectionZoomPending=false;markerEntries.clear();
    window.unmountCourseMap?.();
    window.unmountCourseThumbnails?.();
    stopLocation();
    if (liveMap) { liveMap.remove(); liveMap=null; mapProviderController=null; courseRouteLayer=null; locationMarker=null; locationHeadingMarker=null; }
    const isMap = page === 'map' && !detailId;
    if(!isMap){window.pmMapReturn=null;pendingCategoryFit=false;pendingDomesticFocus=null;window.pmMapFocus=null;window.pmMapOpenFocusedPlace=false;}
    document.body.classList.toggle('live-map-page',isMap);
    // A post focus fits all its places. A detail link selects one saved marker.
    const focusId = isMap ? window.pmMapFocus : null;
    const exactPlace = typeof focusId === 'string';
    const focused = focusId == null ? [] : savedPlaces().filter(place=>exactPlace ? place.placeId===focusId : place.id===focusId);
    const target = focused[0];
    const awaitingDomestic=Boolean(exactPlace&&target&&!failedDomesticFocus.has(target.placeId)&&(!target.resolutionStatus||target.resolutionStatus==='pending')&&/^google_places$/i.test(target.coordinateSource||'')&&window.PinmapMapProviders.isKoreanCoordinate(target));
    const targetProvider=target&&window.PinmapMapProviders.placeProvider(target);
    const reopenPopup=Boolean((restorePopupAfterAccountLoad||window.pmMapOpenFocusedPlace)&&exactPlace&&target);
    restorePopupAfterAccountLoad=false;
    if(target&&!awaitingDomestic)window.pmMapOpenFocusedPlace=false;
    if (focusId != null) {
      categoryOverview=false;
      window.pmMapFocus = exactPlace&&!target ? focusId : null;
      searchResults = null; searchQuery = ''; category = 'all';
      if (targetProvider&&!awaitingDomestic) { center = [target.lat,target.lng]; zoom = 15; }
      if (exactPlace && target) {
        searchOpen = false;
        panelTab = 'places';
        if (!target.favorite) favoritesOnly = false;
      }
    }
    if (isMap) { $('#app').innerHTML=content();
      window.PinmapBottomNav?.mount();
      const categoryBar=document.querySelector('.lm-categories');
      alignCategoryIndicator(categoryBar);
      categoryObserver=new ResizeObserver(()=>alignCategoryIndicator(categoryBar));
      categoryObserver.observe(categoryBar);
      mount(focusId==null);
      if(pendingCategoryFit&&window.PinmapAccountLoaded&&focusId==null){pendingCategoryFit=false;requestAnimationFrame(fitCategoryPlaces);}
      if(awaitingDomestic)pendingDomesticFocus={placeId:target.placeId,itemId:target.id,index:target.locationIndex};
      if(favoritesOnly&&focusId==null)requestAnimationFrame(fitFavoritePlaces);
      if(searchOpen&&searchQuery)searchPlaces(searchQuery); else if(searchResults)showResults();
      if (targetProvider && liveMap&&!awaitingDomestic) {
        if (focused.length>1) liveMap.fitBounds(focused.filter(place=>window.PinmapMapProviders.placeProvider(place)===targetProvider).map(place=>[place.lat,place.lng]),{maxZoom:15,padding:[48,48]});
        expandPlace(target,exactPlace,!exactPlace,reopenPopup);
        if (exactPlace) {
          const marker=markerEntries.get(placeKey(target))?.marker.getElement();
          (marker||liveMap.getContainer()).focus({preventScroll:true});
        }
      }else if(target&&!awaitingDomestic&&!targetProvider)toast('국내 장소는 네이버에서 위치가 확인되면 지도에 표시해요.');
    }
    else {
      originalRender();
      if(!detailId&&page==='course')window.mountCourseMap?.();
      else if(page==='courses')window.mountCourseThumbnails?.();
    }
  };
  function drawLocation() {
    if(!liveMap)return;
    if(!userPosition)return;
    const demo=false;
    const point=userPosition;
    const heading=userHeading;
    const label=heading==null?'현재 위치, 방향 정보 없음':`현재 위치, 북쪽 기준 ${Math.round(heading)}도`;
    // Draw the position as a geographic vector point, never a viewport overlay.
    // The decorative heading/label is separate and cannot take focus or pan the map.
    if(locationMarker)locationMarker.setLatLng(point);
    else locationMarker=L.circleMarker(point,{radius:8,weight:3,color:'#ffffff',fillColor:'#2789ef',fillOpacity:1,interactive:false,className:'lm-current-position-dot'}).addTo(liveMap);
    const element=locationMarker.getElement();
    element?.setAttribute('role','img');element?.setAttribute('aria-label',label);
    const locationIcon=L.divIcon({className:'lm-location-marker',html:`<span class="lm-location-person${heading==null?' no-heading':''}" style="--heading:${heading??0}deg"><span class="lm-heading-cone" aria-hidden="true"></span>${demo?'<span class="lm-location-demo">예시 위치</span>':''}</span>`,iconSize:[92,92],iconAnchor:[46,46]});
    if(locationHeadingMarker)locationHeadingMarker.setLatLng(point).setIcon(locationIcon);
    else locationHeadingMarker=L.marker(point,{zIndexOffset:0,icon:locationIcon,interactive:false,keyboard:false,autoPanOnFocus:false}).addTo(liveMap);
    const decoration=locationHeadingMarker.getElement();
    if(decoration){decoration.style.pointerEvents='none';decoration.setAttribute('aria-hidden','true');}
    mapProviderController?.setLocation({point:[...point],heading,demo});
  }

  function updateHeading(event) {
    const angle=Number.isFinite(event.webkitCompassHeading)?event.webkitCompassHeading:event.absolute&&Number.isFinite(event.alpha)?(360-event.alpha)%360:null;
    if(angle==null||!liveMap)return;
    userHeading=(angle+360)%360;
    if(!userPosition)return;
    const person=locationHeadingMarker?.getElement()?.querySelector('.lm-location-person');
    person?.classList.remove('no-heading');person?.style.setProperty('--heading',userHeading+'deg');
    if(userPosition)locationMarker?.getElement()?.setAttribute('aria-label',`현재 위치, 북쪽 기준 ${Math.round(userHeading)}도`);
    mapProviderController?.setLocation({point:[...userPosition],heading:userHeading,demo:false});
  }
  function startOrientation() {
    if(orientationActive)return;
    window.addEventListener('deviceorientation',updateHeading);
    window.addEventListener('deviceorientationabsolute',updateHeading);
    orientationActive=true;
  }
  function stopLocation() {
    if(locationWatch!==null)navigator.geolocation?.clearWatch(locationWatch);
    locationWatch=null;locationBusy=false;followNextFix=false;userHeading=null;
    window.removeEventListener('deviceorientation',updateHeading);
    window.removeEventListener('deviceorientationabsolute',updateHeading);orientationActive=false;
  }
  function acceptMapPosition(position){
    const fix=locationTracker.accept(position);
    if(fix){
      userPosition=[fix.latitude,fix.longitude];
      window.dispatchEvent(new Event('pinmap:map-preview-location'));
    }
    return userPosition;
  }

  function previewView(){
    const details=mapLocationName&&settings.placeDetails?.[mapLocationName];
    const point=Number.isFinite(details?.lat)&&Number.isFinite(details?.lng)?[details.lat,details.lng]
      :mapLocationName&&resolvedMapAddress?.name===mapLocationName?resolvedMapAddress.point:null;
    if(point)return {point,zoom:defaultZoom,label:settings.placeLabels?.[mapLocationName]||mapLocationName,current:false};
    if(userPosition)return {point:userPosition,zoom:16,label:'현재 위치',current:true};
    return {point:defaultCenter,zoom:defaultZoom,label:'지도',current:false};
  }

  async function requestPreviewLocation(){
    if(userPosition||previewLocationPending||!navigator.geolocation||!navigator.permissions?.query)return;
    previewLocationPending=true;
    try{
      const permission=await navigator.permissions.query({name:'geolocation'});
      if(permission.state!=='granted')return;
      const position=await new Promise((resolve,reject)=>
        navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:true,maximumAge:30000,timeout:8000}));
      acceptMapPosition(position);
    }catch{ /* The map tab handles permission prompts and location errors. */ }
    finally{previewLocationPending=false;}
  }

  window.PinmapMapPreview={
    view:previewView,
    places:savedPlaces,
    locate:requestPreviewLocation,
    open(){
      const view=previewView();
      center=[...view.point];zoom=view.zoom;manualMapView=false;
      go('map');
    }
  };
  function locate({recenter=true,automatic=false}={}) {
    if(!liveMap)return;
    if(recenter)followNextFix=true;
    const request=window.DeviceOrientationEvent?.requestPermission;
    if(!automatic&&typeof request==='function'){
      try{Promise.resolve(request.call(window.DeviceOrientationEvent,true)).then(result=>{if(result==='granted'){orientationGranted=true;if(page==='map'&&liveMap)startOrientation();}}).catch(()=>{});}catch{}
    }else if(typeof request!=='function'||orientationGranted)startOrientation();
    if(userPosition){if(recenter)liveMap.setView(userPosition,16);followNextFix=false;drawLocation();}
    if(locationWatch!==null||locationBusy)return;
    if(!navigator.geolocation){if(window.pmNotice)window.pmNotice({title:'현재 위치를 확인할 수 없어요.',desc:'이 기기에서는 위치를 쓸 수 없어요.<br>자주 가는 위치를 직접 설정하면 주변 저장 장소를 찾아드려요.',okLabel:'위치 직접 설정',onOk:()=>go('myaddresses')});else toast('이 기기에서는 현재 위치를 확인할 수 없어요.');return;}
    locationBusy=true;
    const activeMap=liveMap;
    locationWatch=navigator.geolocation.watchPosition(position=>{
      if(liveMap!==activeMap||page!=='map')return;
      locationBusy=false;
      if(!acceptMapPosition(position))return;
      // A GPS travel heading is not the direction the person is facing.
      if(followNextFix&&!mapLocationName){liveMap.setView(userPosition,16);followNextFix=false;}
      drawLocation();
    },error=>{if(liveMap!==activeMap||page!=='map')return;locationBusy=false;if(locationWatch!==null)navigator.geolocation.clearWatch(locationWatch);locationWatch=null;if(error.code===1&&typeof window.locationPermissionPop==='function')window.locationPermissionPop();else toast(error.code===1?'현재 위치를 보려면 브라우저에서\n위치 접근을 허용해 주세요.':'현재 위치를 확인하지 못했어요. 현위치 버튼으로 다시 시도해 주세요.');},{enableHighAccuracy:true,maximumAge:30000,timeout:12000});
  }
  function showResults() {
    const panel=$('#lm-search-results'); if(!panel) return;
    if(!searchResults) { panel.hidden=true; return; }
    const list=searchResultPlaces(); panel.hidden=false;
    panel.innerHTML=`<div class="lm-results-head"><b>저장한 장소, ${list.length}곳</b></div><small class="lm-result-credit">현재 지도 중심에서 가까운 순서</small>`+
      (list.length ? list.map((x,i) => `<button class="lm-result-row" data-result="${i}"><img src="${safe(x.image)}" alt=""><span><b>${safe(x.title)}</b><small>${safe(x.address)}</small></span>${icon('arrow')}</button>`).join('') : '<p>일치하는 저장 장소가 없어요. 다른 이름이나 주소로 검색해 보세요.</p>');
  }
  function searchPlaces(raw,remember=false) {
    if(!liveMap||page!=='map')return;
    pendingCategoryFit=false;categoryOverview=false;updateWorldFloor();
    const q=String(raw||'').trim();
    searchQuery=q;
    if(!q){searchResults=null;markers();showResults();refreshRecentSearches();return;}
    if(remember)rememberSearch(q);
    const point=liveMap.getCenter();
    searchResults=PinmapContentSearch.nearbyPlaces(
      PinmapContentSearch.findPlaces(savedPlaces(),q),[point.lat,point.lng]);
    selectCategory('all');
    markers();showResults();refreshRecentSearches();
  }
  document.addEventListener('click',event => {
    const card=event.target.closest('.lm-carousel-card');
    if(card&&!event.target.closest('button')){if(card.closest('.just-dragged'))return;const place=markerEntries.get(card.dataset.placeKey)?.place;if(place)expandPlace(place,true,true,true);return;}
    const result=event.target.closest('[data-result]');
    if(result){const found=searchResultPlaces()[Number(result.dataset.result)];if(found){
      if(!placeOnRegion(found)){liveMap.setView([found.lat,found.lng],Math.max(15,liveMap.getZoom()));markers();}
      expandPlace(found,true,true,true);
    }return;}
    const cat=event.target.closest('[data-lm-cat]');
    if(cat){const requested=mapProviderController?.requested;categoryProvider=['naver','google'].includes(requested)?requested:visibleProvider();mapProviderController?.retainCurrentProvider?.(categoryProvider);selectCategory(cat.dataset.lmCat);categoryOverview=true;pendingCategoryFit=!window.PinmapAccountLoaded;markers();showResults();requestAnimationFrame(fitCategoryPlaces);return;}
    const button=event.target.closest('[data-lm]'); if(!button)return;
    switch(button.dataset.lm){
      case 'show-places':switchPanelTab('places');break;
      case 'show-courses':switchPanelTab('courses');break;
      case 'map-provider':{
        categoryProvider='';waitingCategoryProvider=false;
        pendingCategoryFit=false;categoryOverview=false;updateWorldFloor();
        const provider=button.dataset.provider;
        if(provider==='google'&&mapRegion()==='naver')lastDomesticView={center:[liveMap.getCenter().lat,liveMap.getCenter().lng],zoom:liveMap.getZoom()};
        pendingProviderView=provider;
        const result=mapProviderController?.setPreferredProvider(button.dataset.provider);
        if(result?.error){pendingProviderView='';toast(result.error);}
        else {
          manualMapView=true;
          followNextFix=false;
          const target=provider==='google'?worldView:lastDomesticView;
          center=[...target.center];zoom=target.zoom;
        }
        break;
      }
      case 'open-course':selectedCourseId=button.dataset.courseId;window.PinmapCourses?.open?.(selectedCourseId);break;
      case 'favorite-filter':{
        pendingCategoryFit=false;categoryOverview=false;updateWorldFloor();
        favoritesOnly=!favoritesOnly;
        button.classList.toggle('is-active',favoritesOnly);
        button.setAttribute('aria-pressed',String(favoritesOnly));
        playHeartMotion(button,favoritesOnly);
        if(favoritesOnly){
          selectCategory('all');
          searchResults=null;searchQuery='';searchOpen=false;
          const input=$('#lm-search input');if(input){input.value='';input.blur();}
          $('#app .live-map')?.classList.remove('is-searching');
          $('#lm-search .lm-drawn-clear')?.setAttribute('hidden','');
          showResults();refreshRecentSearches();
        }
        markers();
        if(sheetHeight===null)setSheetStage(sheetStage);else setSheetHeight(sheetHeight);
        if(favoritesOnly)requestAnimationFrame(fitFavoritePlaces);
        break;
      }
      case 'clear-search':{const input=$('#lm-search input');input.value='';button.hidden=true;searchPlaces('');input.focus();break;}
      case 'open-list':if(Date.now()<suppressSheetClickUntil)break;setList(!listOpen);break;
      case 'close-list':if(Date.now()<suppressSheetClickUntil)break;setList(false);break;
      case 'pin-cancel':setPinning(false);break;
      case 'pin-confirm':dropPin();break;
      case 'locate':categoryProvider='';waitingCategoryProvider=false;mapProviderController?.releaseRetainedProvider?.();manualMapView=false;mapLocationName=null;locate();break;
      case 'toggle-search':{
        searchOpen=!searchOpen;
        const row=$('#app .lm-search-row'),input=$('#lm-search input');
        row.classList.toggle('is-open',searchOpen);
        row.setAttribute('aria-hidden',String(!searchOpen));
        row.inert=!searchOpen;
        const toggle=$('#app .lm-header-search');
        toggle.setAttribute('aria-expanded',String(searchOpen));
        toggle.setAttribute('aria-label',searchOpen?'검색창 닫기':'지도에서 장소 검색');
        input.tabIndex=searchOpen?0:-1;
        if(searchOpen){if(listOpen)setList(false,false);requestAnimationFrame(()=>input.focus());if(searchQuery)searchPlaces(searchQuery);}
        else {input.blur();searchQuery='';searchResults=null;$('#lm-search-results').hidden=true;input.value='';markers();toggle.focus();}
        refreshRecentSearches();
        break;
      }
      case 'toggle-favorite':{
        const place=markerEntries.get(button.dataset.placeKey)?.place;
        const item=place?.saved&&PinmapPlaces.all(items).find(x=>x.id===place.placeId);
        if(!item)break;
        const favorite=PinmapFavorites.toggle(item);if(favorite===null)break;
        place.favorite=favorite;
        searchResults?.forEach(result=>{if(result.placeId===item.id)result.favorite=favorite;});
        for(const entry of markerEntries.values())if(entry.place?.placeId===item.id)entry.place.favorite=favorite;
        document.querySelectorAll('.lm-carousel-heart').forEach(node=>{if(node.dataset.placeKey!==item.id)return;node.classList.toggle('is-active',favorite);node.setAttribute('aria-pressed',String(favorite));if(node.classList.contains('lm-heart-motion'))playHeartMotion(node,favorite);});
        if(favoritesOnly){markers();if(visiblePlaces().length)requestAnimationFrame(fitFavoritePlaces);}
        toast(favorite?'장소를 즐겨찾기에 추가했어요.':'장소 즐겨찾기를 취소했어요.');
        break;
      }
      case 'select-place':{const place=markerEntries.get(button.dataset.placeKey)?.place||visiblePlaces().find(item=>placeKey(item)===button.dataset.placeKey);if(place){addLoadedMarker(place);syncMarkerVisibility();expandPlace(place,true,true,true);}break;}
      case 'focus-address':{if(button.closest('.just-dragged'))break;const place=markerEntries.get(button.dataset.placeKey)?.place||visiblePlaces().find(item=>placeKey(item)===button.dataset.placeKey);if(place){addLoadedMarker(place);syncMarkerVisibility();expandPlace(place,true,false,true);}break;}
      case 'close-place':clearSelection();syncMarkerVisibility();refreshSheetPlaces();break;
      case 'open-place':{if(button.closest('.just-dragged'))break;const place=markerEntries.get(button.dataset.placeKey)?.place;if(!place)break;window.pmDetailPlace={id:place.id,index:place.locationIndex};openDetail(place.id,button);break;}
      case 'external-map':{
        const place=markerEntries.get(button.dataset.placeKey)?.place;
        const url=externalPlaceMapUrl(place);
        if(url)window.open(url,'_blank','noopener,noreferrer');
        else toast('지도를 연결한 뒤 다시 눌러 주세요.');
        break;
      }
    }
  });
  document.addEventListener('error',event=>{if(event.target.matches?.('.lm-badge-image img'))event.target.hidden=true;},true);
  document.addEventListener('keydown',event=>{if(page==='map'&&event.key===' '&&event.target.closest('.lm-photo-marker')){event.preventDefault();event.target.closest('.lm-photo-marker').click();}});
  document.addEventListener('focusin',event=>{if(!event.target.matches('#lm-search input'))return;searchOpen=true;$('#app .live-map')?.classList.add('is-searching');refreshRecentSearches();});
  document.addEventListener('focusout',event=>{if(!event.target.matches('#lm-search input'))return;setTimeout(()=>{if(document.activeElement?.closest?.('.lm-header'))return;searchOpen=false;$('#app .live-map')?.classList.remove('is-searching');refreshRecentSearches();},150);});
  document.addEventListener('input',event=>{if(event.target.matches('#lm-search input')){const clear=event.target.form?.querySelector('.lm-drawn-clear');if(clear)clear.hidden=!event.target.value;searchPlaces(event.target.value);}});
  document.addEventListener('compositionend',event=>{if(event.target.matches('#lm-search input'))searchPlaces(event.target.value);});
  document.addEventListener('submit',event => {
    if(event.target.id!=='lm-search')return;
    event.preventDefault();
    const q=new FormData(event.target).get('q').trim();
    // Results already update while typing; Enter dismisses the keyboard and records the query.
    event.target.querySelector('input')?.blur();
    searchPlaces(q,true);
  });
  window.addEventListener('pinmap:place-changed',async event=>{
    if(page!=='map'||!liveMap||(PM_ENV.development&&!PM_ENV.requiresAuth))return;
    const name=event.detail?.name;
    if(!name)return;
    mapLocationName=name;
    const label=$('#app .lm-location-title span');if(label)label.textContent=settings.placeLabels?.[name]||name;
    placeController?.abort();
    const current=placeController=new AbortController();
    try{
      const known={성수동:[37.5445,127.043],청파동:[37.5484522,126.9672724]};
      const details=settings.placeDetails?.[name];
      let point=Number.isFinite(details?.lat)&&Number.isFinite(details?.lng) ? [details.lat,details.lng] : ((!details?.address||details.address===dongOf(name).full)&&Object.hasOwn(known,name) ? known[name] : null);
      if(!point){
        const url='https://photon.komoot.io/api/?q='+encodeURIComponent(details?.address || name)+'&lat=37.55&lon=126.98&limit=10';
        const response=await fetch(url,{signal:current.signal});
        if(!response.ok)throw new Error('location lookup failed');
        const features=(await response.json()).features||[];
        const match=details?.address ? features[0] : features.find(f=>f.properties?.name===name)||features.find(f=>f.properties?.name?.startsWith(name.replace(/동$/,'')));
        if(match){const [lng,lat]=match.geometry.coordinates;if(Number.isFinite(lat)&&Number.isFinite(lng)&&lat>33&&lat<39&&lng>124&&lng<132)point=[lat,lng];}
      }
      if(current!==placeController||!liveMap||page!=='map')return;
      if(point){
        resolvedMapAddress={name,point};
        center=point;zoom=defaultZoom;liveMap.setView(point,zoom);
        window.dispatchEvent(new Event('pinmap:map-preview-location'));
      }
      else toast(`'${name}' 지도 위치를 찾지 못했어요.`);
    }catch(error){if(error.name!=='AbortError'&&current===placeController)toast('선택한 위치로 지도를 이동하지 못했어요.');}
  });
  // Address settings page shares the existing map selection and location behavior.
  function chooseAddressOnMap(name){
    if(name!==null&&!myPlaces().includes(name))return false;
    mapLocationName=name;settings.selectedPlace=name;afterChange();searchOpen=false;
    go('map');
    if(name)window.dispatchEvent(new CustomEvent('pinmap:place-changed',{detail:{name}}));
    else locate();
    requestAnimationFrame(()=>$('#app .lm-location-title')?.focus());
    return true;
  }
  window.PinmapLocation={
    selected:()=>mapLocationName,
    restore:name=>{mapLocationName=myPlaces().includes(name)?name:null;},
    choose:chooseAddressOnMap,
    clear:name=>{if(mapLocationName===name)mapLocationName=null;}
  };
  render();
})();
