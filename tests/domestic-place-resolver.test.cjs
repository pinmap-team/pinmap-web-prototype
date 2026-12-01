const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const code=fs.readFileSync(require('node:path').join(__dirname,'../domestic-place-resolver.js'),'utf8');

function setup(fetcher){
  const events=[];
  const window={PinmapMapProviders:{isKoreanCoordinate:place=>place.lat>=33&&place.lat<=39&&place.lng>=124&&place.lng<=132},
    addEventListener(){},dispatchEvent(event){events.push(event.detail)}};
  const context=vm.createContext({window,client:{auth:{getSession:async()=>({data:{session:{access_token:'token'}}})}},fetch:fetcher,
    AbortSignal,CustomEvent:class {constructor(type,options){this.type=type;this.detail=options.detail}}});
  vm.runInContext(code,context);
  return {window,events};
}

test('a domestic Google-only record uses a verified Naver coordinate and address',async()=>{
  const calls=[];
  const {window,events}=setup(async(url,options)=>{calls.push({url,options});return {ok:true,json:async()=>({status:'matched',lat:37.55,lng:126.92,address:'서울 마포구 동교로',source:'naver_local_search'})}});
  const location={name:'우사나 사우나 하우스',area_hint:'마포구',coordinates:{lat:37.54,lng:126.91},coordinate_source:'google_places'};
  window.PinmapDomesticPlaces.resolve([{id:1,backendId:'00000000-0000-4000-8000-000000000001',mapLocations:[location]}]);
  await new Promise(setImmediate);
  assert.equal(location.coordinates.lat,37.55);
  assert.equal(location.coordinates.lng,126.92);
  assert.equal(location.coordinate_source,'naver_local_search');
  assert.equal(window.PinmapDomesticPlaces.status(location),'matched');
  assert.equal(location.address,'서울 마포구 동교로');
  assert.equal(calls.length,1);
  assert.deepEqual(JSON.parse(calls[0].options.body),{action:'replace_saved_google_location',content_id:'00000000-0000-4000-8000-000000000001',location_index:0});
  assert.equal(events[0].status,'matched');
});

test('unmatched and foreign records keep their original coordinates',async()=>{
  const {window}=setup(async()=>({ok:true,json:async()=>({status:'ambiguous'})}));
  const domestic={name:'동명 장소',coordinates:{lat:37.55,lng:126.92},coordinate_source:'google_places'};
  const foreign={name:'Tokyo Cafe',coordinates:{lat:35.68,lng:139.69},coordinate_source:'google_places'};
  window.PinmapDomesticPlaces.resolve([{id:1,backendId:'00000000-0000-4000-8000-000000000001',mapLocations:[domestic,foreign]}]);
  await new Promise(setImmediate);
  assert.equal(domestic.coordinate_source,'google_places');
  assert.equal(window.PinmapDomesticPlaces.status(domestic),'ambiguous');
  assert.equal(foreign.coordinate_source,'google_places');
});
