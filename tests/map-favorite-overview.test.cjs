const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

const source=fs.readFileSync('map-live.js','utf8');

test('favorite overview fits all provider-visible places between header and sheet controls',()=>{
  const code=source.match(/  function fitFavoritePlaces\(\) \{[\s\S]*?\n  \}/)?.[0];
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
    visiblePlaces:()=>places.filter(place=>place.favorite),savedPlaces:()=>places,
    mapProviderController:{current:'naver'},
    $:selector=>selector.includes('lm-header')?{getBoundingClientRect:()=>({bottom:132})}:{getBoundingClientRect:()=>({top:712})},
    toast:message=>calls.push({message})
  });
  vm.runInContext(`${code}\nfitFavoritePlaces()`,context);
  assert.deepEqual(JSON.parse(JSON.stringify(calls[0].points)),[[37.55,126.92],[35.16,129.06]]);
  assert.equal(calls[0].options.maxZoom,15);
  assert.ok(calls[0].options.paddingTopLeft[1]>=152);
  assert.ok(calls[0].options.paddingBottomRight[1]>=310);
  assert.match(calls[1].message,/구글 지도/);
  calls.length=0;
  context.mapProviderController.current='google';
  vm.runInContext('fitFavoritePlaces()',context);
  assert.equal(calls[0].points.length,3);
});

test('favorite filter uses mint star markers and grouped badges',()=>{
  const glyph=source.match(/  const favoriteMarkerGlyph = \(\) =>[^\n]+/)?.[0];
  const marker=source.match(/  function markerIcon\([\s\S]*?\n  \}/)?.[0];
  const cluster=source.match(/  function clusterIcon\([\s\S]*?\n  \}/)?.[0];
  assert.ok(glyph&&marker&&cluster);
  const context=vm.createContext({
    favoritesOnly:true,FIGMA_ICON_PATHS:{favStar:'M1 2'},
    markerDisc:content=>`<disc>${content}</disc>`,categoryMarkerDisc:()=>'<category/>',
    safe:value=>value,L:{divIcon:options=>options}
  });
  vm.runInContext(`${glyph}\n${marker}\n${cluster}\nthis.markerIcon=markerIcon;this.clusterIcon=clusterIcon`,context);
  const badge=context.markerIcon({favorite:true,title:'서울'});
  assert.match(badge.className,/is-favorite/);
  assert.match(badge.html,/lm-favorite-marker-glyph/);
  assert.doesNotMatch(badge.html,/<category\/>/);
  const favoriteCluster=context.clusterIcon([{},{}]);
  assert.match(favoriteCluster.html,/lm-favorite-marker-glyph/);
  assert.deepEqual(Array.from(favoriteCluster.iconAnchor),[20,20]);
  context.favoritesOnly=false;
  assert.match(context.markerIcon({favorite:true,title:'서울'}).html,/<category\/>/);
  assert.doesNotMatch(context.clusterIcon([{},{}]).html,/lm-favorite-marker-glyph/);
  const css=fs.readFileSync('design-alignment.css','utf8');
  assert.match(css,/\.lm-drawn-marker\.is-favorite \.lm-drawn-marker-disc[^\n]*background:var\(--color-accent-strong\)/);
});
