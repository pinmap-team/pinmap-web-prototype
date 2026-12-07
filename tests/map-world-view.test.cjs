const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

const source=fs.readFileSync('map-live.js','utf8');

test('choosing Google uses the viewport-safe world view and returning to Naver restores Korea',()=>{
  const code=source.match(/  function updateMapState\(state\) \{[\s\S]*?\n  let activeVisibleProvider=/)?.[0].replace(/\n  let activeVisibleProvider=$/,'');
  assert(code);
  const flights=[];
  const context=vm.createContext({
    $:()=>null,syncProviderTabs(){},syncMarkerVisibility(){},markers(){},showResults(){},renderCourseRoute(){},
    listOpen:false,pinLayer:{},activeVisibleProvider:'naver',pendingProviderView:'google',waitingCategoryProvider:false,categoryProvider:'',
    worldView:{center:[0,0],zoom:1.9},lastDomesticView:{center:[37.55,126.92],zoom:14},
    liveMap:{flyTo(...args){flights.push(args)}}
  });
  vm.runInContext(`${code}\nthis.updateMapState=updateMapState`,context);
  context.updateMapState({current:'google'});
  assert.deepEqual(JSON.parse(JSON.stringify(flights[0])),[[0,0],1.9,{duration:1.2}]);
  assert.equal(context.pendingProviderView,'');
  context.pendingProviderView='naver';
  context.updateMapState({current:'naver'});
  assert.deepEqual(JSON.parse(JSON.stringify(flights[1])),[[37.55,126.92],14,{duration:.7}]);
  let fits=0;context.pendingProviderView='google';context.categoryProvider='google';context.waitingCategoryProvider=true;context.requestAnimationFrame=fn=>fn();context.fitCategoryPlaces=()=>fits++;context.updateMapState({current:'google'});assert.equal(flights.length,2);assert.equal(fits,1);assert.equal(context.waitingCategoryProvider,false);
  assert.match(source,/zoomSnap:\.1,zoomDelta:\.5/);
  assert.match(source,/maxBounds:\[\[-85\.05112878,-540\],\[85\.05112878,540\]\]/);
});
test('the lowest world zoom always covers the map height',()=>{
  const code=source.match(/  const worldFloor=height=>[^;]+;/)?.[0];
  assert(code);
  const context=vm.createContext({Math});
  vm.runInContext(`${code}\nthis.worldFloor=worldFloor`,context);
  for(const height of [640,700,874,960,1200]){
    const floor=context.worldFloor(height);
    assert(256*2**floor>=height+24,`${height}px must have no exposed edge`);
    assert(256*2**(floor-.1)<height+24,`${height}px must use the widest safe zoom step`);
  }
  assert.match(source,/followNextFix=false;\s*const target=provider==='google'/);
  assert.match(source,/recenter:followLocation&&!manualMapView/);
});
test('a late GPS fix does not recenter a manually selected world map',()=>{
  const code=source.match(/  function locate\(\{recenter=true,automatic=false\}=\{\}\) \{[\s\S]*?\n  \}\n  function showResults/)?.[0].replace(/\n  function showResults$/,'');
  const acceptPosition=source.match(/  function acceptMapPosition\(position\)\s*\{[\s\S]*?\n  \}/)?.[0];
  assert(code&&acceptPosition);
  const moves=[],events=[];let deliverFix;
  const context=vm.createContext({
    liveMap:{setView(...args){moves.push(args)}},window:{dispatchEvent(event){events.push(event.type);}},
    Event:class{constructor(type){this.type=type;}},page:'map',userPosition:null,
    followNextFix:false,mapLocationName:null,locationWatch:null,locationBusy:false,
    orientationGranted:false,locationTracker:{accept:()=>({latitude:37.55,longitude:127})},
    navigator:{geolocation:{watchPosition(callback){deliverFix=callback;return 1}}},
    startOrientation(){},drawLocation(){},toast(){}
  });
  vm.runInContext(`${acceptPosition}\n${code}\nthis.locate=locate`,context);
  context.locate({recenter:false,automatic:true});
  deliverFix({});
  assert.equal(moves.length,0);
  assert.deepEqual(events,['pinmap:map-preview-location']);
  context.locate();
  assert.deepEqual(JSON.parse(JSON.stringify(moves)),[[[37.55,127],16]]);
});
