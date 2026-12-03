const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

const source=fs.readFileSync('map-live.js','utf8');

test('favorite filter keeps the current sheet height and selected tab',()=>{
  let click;
  const stages=[];
  const button={dataset:{lm:'favorite-filter'},classList:{toggle(){}},setAttribute(){}};
  const input={value:'',blur(){}};
  const context=vm.createContext({
    document:{addEventListener(type,handler){if(type==='click')click=handler}},
    favoritesOnly:false,sheetStage:'half',sheetHeight:null,panelTab:'courses',
    playHeartMotion(){},selectCategory(){},showResults(){},refreshRecentSearches(){},markers(){},
    setSheetStage(stage){stages.push(stage)},requestAnimationFrame(){},fitFavoritePlaces(){},updateWorldFloor(){},
    $:selector=>selector==='#lm-search input'?input:selector==='#app .live-map'?{classList:{remove(){}}}:{setAttribute(){}},
    switchPanelTab(){throw Error('favorite filter must keep the selected tab')}
  });
  const handler=source.match(/  document\.addEventListener\('click',event => \{[\s\S]*?\n  \}\);/)?.[0];
  assert.ok(handler);
  vm.runInContext(handler,context);
  const event={target:{closest:selector=>selector==='[data-lm]'?button:null}};
  click(event);
  assert.equal(context.sheetStage,'half');
  assert.equal(context.panelTab,'courses');
  assert.equal(context.favoritesOnly,true);
  click(event);
  assert.equal(context.sheetStage,'half');
  assert.equal(context.panelTab,'courses');
  assert.deepEqual(stages,['half','half']);
});

test('favorite overview fits all provider-visible places between header and sheet controls',()=>{
  const code=source.slice(source.indexOf('  function fitMapPlaces('),source.indexOf('  function fitCategoryPlaces('));
  assert.ok(code);
  const calls=[];
  const places=[
    {lat:37.55,lng:126.92,favorite:true,coordinateSource:'naver'},
    {lat:35.16,lng:129.06,favorite:true,coordinateSource:'naver'},
    {lat:37.56,lng:126.97,favorite:true,coordinateSource:'google_places'},
    {lat:36.3,lng:127.4,favorite:false,coordinateSource:'naver'}
  ];
  const context=vm.createContext({
    liveMap:{getContainer:()=>({getBoundingClientRect:()=>({top:0,bottom:874})}),fitBounds:(points,options)=>calls.push({points,options})},
    visiblePlaces:()=>places.filter(place=>place.favorite&&place.coordinateSource!=='google_places'),savedPlaces:()=>places,
    mapProviderController:{current:'naver'},
    $:selector=>selector.includes('lm-header')?{getBoundingClientRect:()=>({bottom:132})}:{getBoundingClientRect:()=>({top:712})},
    toast:message=>calls.push({message})
  });
  vm.runInContext(`${code}\nfitFavoritePlaces()`,context);
  assert.deepEqual(JSON.parse(JSON.stringify(calls[0].points)),[[37.55,126.92],[35.16,129.06]]);
  assert.equal(calls[0].options.maxZoom,15);
  assert.ok(calls[0].options.paddingTopLeft[1]>=152);
  assert.ok(calls[0].options.paddingBottomRight[1]>=310);
  calls.length=0;
  context.mapProviderController.current='google';
  vm.runInContext('fitFavoritePlaces()',context);
  assert.equal(calls[0].points.length,2);
});

