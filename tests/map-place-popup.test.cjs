const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('map-live.js', 'utf8');
const providerWindow={};
vm.runInNewContext(fs.readFileSync('map-providers.js','utf8'),{window:providerWindow});
const popupCode = source.match(/  const externalMapProvider=place=>[\s\S]*?\n  function markerIcon\(/)?.[0].replace(/\n  function markerIcon\($/, '');
assert(popupCode, 'place popup functions exist');

test('opening a place card leaves the bottom sheet height alone', () => {
  const popup = { hidden: true, style: {} };
  let sheetStage='half';
  let stageChanges=0;
  const context = vm.createContext({
    $: () => popup,
    icon: name => `<svg data-icon="${name}"></svg>`,
    safe: value => String(value || '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;'),
    localPhoto: () => 'img/fallback.jpg',
    favoritesOnly: false,
    categoryMarkerDisc: () => '<span class="lm-drawn-marker-disc"></span>',
    placeKey: place => place.placeId,
    mapProviderController: {current:'google'},window:providerWindow,
    get sheetStage(){return sheetStage;},
    set sheetStage(value){sheetStage=value;},
    setSheetStage(value){stageChanges++;sheetStage=value;}
  });
  vm.runInContext(`${popupCode}\nthis.openPlacePopup=openPlacePopup`, context);
  context.openPlacePopup({ placeId: 'place-1', title: '신성다방', category: '카페', savedLabel: '저장한 장소', address: '서울 성동구', image: 'img/cafe.jpg', lat: 37.54, lng: 127.04 });

  assert.equal(popup.hidden, false);
  assert.equal(sheetStage,'half','the current sheet height stays unchanged');
  assert.equal(stageChanges,0,'opening the popup does not resize the sheet');
  assert.equal(popup.style.top, undefined, 'opening a place never writes a marker-dependent position');
  assert.match(popup.innerHTML, /img\/cafe\.jpg/);
  assert.match(popup.innerHTML, /신성다방/);
  assert.match(popup.innerHTML, /서울 성동구/);
  assert.match(popup.innerHTML, /data-lm="open-place" data-place-key="place-1"/);
  assert.match(popup.innerHTML, /data-lm="external-map" data-place-key="place-1">네이버지도 바로가기/,'a Korean place uses Naver even on a Google map');
  assert.doesNotMatch(popup.innerHTML, /lm-place-popup-tail/);
  assert.doesNotMatch(popup.innerHTML, /lm-popup-fixed-marker/,'the map marker remains the only badge');
  context.openPlacePopup({ placeId: 'place-2', title: '다른 장소', lat: 36, lng: 128 });
  assert.equal(popup.style.top, undefined, 'switching places never changes the position');
  assert.equal(sheetStage,'half','switching places keeps the sheet height');
  sheetStage='full';
  context.openPlacePopup({ placeId: 'place-3', title: '세 번째 장소', lat: 35, lng: 129 });
  assert.equal(sheetStage,'full','an expanded sheet also keeps its height');
  assert.equal(stageChanges,0);
  const css=fs.readFileSync('design-alignment.css','utf8');
  assert.doesNotMatch(css,/\.lm-drawn-map:has\(\.lm-place-popup:not\(\[hidden\]\)\)[^{]*\{[^}]*--lm-drawn-sheet-height/);
  assert.doesNotMatch(css,/\.lm-drawn-map:has\(\.lm-place-popup:not\(\[hidden\]\)\)[^{]*\.lm-sheet[^{}]*\{[^}]*--lm-sheet-height/);
  assert.match(css,/\.lm-place-popup\{[^}]*left:50%;top:168px!important/);
  assert.doesNotMatch(css,/\.lm-place-popup\{[^}]*filter:/,'a parent filter changes the glass backdrop composition');
  assert.match(css,/\.lm-place-popup::before\{[^}]*background:color-mix\([^}]*clip-path:var\(--lm-popup-glass-path/);
  assert.match(css,/\.lm-place-popup-card\{[^}]*background:transparent;box-shadow:none/);
});

test('the popup follows the selected map badge without moving or duplicating it', () => {
  const code=source.match(/  function positionPlacePopup\(\) \{[\s\S]*?\n  \}/)?.[0];
  assert(code,'popup position follows the marker');
  let top=420;
  const disc={getBoundingClientRect:()=>({left:29,width:34,top,bottom:top+34})};
  const marker={querySelector:()=>disc};
  const card={offsetWidth:350,offsetHeight:178};
  const styles={setProperty(name,value){this[name]=value;}};
  const popup={hidden:false,querySelector:()=>card,style:styles,dataset:{}};
  const context=vm.createContext({liveMap:{getContainer:()=>({getBoundingClientRect:()=>({left:0,top:0,width:402})})},expandedKey:'place-1',markerEntries:new Map([['place-1',{marker:{getElement:()=>marker}}]]),$:()=>popup,setPopupGlassPath:(popup,path)=>popup.style.setProperty('--lm-popup-glass-path',path),placePopupGlassPath:(width,height,x,side)=>`${side}:${x}`});
  vm.runInContext(`${code}\nthis.positionPlacePopup=positionPlacePopup`,context);
  context.positionPlacePopup();
  assert.equal(styles.left,'183px');
  assert.equal(styles.top,'218px');
  assert.equal(popup.dataset.tailSide,'bottom');
  assert.equal(styles['--lm-popup-glass-path'],'bottom:38');
  top=200;context.positionPlacePopup();
  assert.equal(styles.top,'258px');
  assert.equal(popup.dataset.tailSide,'top','a high badge gets a card below it');
  assert.match(source,/marker\.on\('click',\(\)=>expandPlace\(entry\.place,false,true,true\)\)/);
  const css=fs.readFileSync('design-alignment.css','utf8');
  assert.doesNotMatch(css,/\.lm-drawn-marker\.is-selected \.lm-drawn-marker-disc\{transform:/);
  assert.doesNotMatch(css,/\.lm-drawn-map:has\(\.lm-place-popup:not\(\[hidden\]\)\) \.leaflet-marker-icon\.lm-drawn-marker\.is-selected\{visibility:hidden/);
});

test('an open place popup lets the sheet keep any dragged height', () => {
  const bindCode=source.match(/  function bindSheetHandle\(sheet\) \{[\s\S]*?\n  \}\n  const favoriteButton/)?.[0].replace(/\n  const favoriteButton$/, '');
  const stageCode=source.match(/  function setSheetStage\(stage\) \{[\s\S]*?\n  \}\n  function setSheetHeight\(height\) \{[\s\S]*?\n  \}/)?.[0];
  assert(bindCode&&stageCode, 'sheet drag and height controls exist');
  const handlers={};
  const handle={addEventListener(name,callback){handlers[name]=callback;},setPointerCapture(){},setAttribute(name,value){this[name]=value;}};
  const mapStyle={setProperty(name,value){this[name]=value;}};
  const classes=new Set(['is-half']);
  const sheet={querySelector:()=>handle,getBoundingClientRect:()=>({height:383}),parentElement:{clientHeight:874},style:{setProperty(name,value){this[name]=value;},removeProperty(name){delete this[name];}},classList:{add:name=>classes.add(name),remove:(...names)=>names.forEach(name=>classes.delete(name))},closest:()=>({style:mapStyle})};
  const context=vm.createContext({$:()=>sheet,sheetDrag:null,suppressSheetClickUntil:0,expandedKey:'place-1',sheetStage:'half',sheetHeight:null,Date,closePopupWhenSheetRaised(){}});
  vm.runInContext(`${stageCode}\n${bindCode}\nthis.bindSheetHandle=bindSheetHandle;this.setSheetHeight=setSheetHeight`,context);
  context.bindSheetHandle(sheet);
  handlers.pointerdown({pointerId:1,pointerType:'touch',clientY:400});
  handlers.pointermove({pointerId:1,clientY:500,preventDefault(){}});
  assert.equal(sheet.style['--lm-sheet-height'],'283px');
  handlers.pointerup({pointerId:1,clientY:550});
  assert.equal(sheet.style['--lm-sheet-height'],'233px','releasing the drag retains its exact height');
  assert.equal(context.sheetHeight,233);
  assert.equal(context.expandedKey,'place-1','dragging the sheet preserves the selected popup');
  context.setSheetHeight(context.sheetHeight);
  assert.equal(sheet.style['--lm-sheet-height'],'233px','a sheet redraw restores the chosen height');
  context.suppressSheetClickUntil=0;
  handlers.click();
  assert.equal(context.sheetStage,'full','the handle can still jump to the next stage');
  handlers.keydown({key:'ArrowDown',preventDefault(){}});
  assert.equal(context.sheetStage,'half','keyboard users can still lower the sheet');
  const css=fs.readFileSync('design-alignment.css','utf8');
  assert.match(css,/\.lm-selected-host\{[^}]*z-index:680/);
  assert.match(css,/\.lm-place-popup\{[^}]*z-index:590/,'the popup stays below the map controls and sheet');
});

test('raising the sheet to the middle closes the place card with its exit motion',()=>{
  const code=source.match(/  function closePopupWhenSheetRaised\(previousHeight,nextHeight\) \{[\s\S]*?\n  \}/)?.[0];
  assert(code);
  const sheet={parentElement:{clientHeight:874}},popup={hidden:false};
  const calls=[];
  const context=vm.createContext({
    $:selector=>selector==='#lm-place-popup'?popup:sheet,
    expandedKey:'place-1',pendingPopupKey:null,
    clearSelection(...args){calls.push(['close',...args]);this.expandedKey=null;popup.hidden=true;},
    syncMarkerVisibility(){calls.push(['markers']);},refreshSheetPlaces(){calls.push(['list']);}
  });
  vm.runInContext(`${code}\nthis.closePopupWhenSheetRaised=closePopupWhenSheetRaised`,context);
  context.closePopupWhenSheetRaised(162,300);
  assert.equal(calls.length,0,'a low sheet does not dismiss the card');
  context.closePopupWhenSheetRaised(300,383);
  assert.equal(JSON.stringify(calls),JSON.stringify([['close',true,true],['markers'],['list']]));
  context.closePopupWhenSheetRaised(383,500);
  assert.equal(calls.length,3,'the close motion starts only once');
  assert.match(source,/setSheetHeight\(sheetDrag\.height\+delta\);\s*closePopupWhenSheetRaised\(sheetDrag\.height,sheetHeight\)/);
  assert.match(source,/setSheetStage\(next\);\s*closePopupWhenSheetRaised\(previousHeight/);
});

test('opening a place raises a low sheet once and never locks it', () => {
  const code=source.match(/  function raiseSheetForPlacePopup\(\) \{[\s\S]*?\n  \}/)?.[0];
  assert(code);
  let height=162;
  const stages=[];
  const sheet={parentElement:{clientHeight:874},getBoundingClientRect:()=>({height})};
  const context=vm.createContext({$:()=>sheet,setSheetStage(stage){stages.push(stage);height=383;}});
  vm.runInContext(`${code}\nthis.raiseSheetForPlacePopup=raiseSheetForPlacePopup`,context);
  context.raiseSheetForPlacePopup();
  assert.deepEqual(stages,['half']);
  height=260;
  context.raiseSheetForPlacePopup();
  assert.deepEqual(stages,['half','half'],'a new activation raises a previously lowered sheet');
  height=500;
  context.raiseSheetForPlacePopup();
  assert.equal(stages.length,2,'an already raised sheet keeps its height');
  assert.match(source,/if\(showPopup\)raiseSheetForPlacePopup\(\);/);
});

test('every selected map badge reaches one focus point before its card opens', () => {
  const code=source.match(/  function expandPlace\(place,moveMap=true,scrollCard=true,showPopup=false\) \{[\s\S]*?\n  \}/)?.[0];
  assert(code);
  const places=[{placeId:'a',lat:37.5,lng:127.0},{placeId:'b',lat:37.6,lng:127.1}];
  const centers=[];
  let moved,opened=[];
  const popup={hidden:false,classList:{remove(){}}};
  const context=vm.createContext({
    expandedKey:null,pendingDomesticFocus:null,placeKey:place=>place.placeId,markerEntries:new Map(places.map(place=>[place.placeId,{place,marker:{}}])),
    placeOnRegion:()=>true,
    mapProviderController:{current:'google',selectPlace(){}},document:{querySelectorAll:()=>[]},window:{PinmapFx:{landCard(){}}},
    $:()=>popup,clearSelection(){},syncMarkerVisibility(){},updateMarker(){},refreshSheetPlaces(){},raiseSheetForPlacePopup(){},
    openPlacePopup(place){opened.push(place.placeId);popup.hidden=false;},
    liveMap:{getZoom:()=>15,getSize:()=>({x:402,y:874}),latLngToContainerPoint:()=>({x:40,y:80}),
      project:()=>({add:([dx,dy])=>({dx,dy})}),unproject:point=>point,
      once(type,callback){assert.equal(type,'moveend');moved=callback;},
      setView(center){centers.push(center);}}
  });
  vm.runInContext(`${code}\nthis.expandPlace=expandPlace`,context);
  for(const place of places){
    context.expandPlace(place,false,false,true);
    assert.equal(popup.hidden,true,'the card waits until the marker reaches focus');
    assert.equal(opened.length,centers.length-1);
    moved();
    assert.equal(opened.at(-1),place.placeId);
  }
  assert.deepEqual(centers.map(center=>center.dy),[47,47],'both markers target the same y=390 anchor');
  assert.deepEqual(centers.map(center=>center.dx),[0,0],'both markers target the horizontal center');
});

test('the glass card and tail share one rounded silhouette', () => {
  const context=vm.createContext({Math});
  vm.runInContext(`${popupCode}\nthis.placePopupGlassPath=placePopupGlassPath`,context);
  const shape=context.placePopupGlassPath(350,180);
  assert.match(shape,/M 22 0 H 328 Q 350 0 350 22/);
  assert.match(shape,/H 191 C 183 180 181 198 175 198 C 169 198 167 180 159 180/);
  assert.match(shape,/H 22 Q 0 180 0 158 V 22 Q 0 0 22 0 Z/);
});

function gestureHarness(){
  const classes=new Set(['is-open']);
  const anchorClasses=new Set(['is-selected']);
  const classList=set=>({add:name=>set.add(name),remove:(...names)=>names.forEach(name=>set.delete(name)),contains:name=>set.has(name)});
  const anchor={classList:classList(anchorClasses)};
  const popup={hidden:false,inert:false,classList:classList(classes),replaceChildren(){this.cleared=true;}};
  const handlers={};
  let finish,delay,selected='place-1',syncs=0;
  const context=vm.createContext({
    liveMap:{on(type,callback){handlers[type]=callback;}},
    $:selector=>selector==='#lm-place-popup'?popup:{classList:classList(new Set())},
    markerEntries:new Map([['place-1',{marker:{getElement:()=>anchor}}]]),
    get expandedKey(){return selected;},set expandedKey(value){selected=value;},
    popupDismissTimer:null,dismissingAnchor:null,popupGlassObserver:null,selectionZoomPending:false,
    window:{matchMedia:()=>({matches:false})},document:{querySelectorAll:()=>[]},
    updateMarker(){},syncMarkerVisibility(){syncs++;},refreshSheetPlaces(){syncs++;},
    mapProviderController:{selectPlace(){}},
    setTimeout(callback,ms){finish=callback;delay=ms;return 1;},clearTimeout(){}
  });
  const clearCode=source.match(/  function clearSelection\(resetProvider=true,animatePopup=false\) \{[\s\S]*?\n  \}/)?.[0];
  const gestureCode=source.match(/    const dismissPopupOnMapGesture=\(\)=>\{[\s\S]*?    liveMap\.on\('zoomend',\(\)=>\{selectionZoomPending=false;\}\);/)?.[0];
  assert(clearCode&&gestureCode);
  vm.runInContext(`${clearCode}\n${gestureCode}`,context);
  return {context,handlers,popup,classes,anchorClasses,get finish(){return finish;},get delay(){return delay;},get selected(){return selected;},get syncs(){return syncs;}};
}

test('dragging the map fades the popup while the geographic badge stays put', () => {
  const state=gestureHarness();
  state.handlers.dragstart();
  const {popup,classes,anchorClasses}=state;
  assert.equal(state.selected,null);
  assert.equal(popup.hidden,false,'the popup stays mounted during its exit motion');
  assert.equal(popup.inert,true);
  assert.equal(classes.has('is-closing'),true);
  assert.equal(anchorClasses.has('is-dismissing-anchor'),false);
  assert.equal(state.delay,150);
  assert.equal(state.syncs,2);
  state.finish();
  assert.equal(popup.hidden,true);
  assert.equal(popup.cleared,true);
  assert.equal(anchorClasses.has('is-dismissing-anchor'),false);
  assert.equal(classes.has('is-closing'),false);
});

test('user zoom closes the popup while an automatic place-selection zoom leaves it open', () => {
  const state=gestureHarness();
  state.context.selectionZoomPending=true;
  state.handlers.zoomstart();
  assert.equal(state.selected,'place-1','place selection zoom keeps the popup open');
  assert.equal(state.popup.hidden,false);
  state.handlers.zoomend();
  assert.equal(state.context.selectionZoomPending,false);
  state.handlers.zoomstart();
  const {popup,classes,anchorClasses}=state;
  assert.equal(state.selected,null);
  assert.equal(popup.hidden,false,'zoom uses the existing exit motion');
  assert.equal(popup.inert,true);
  assert.equal(classes.has('is-closing'),true);
  assert.equal(anchorClasses.has('is-dismissing-anchor'),false);
  assert.equal(state.delay,150);
  assert.equal(state.syncs,2);
  state.finish();
  assert.equal(popup.hidden,true);
  assert.equal(anchorClasses.has('is-dismissing-anchor'),false);
});

test('selecting a place marks only its automatic zoom for popup preservation',()=>{
  const place={placeId:'place-1',title:'신성다방',lat:37.54,lng:127.04};
  let mapZoom=13,flagAtSetView;
  const popup={hidden:true,getBoundingClientRect:()=>({bottom:320})};
  const context=vm.createContext({
    expandedKey:'place-1',pendingDomesticFocus:null,selectionZoomPending:false,placeKey:item=>item.placeId,
    placeOnRegion:()=>true,
    markerEntries:new Map([['place-1',{place,marker:{}}]]),
    mapProviderController:{current:'google',selectPlace(){}},
    document:{querySelectorAll:()=>[]},window:{},
    $:selector=>selector==='#lm-place-popup'?popup:
      selector==='#app .lm-header'?{offsetHeight:132}:
      selector==='#lm-selected-place .lm-sheet'?{offsetHeight:383}:
      selector==='#app .lm-drawn-actions'?{getBoundingClientRect:()=>({top:490})}:null,
    raiseSheetForPlacePopup(){},refreshSheetPlaces(){},openPlacePopup(){popup.hidden=false;},
    liveMap:{getZoom:()=>mapZoom,getSize:()=>({x:402,y:874}),
      getContainer:()=>({getBoundingClientRect:()=>({top:0})}),
      project:()=>({add:()=>({})}),unproject:()=>[0,0],
      setView(){flagAtSetView=context.selectionZoomPending;}}
  });
  const expandCode=source.match(/  function expandPlace\(place,moveMap=true,scrollCard=true,showPopup=false\) \{[\s\S]*?\n  \}/)?.[0];
  assert(expandCode);
  vm.runInContext(`${expandCode}\nexpandPlace(${JSON.stringify(place)},true,false,true)`,context);
  assert.equal(popup.hidden,false);
  assert.equal(flagAtSetView,true,'the selection zoom is marked before setView fires');
  mapZoom=15;context.selectionZoomPending=false;
  vm.runInContext(`expandPlace(${JSON.stringify(place)},true,false,true)`,context);
  assert.equal(flagAtSetView,false,'a map pan at the same zoom does not suppress a later user zoom');
});

test('place information and action attributes are escaped before entering the card', () => {
  const context = vm.createContext({
    icon: () => '',
    safe: value => String(value || '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;'),
    localPhoto: () => 'img/fallback.jpg',
    favoritesOnly: false,
    categoryMarkerDisc: () => '<span class="lm-drawn-marker-disc"></span>',
    placeKey: place => place.placeId,
    mapProviderController: {current:'google'},window:providerWindow
  });
  vm.runInContext(`${popupCode}\nthis.placePopupContent=placePopupContent`, context);
  const html = context.placePopupContent({ placeId: 'a" onclick="alert(1)', title: '<script>', image: '', lat: 0, lng: 0 });
  assert.doesNotMatch(html, /<script>|data-place-key="a" onclick=/);
  assert.match(html, /&lt;script>/);
  assert.match(html, /img\/fallback\.jpg/);
  assert.match(html, /구글지도 바로가기/);
});

test('external map shortcut uses Naver for Korean places and Google for overseas places', () => {
  const context=vm.createContext({window:providerWindow});
  vm.runInContext(`${popupCode}\nthis.externalPlaceMapUrl=externalPlaceMapUrl`,context);
  const place={title:'우사나 사우나 하우스',address:'서울특별시 마포구 동교로12안길',lat:37.550566,lng:126.923418};
  const naver=new URL(context.externalPlaceMapUrl(place));
  const google=new URL(context.externalPlaceMapUrl({title:'Mid Levels Cafe',countryCode:'HK',lat:22.28,lng:114.15}));
  assert.equal(naver.origin,'https://map.naver.com');
  assert.equal(decodeURIComponent(naver.pathname),'/p/search/우사나 사우나 하우스');
  assert.equal(new URL(context.externalPlaceMapUrl({...place,coordinateSource:'google_places'})).origin,'https://map.naver.com','a domestic Google Places location still searches Naver');
  assert.equal(google.origin,'https://www.google.com');
  assert.equal(google.pathname,'/maps/search/');
  assert.equal(google.searchParams.get('api'),'1');
  assert.equal(google.searchParams.get('query'),'Mid Levels Cafe');
  assert.equal(context.externalPlaceMapUrl({title:'',address:'서울',lat:37.55,lng:126.92}),'');
});

test('clicking a map badge opens the place popup', () => {
  const place = { placeId: 'place-1', lat: 37.54, lng: 127.04, title: '신성다방' };
  let click;
  let selected;
  const context = vm.createContext({
    liveMap: {}, markerEntries: new Map(), pinLayer: { clearLayers() {} }, clusterMarkers: [],
    L: { marker() { return { on(type, callback) { if (type === 'click') click = callback; } }; } },
    visiblePlaces: () => [place], clearSelection() {}, syncProviderPlaces() {},
    markerIcon() { return {}; }, placeKey: value => value.placeId,
    syncMarkerVisibility() {}, refreshSheetPlaces() {}, status() {}, searchResults: null,
    expandPlace(...args) { selected = args; }
  });
  const markerCode = source.match(/  function addLoadedMarker\(place\)\{[\s\S]*?\n  function syncPartialPlaces\(\)/)?.[0].replace(/\n  function syncPartialPlaces\(\)$/,'');
  const markersCode = source.match(/  function markers\(\) \{[\s\S]*?\n  \}/)?.[0];
  assert(markerCode&&markersCode);
  vm.runInContext(`${markerCode}\n${markersCode}\nmarkers()`, context);
  assert.equal(typeof click, 'function');
  click();
  assert.equal(selected[0], place);
  assert.deepEqual(selected.slice(1), [false, true, true]);
});

test('clicking a nearby place row opens the same badge popup', () => {
  const place = { placeId: 'place-1', title: '레몬사우나' };
  let click;
  let selected;
  const clickCode = source.match(/  document\.addEventListener\('click',event => \{[\s\S]*?\n  \}\);/)?.[0];
  assert(clickCode, 'map click handler exists');
  const context = vm.createContext({
    document: { addEventListener(type, callback) { if (type === 'click') click = callback; } },
    markerEntries: new Map([['place-1', { place }]]),
    visiblePlaces:()=>[place],placeKey:item=>item.placeId,
    addLoadedMarker(){},syncMarkerVisibility(){},
    expandPlace(...args) { selected = args; }
  });
  vm.runInContext(clickCode, context);
  click({ target: { closest(selector) { return selector === '[data-lm]' ? { dataset: { lm: 'select-place', placeKey: 'place-1' } } : null; } } });
  assert.equal(selected[0], place);
  assert.deepEqual(selected.slice(1), [true, true, true]);
  context.markerEntries.clear();
  selected=null;
  click({ target: { closest(selector) { return selector === '[data-lm]' ? { dataset: { lm: 'select-place', placeKey: 'place-1' } } : null; } } });
  assert.equal(selected[0],place,'a visible row still opens while its marker is being loaded');
});

test('partial account places become selectable without replacing an open popup',()=>{
  const first={placeId:'place-1',title:'첫 장소',lat:37.54,lng:127.04};
  const second={placeId:'place-2',title:'새 장소',lat:37.55,lng:127.05};
  const loaded=[first];
  const entries=new Map();
  let placeRefreshes=0,visibilitySyncs=0,providerSyncs=0;
  const markerMoves=[];
  const scroll={scrollTop:42};
  const context=vm.createContext({
    page:'map',detailId:null,liveMap:{},pinLayer:{},markerEntries:entries,expandedKey:null,window:{},
    visiblePlaces:()=>loaded,placeKey:place=>place.placeId,
    L:{marker(){return {on(){return this;},setLatLng(point){markerMoves.push(point);}}}},markerIcon:()=>({}),
    $:selector=>selector==='#lm-selected-place .lm-sheet-scroll'?scroll:null,
    syncProviderPlaces(){providerSyncs++;},syncMarkerVisibility(){visibilitySyncs++;},
    refreshSheetPlaces(){placeRefreshes++;},status(){},
    expandPlace(){}
  });
  const markerCode=source.match(/  function addLoadedMarker\(place\)\{[\s\S]*?\n  function markers\(\)/)?.[0].replace(/\n  function markers\(\)$/,'');
  assert(markerCode);
  assert.match(source,/window\.addEventListener\('pinmap:account-content-partial',syncPartialPlaces\)/);
  vm.runInContext(`${markerCode}\nsyncPartialPlaces()`,context);
  assert.equal(entries.size,1);
  loaded.push(second);
  vm.runInContext('syncPartialPlaces()',context);
  assert.equal(entries.size,2,'the newly loaded place gets a marker before the full list finishes');
  assert.equal(placeRefreshes,2);
  assert.equal(scroll.scrollTop,42,'the place list keeps its scroll position');
  assert.equal(visibilitySyncs,2);
  assert.equal(providerSyncs,2);
  vm.runInContext('syncPartialPlaces()',context);
  assert.equal(placeRefreshes,2,'unchanged partial content does not replace the list');
  loaded[0]={...first,lat:37.541,coordinateSource:'naver_local_search'};
  vm.runInContext('syncPartialPlaces()',context);
  assert.equal(markerMoves[0][0],37.541,'a rechecked Naver coordinate moves the existing badge');
  assert.equal(markerMoves[0][1],127.04);
  assert.equal(placeRefreshes,3,'a rechecked badge refreshes the nearby list');
});

test('map movement refreshes places without remounting or resizing the sheet',()=>{
  const code=source.match(/  function refreshSheetPlaces\(scrollToTop=false\) \{[\s\S]*?\n  \}/)?.[0];
  assert(code);
  const panel={scrollTop:42};
  const container={innerHTML:'old places',closest:()=>panel};
  let places=['nearby a'];
  const context=vm.createContext({
    $:selector=>selector==='#lm-selected-place .lm-drawn-place-list'?container:null,
    sortedSheetPlaces:()=>places,placeListMarkup:list=>list.join(','),
    renderSheet(){throw Error('the sheet must not be remounted on a place update');}
  });
  vm.runInContext(`${code}\nthis.refreshSheetPlaces=refreshSheetPlaces`,context);
  context.refreshSheetPlaces();
  assert.equal(container.innerHTML,'nearby a');
  places=['nearby b','nearby c'];
  context.refreshSheetPlaces();
  assert.equal(container.innerHTML,'nearby b,nearby c');
  assert.equal(panel.scrollTop,42);
  context.refreshSheetPlaces(true);
  assert.equal(panel.scrollTop,0,'a selected place scrolls the list back to its first row');
  assert.match(source,/liveMap\.on\('moveend',[^\n]*else refreshSheetPlaces\(\)/);
});

test('nearby places sort by distance from the focused place and restore map-center order when it closes',()=>{
  const code=source.match(/  function sortedSheetPlaces\(\) \{[\s\S]*?\n  \}/)?.[0];
  assert(code);
  const places=[{placeId:'near',lat:0,lng:1},{placeId:'selected',lat:0,lng:9},{placeId:'middle',lat:0,lng:3}];
  const context=vm.createContext({favoritesOnly:false,searchResults:null,expandedKey:'selected',markerEntries:new Map([['selected',{place:places[1]}]]),nearbyPlaces:()=>places,liveMap:{getCenter:()=>({lat:0,lng:0})}});
  vm.runInContext(`${code}\nthis.sortedSheetPlaces=sortedSheetPlaces`,context);
  assert.deepEqual(Array.from(context.sortedSheetPlaces(),place=>place.placeId),['selected','middle','near']);
  context.expandedKey=null;
  assert.deepEqual(Array.from(context.sortedSheetPlaces(),place=>place.placeId),['near','middle','selected']);
  assert.match(source,/mapProviderController\?\.selectPlace\(place\);\s*refreshSheetPlaces\(true\)/);
});

test('clicking a map search result also opens the badge popup', () => {
  const place = { placeId: 'place-2', title: '카페모호' };
  let click;
  let selected;
  const clickCode = source.match(/  document\.addEventListener\('click',event => \{[\s\S]*?\n  \}\);/)?.[0];
  const context = vm.createContext({
    document: { addEventListener(type, callback) { if (type === 'click') click = callback; } },
    searchResultPlaces: () => [place],placeOnRegion:()=>true,
    expandPlace(...args) { selected = args; }
  });
  vm.runInContext(clickCode, context);
  click({ target: { closest(selector) { return selector === '[data-result]' ? { dataset: { result: '0' } } : null; } } });
  assert.equal(selected[0], place);
  assert.deepEqual(selected.slice(1), [true, true, true]);
});

test('clicking a grouped badge at maximum zoom opens its selected place popup', () => {
  const first = { id: 'first', lat: 37.54, lng: 127.04 };
  const second = { id: 'second', lat: 37.54, lng: 127.04 };
  let click;
  let selected;
  const markerEntries = new Map([[first.id, { place: first, marker: {} }], [second.id, { place: second, marker: {} }]]);
  const visibilityCode = source.match(/  function syncMarkerVisibility\([\s\S]*?\n  function alignCategoryIndicator\(/)?.[0].replace(/\n  function alignCategoryIndicator\($/, '');
  assert(visibilityCode);
  const context = vm.createContext({
    clusterMarkers: [], markerEntries, expandedKey: null,categoryOverview:false,
    mapProviderController: { current: 'naver' },mapRegion:()=> 'naver',visibleProvider:()=> 'naver',window:{PinmapMapProviders:{placeProvider:()=> 'naver'}},
    pinLayer: { removeLayer() {}, hasLayer() { return false; } },
    liveMap: { latLngToLayerPoint() { return { x: 0, y: 0 }; }, getZoom() { return 18; } },
    PinmapMapClusters: { group(entries) { return [entries]; } },
    L: { marker() { return { on(type, callback) { if(type === 'click')click=callback; return this; }, addTo() { return this; } }; } },
    placeKey: place => place.id, clusterIcon() { return {}; }, updateMarker() {},
    expandPlace(...args) { selected=args; }
  });
  vm.runInContext(`${visibilityCode}\nsyncMarkerVisibility()`, context);
  assert.equal(typeof click, 'function');
  click();
  assert.equal(selected[0], first);
  assert.deepEqual(selected.slice(1), [true, false, true]);
});

test('account data refresh restores an open or pending place popup', () => {
  const oldPlace={placeId:'place-1',saved:true};
  let onLoaded;
  const reloadCode=source.match(/  window\.addEventListener\('pinmap:account-loaded', \(\) => \{[\s\S]*?\n  \}\);/)?.[0];
  assert(reloadCode);
  for(const [hidden,pending] of [[false,null],[true,'place-1']]){
    let preserve;
    const context=vm.createContext({
      window:{addEventListener(type,callback){if(type==='pinmap:account-loaded')onLoaded=callback;}},
      page:'map',detailId:null,liveMap:{},expandedKey:'place-1',pendingPopupKey:pending,restorePopupAfterAccountLoad:false,
      markerEntries:new Map([['place-1',{place:oldPlace}]]),$:()=>({hidden}),placeKey:place=>place.placeId,
      render(){preserve=context.restorePopupAfterAccountLoad;}
    });
    vm.runInContext(reloadCode,context);
    onLoaded();
    assert.equal(preserve,true,'a visible or camera-pending popup survives the account refresh');
    assert.equal(context.window.pmMapFocus,'place-1');
  }
  assert.match(source,/expandPlace\(target,exactPlace,!exactPlace,reopenPopup\)/);
});
