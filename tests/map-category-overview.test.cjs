const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('map-live.js','utf8');
const helpers=source.slice(source.indexOf('  function fitMapPlaces('),source.indexOf('  function updateMarker('));
function setup(places,full=false,provider='naver'){
  const calls=[],stages=[],messages=[];
  const c=vm.createContext({liveMap:{setMinZoom(){},setMaxBounds(){},getContainer:()=>({getBoundingClientRect:()=>({top:0,bottom:874,height:874})}),fitBounds:(points,options)=>calls.push({points,options})},
    visiblePlaces:()=>places.filter(place=>(place.lng<135?'naver':'google')===provider),$:selector=>({getBoundingClientRect:()=>selector.includes('lm-header')?{bottom:132}:{top:full?0:491,height:full?874:383}}),
    window:{PinmapMapProviders:{placeProvider:place=>place.lng<135?'naver':'google'}},mapProviderController:{current:provider,setPreferredProvider(){throw new Error('category filtering must not change provider');}},pendingProviderView:'',
    categoryProvider:provider,waitingCategoryProvider:false,setSheetStage:stage=>stages.push(stage),manualMapView:false,followNextFix:true,pendingCategoryFit:false,toast:message=>messages.push(message)});
  vm.runInContext(helpers,c);return {c,calls,stages,messages};
}
test('category overview includes faraway category places and protects header and sheet space',()=>{
  const s=setup([{lat:37.55,lng:126.92},{lat:35.16,lng:129.06},{lat:NaN,lng:127}]);
  s.c.fitCategoryPlaces();
  assert.deepEqual(JSON.parse(JSON.stringify(s.calls[0].points)),[[37.55,126.92],[35.16,129.06]]);
  assert.equal(s.calls[0].options.maxZoom,15);assert.equal(s.calls[0].options.paddingTopLeft[0],48);
  assert(s.calls[0].options.paddingTopLeft[1]>=152);assert(s.calls[0].options.paddingBottomRight[1]>=383);
  assert.equal(s.c.followNextFix,false);assert.equal(s.c.manualMapView,true);
});
test('category overview lowers a full sheet, supports one place and handles empty or still loading lists',()=>{
  const s=setup([{lat:37.55,lng:126.92}],true);s.c.fitCategoryPlaces();
  assert.deepEqual(s.stages,['half']);assert.equal(s.calls[0].points.length,1);
  assert(s.calls[0].options.paddingTopLeft[1]+s.calls[0].options.paddingBottomRight[1]<874);
  const empty=setup([]);empty.c.fitCategoryPlaces();assert.equal(empty.calls.length,0);assert.equal(empty.messages.length,1);
  empty.messages.length=0;empty.c.pendingCategoryFit=true;empty.c.fitCategoryPlaces();assert.equal(empty.messages.length,0);
});
test('every category click schedules its own fit, including all and the already selected category',()=>{
  let click;const queued=[],selected=[];
  const c=vm.createContext({document:{addEventListener(type,fn){if(type==='click')click=fn;}},window:{PinmapAccountLoaded:true},
    selectCategory:value=>selected.push(value),markers(){},showResults(){},requestAnimationFrame:fn=>queued.push(fn),fitCategoryPlaces(){},mapProviderController:null,visibleProvider:()=> 'naver',categoryProvider:'',waitingCategoryProvider:false,pendingCategoryFit:false,categoryOverview:false});
  vm.runInContext(source.match(/  document\.addEventListener\('click',event => \{[\s\S]*?\n  \}\);/)[0],c);
  for(const category of ['cafe','cafe','all'])click({target:{closest:selector=>selector==='[data-lm-cat]'?{dataset:{lmCat:category}}:null}});
  assert.deepEqual(selected,['cafe','cafe','all']);assert.equal(queued.length,3);assert(queued.every(fn=>fn===c.fitCategoryPlaces));
  assert.equal(c.categoryOverview,true);
  c.window.PinmapAccountLoaded=false;click({target:{closest:selector=>selector==='[data-lm-cat]'?{dataset:{lmCat:'food'}}:null}});assert.equal(c.pendingCategoryFit,true);
});
test('category fitting preserves the map mode and excludes places belonging to the other provider',()=>{
  const places=[{lat:37.55,lng:126.92},{lat:35.68,lng:139.69}];
  for(const provider of ['naver','google']){
    const s=setup(places,false,provider);s.c.fitCategoryPlaces();
    assert.equal(s.c.mapProviderController.current,provider);
    assert.equal(s.calls.length,1);
    assert.deepEqual(JSON.parse(JSON.stringify(s.calls[0].points)),provider==='naver'?[[37.55,126.92]]:[[35.68,139.69]]);
  }
});

test('category fitting waits for the requested Google map instead of fitting the previous Naver map',()=>{
 const s=setup([{lat:37.55,lng:126.92},{lat:35.68,lng:139.69}]);
 s.c.categoryProvider='google';s.c.mapProviderController.requested='google';
 s.c.fitCategoryPlaces();
 assert.equal(s.calls.length,0);assert.equal(s.c.waitingCategoryProvider,true);
});