test('favorite filter keeps stars on individual markers and counts on grouped badges',()=>{
  const glyph=source.match(/  const favoriteMarkerGlyph = \(\) =>[^\n]+/)?.[0];
  const marker=source.match(/  function markerIcon\([\s\S]*?\n  \}/)?.[0];
  const cluster=source.match(/  function clusterIcon\([\s\S]*?\n  \}/)?.[0];
  assert.ok(glyph&&marker&&cluster);
  const context=vm.createContext({
    favoritesOnly:true,FIGMA_ICON_PATHS:{favStarFill:'M1 2'},
    markerDisc:content=>`<disc>${content}</disc>`,categoryMarkerDisc:()=>'<category/>',
    safe:value=>value,L:{divIcon:options=>options}
  });
  vm.runInContext(`${glyph}\n${marker}\n${cluster}\nthis.markerIcon=markerIcon;this.clusterIcon=clusterIcon`,context);
  const badge=context.markerIcon({favorite:true,title:'서울'});
  assert.match(badge.className,/is-favorite/);
  assert.match(badge.html,/lm-favorite-marker-glyph/);
  assert.match(badge.html,/fill="currentColor"/);
  assert.match(badge.html,/M1 2/,'the existing filled star path is used');
  assert.doesNotMatch(badge.html,/<category\/>/);
  const favoriteCluster=context.clusterIcon([{},{}]);
  assert.match(favoriteCluster.html,/>\+2<\/span>/);
  assert.doesNotMatch(favoriteCluster.html,/lm-favorite-marker-glyph|<svg/);
  assert.match(favoriteCluster.className,/is-favorite/);
  assert.deepEqual(Array.from(favoriteCluster.iconAnchor),[20,20]);
  context.favoritesOnly=false;
  assert.match(context.markerIcon({favorite:true,title:'서울'}).html,/<category\/>/);
  assert.doesNotMatch(context.clusterIcon([{},{}]).html,/lm-favorite-marker-glyph/);
  const css=fs.readFileSync('design-alignment.css','utf8');
  assert.match(css,/\.lm-drawn-marker\.is-favorite \.lm-drawn-marker-disc[^\n]*background:var\(--color-accent-strong\)/);
  assert.match(css,/\.lm-drawn-marker\.is-favorite \.lm-favorite-marker-glyph[^\n]*color:#fff/);
});

test('selected geographic badge aligns between the detail card and controls',()=>{
  const code=source.match(/  function expandPlace\(place,moveMap=true,scrollCard=true,showPopup=false\) \{[\s\S]*?\n  \}/)?.[0];
  assert.ok(code);
  const calls=[];
  const place={placeId:'saved:1',lat:37.55,lng:126.92,coordinateSource:'naver'};
  const context=vm.createContext({
    mapProviderController:{current:'naver',selectPlace(){}},markerEntries:new Map([[place.placeId,{place,marker:{}}]]),
    placeOnRegion:()=>true,
    expandedKey:null,pendingDomesticFocus:null,placeKey:value=>value.placeId,clearSelection(){},syncMarkerVisibility(){},updateMarker(){},refreshSheetPlaces(){},
    window:{PinmapFx:{landCard(){}}},document:{querySelectorAll:()=>[]},
    $:selector=>selector==='#lm-place-popup'?{getBoundingClientRect:()=>({bottom:347})}:
      selector==='#app .lm-drawn-actions'?{getBoundingClientRect:()=>({top:579})}:
      selector==='#app .lm-header'?{offsetHeight:132}:
      selector==='#lm-selected-place .lm-sheet'?{offsetHeight:162}:{hidden:false},
    raiseSheetForPlacePopup(){},openPlacePopup(){calls.push('popup')},
    liveMap:{getZoom:()=>15,getSize:()=>({x:402,y:874}),getContainer:()=>({getBoundingClientRect:()=>({top:0})}),
      project:()=>({add:([,dy])=>({dy})}),unproject:point=>point,setView:point=>calls.push(point)}
  });
  vm.runInContext(`${code}\nexpandPlace({placeId:'saved:1',lat:37.55,lng:126.92,coordinateSource:'naver'},true,false,true)`,context);
  assert.equal(calls[0],'popup','popup and sheet geometry are set before the camera moves');
  const badgeY=874/2-calls[1].dy;
  assert.ok(badgeY>347+30&&badgeY<579-46,`badge center ${badgeY} stays in the available gap`);
});

test('rebuilding the nearby sheet resynchronizes the floating button offset',()=>{
  const code=source.match(/  function renderSheet\(\) \{[\s\S]*?\n  \}/)?.[0];
  assert.ok(code);
  assert.match(code,/host\.innerHTML=[\s\S]*?if\(sheetHeight===null\)setSheetStage\(sheetStage\);else setSheetHeight\(sheetHeight\);[\s\S]*?bindSheetHandle/);
});
