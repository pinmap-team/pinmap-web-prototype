const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

const source=fs.readFileSync('map-live.js','utf8');

test('choosing Google opens the whole world and returning to Naver restores Korea',()=>{
  const code=source.match(/  function updateMapState\(state\) \{[\s\S]*?\n  let activeVisibleProvider=/)?.[0].replace(/\n  let activeVisibleProvider=$/,'');
  assert(code);
  const flights=[];
  const context=vm.createContext({
    $:()=>null,syncProviderTabs(){},syncMarkerVisibility(){},markers(){},showResults(){},renderCourseRoute(){},
    listOpen:false,pinLayer:{},activeVisibleProvider:'naver',pendingProviderView:'google',
    worldView:{center:[0,0],zoom:0},lastDomesticView:{center:[37.55,126.92],zoom:14},
    liveMap:{flyTo(...args){flights.push(args)}}
  });
  vm.runInContext(`${code}\nthis.updateMapState=updateMapState`,context);
  context.updateMapState({current:'google'});
  assert.deepEqual(JSON.parse(JSON.stringify(flights[0])),[[0,0],0,{duration:1.2}]);
  assert.equal(context.pendingProviderView,'');
  context.pendingProviderView='naver';
  context.updateMapState({current:'naver'});
  assert.deepEqual(JSON.parse(JSON.stringify(flights[1])),[[37.55,126.92],14,{duration:.7}]);
  assert.match(source,/zoomControl:false, zoomAnimation:true, markerZoomAnimation:true,minZoom:0/);
});
