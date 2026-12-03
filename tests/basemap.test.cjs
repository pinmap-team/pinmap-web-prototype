const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

function setup(config,{naverAvailable=true,naverReadyAfterCallback=false,mainMap=false,queueFrames=false,naverThrows=false}={}){
  const elements=[];
  const element=tag=>({tag,style:{},dataset:{},children:[],setAttribute(){},remove(){},prepend(child){this.children.unshift(child)},append(child){this.children.push(child)},replaceChildren(...children){this.children=children},querySelector(selector){return selector==='.pm-map-error'?this.children.find(child=>child.className==='pm-map-error')||null:null}});
  const host=element('div');
  host.getBoundingClientRect=()=>({top:0,width:402,height:874});
  host.closest=selector=>mainMap&&['.lm-drawn-map','.live-map'].includes(selector)?{querySelector:()=>null}:null;
  const mapListeners={};
  const map={getContainer:()=>host,getCenter:()=>({lat:37.5,lng:127}),getZoom:()=>14,containerPointToLatLng:()=>({lat:37.5,lng:127}),project:center=>({add:()=>center}),unproject:center=>center,on(name,handler){mapListeners[name]=handler}};
  const listeners={};
  const window={addEventListener(name,handler){listeners[name]=handler},removeEventListener(name){delete listeners[name]}};
  let googleOptions,naverOptions,updatedOptions;
  const cameraMoves=[],naverMoves=[],frames=[];
  const google={maps:{RenderingType:{VECTOR:'VECTOR'},Map:class{constructor(surface,options){googleOptions=options;this.surface=surface}moveCamera(options){cameraMoves.push(options)}getZoom(){return cameraMoves.at(-1)?.zoom??googleOptions.zoom}getCenter(){const center=cameraMoves.at(-1)?.center??googleOptions.center;return {lat:()=>center.lat,lng:()=>center.lng}}setOptions(options){updatedOptions=options}},event:{clearInstanceListeners(){}}}};
  const naver={maps:{LatLng:class{constructor(lat,lng){this.lat=lat;this.lng=lng}},Size:class{constructor(width,height){this.width=width;this.height=height}},Map:class{constructor(surface,options){if(naverThrows)throw new TypeError("Cannot read properties of null (reading 'Map')");naverOptions=options;this.surface=surface}setSize(size){naverMoves.push({size})}setCenter(center){naverMoves.push({center})}getZoom(){return naverMoves.findLast(move=>move.zoom!==undefined)?.zoom??naverOptions.zoom}setZoom(zoom,effect){naverMoves.push({zoom,effect})}}}};
  const document={documentElement:{dataset:{theme:'light'}},createElement:tag=>{const node=element(tag);elements.push(node);return node},head:{append(script){if(script.src.includes('maps.googleapis.com'))window.__pinmapGoogleMapsReady();else if(!naverAvailable)script.onerror();else {if(!naverReadyAfterCallback)window.naver=naver;window.__pinmapNaverMapsReady();if(naverReadyAfterCallback)setTimeout(()=>{window.naver=naver},5)}}}};
  const context={window,document,google,naver,fetch:async()=>({ok:true,json:async()=>config}),setTimeout,clearTimeout,requestAnimationFrame:callback=>{if(queueFrames){frames.push(callback);return frames.length}callback();return 1},cancelAnimationFrame(){}};
  vm.runInNewContext(fs.readFileSync('map-providers.js','utf8'),context);
  return {window,host,map,mapListeners,cameraMoves,naverMoves,elements,document,listeners,runFrame:time=>frames.shift()?.(time),getGoogleOptions:()=>googleOptions,getNaverOptions:()=>naverOptions,getUpdatedOptions:()=>updatedOptions};
}

const flush=()=>new Promise(resolve=>setImmediate(resolve));
const config={available:{google:true,naver:true},googleBrowserKey:'google-test',naverClientId:'naver-test'};

test('all map views use the shared background provider',()=>{
  const calls=[];
  const window={PinmapMapProviders:{attach:(map,onChange)=>{calls.push({map,onChange});return 'naver'}}};
  vm.runInNewContext(fs.readFileSync('integration.js','utf8'),{window});
  const map={};
  assert.equal(window.attachPinmapBasemap(map,()=>{}),'naver');
  assert.equal(calls[0].map,map);
});

test('Korean map centers use Naver and foreign map centers use Google',async()=>{
  const domestic=setup(config);
  domestic.window.PinmapMapProviders.attach(domestic.map);
  await flush();
  assert.equal(domestic.host.dataset.mapProvider,'naver');
  assert.equal(domestic.getGoogleOptions(),undefined);
  const foreign=setup(config);
  foreign.map.getCenter=()=>({lat:35.68,lng:139.69});
  foreign.window.PinmapMapProviders.attach(foreign.map);
  await flush();
  assert.equal(foreign.host.dataset.mapProvider,'google');
  assert.equal(foreign.getNaverOptions(),undefined);
  assert.equal(foreign.getGoogleOptions().minZoom,0,'Google permits the whole-world zoom level');
});

test('crossing the country boundary switches the live map in both directions',async()=>{
  const app=setup(config,{mainMap:true});
  const controller=app.window.PinmapMapProviders.attach(app.map);
  await flush();
  assert.equal(controller.current,'naver');
  app.map.getCenter=()=>({lat:35.68,lng:139.69});
  app.mapListeners.moveend();
  await flush();
  assert.equal(controller.current,'google');
  app.map.getCenter=()=>({lat:37.5,lng:127});
  app.mapListeners.moveend();
  await flush();
  assert.equal(controller.current,'naver');
  assert.equal(controller.setPreferredProvider('google').current,'google');
  await flush();
  assert.equal(controller.current,'google');
  app.map.getCenter=()=>({lat:35.68,lng:139.69});
  app.mapListeners.moveend();
  await flush();
  app.map.getCenter=()=>({lat:37.5,lng:127});
  app.mapListeners.moveend();
  await flush();
  assert.equal(controller.current,'naver','crossing regions restores the automatic provider');
});

test('a domestic Google-only coordinate has no eligible map badge',()=>{
  const {placeProvider,needsGoogle}=setup(config).window.PinmapMapProviders;
  assert.equal(placeProvider({lat:37.5,lng:127,coordinateSource:'google_places'}),null);
  assert.equal(placeProvider({lat:37.5,lng:127,coordinateSource:'naver_local_search'}),'naver');
  assert.equal(placeProvider({lat:35.68,lng:139.69,coordinateSource:'google_places'}),'google');
  assert.equal(needsGoogle({lat:37.5,lng:127,coordinateSource:'google_places'}),false);
});

test('selected places and mixed visible places do not override the map country',async()=>{
  const app=setup(config,{mainMap:true});
  const controller=app.window.PinmapMapProviders.attach(app.map);
  await flush();
  controller.setPlaces([{lat:35.68,lng:139.69}]);
  controller.selectPlace({lat:35.68,lng:139.69});
  await flush();
  assert.equal(controller.current,'naver');
  app.map.getCenter=()=>({lat:35.68,lng:139.69});
  app.mapListeners.moveend();
  await flush();
  assert.equal(controller.current,'google');
});

test('Naver failure leaves a Korean map in an error state without a Google fallback',async()=>{
  const app=setup(config,{naverAvailable:false});
  app.window.PinmapMapProviders.attach(app.map);
  await flush();
  assert.equal(app.host.dataset.mapProvider,'loading');
  assert.equal(app.host.dataset.mapError,'true');
  assert.equal(app.getGoogleOptions(),undefined);
});

test('missing domestic map configuration does not show a foreign map',async()=>{
  const app=setup({available:{google:true,naver:false},googleBrowserKey:'google-test'});
  app.window.PinmapMapProviders.attach(app.map);
  await flush();
  assert.equal(app.host.dataset.mapProvider,'loading');
  assert.equal(app.getGoogleOptions(),undefined);
});

test('the Korean boundary includes Seoul, Busan, Jeju and Dokdo but excludes Fukuoka',()=>{
  const route=setup(config).window.PinmapMapProviders;
  for(const point of [[37.46,126.44],[35.18,129.07],[33.45,126.57],[37.24,131.87]])
    assert.equal(route.placeProvider({lat:point[0],lng:point[1]}),'naver');
  assert.equal(route.placeProvider({lat:33.59,lng:130.4}),'google');
  assert.equal(route.placeProvider({lat:35.68,lng:139.69}),'google');
});

test('conflicting country metadata and coordinates never place one badge on both maps',()=>{
  const route=setup(config).window.PinmapMapProviders;
  assert.equal(route.placeProvider({lat:37.55,lng:127,countryCode:'JP'}),null);
  assert.equal(route.placeProvider({lat:35.68,lng:139.69,countryCode:'KR'}),null);
  assert.equal(route.placeProvider({lat:37.55,lng:127,countryCode:'KR'}),'naver');
  assert.equal(route.placeProvider({lat:35.68,lng:139.69,countryCode:'JP'}),'google');
});

test('a Korean address with conflicting foreign Google coordinates is hidden',()=>{
  const route=setup(config).window.PinmapMapProviders;
  assert.equal(route.placeProvider({lat:35.68,lng:139.69,address:'서울 마포구',coordinateSource:'google_places'}),null);
  assert.equal(route.placeProvider({lat:35.68,lng:139.69,address:'Tokyo, Japan',coordinateSource:'google_places'}),'google');
});

test('native maps follow the Leaflet center without changing pin coordinates',async()=>{
  const app=setup(config);
  app.window.PinmapMapProviders.attach(app.map);
  await flush();
  const before=app.naverMoves.length;
  app.map.containerPointToLatLng=()=>({lat:37.6,lng:127.1});
  app.mapListeners['move zoom resize']();
  assert.equal(app.naverMoves.length,before+2);
  assert.equal(app.naverMoves.at(-1).center.lat,37.6);
});

test('Naver zoom requests an animated transition and aligns the camera when it ends',async()=>{
  const app=setup(config);
  app.window.PinmapMapProviders.attach(app.map);
  await flush();
  app.mapListeners.zoomanim({center:{lat:37.5,lng:127},zoom:15});
  assert.deepEqual(app.naverMoves.at(-1),{zoom:15,effect:true});
  const during=app.naverMoves.length;
  app.mapListeners['move zoom resize']();
  assert.equal(app.naverMoves.length,during,'a normal sync must not interrupt the transition');
  app.map.getZoom=()=>15;
  app.mapListeners.zoomend();
  assert.equal(app.naverMoves.filter(move=>move.zoom===15).length,1,'ending the zoom must not restart Naver at an instant speed');
  app.mapListeners.zoomanim({center:{lat:37.5,lng:127},zoom:14});
  assert.deepEqual(app.naverMoves.at(-1),{zoom:14,effect:true});
});

test('Google zoom passes through fractional levels before reaching the target',async()=>{
  const app=setup(config,{queueFrames:true});
  app.map.getCenter=()=>({lat:35.68,lng:139.69});
  app.window.PinmapMapProviders.attach(app.map);
  await flush();
  assert.equal(app.getGoogleOptions().isFractionalZoomEnabled,true);
  app.mapListeners.zoomanim({center:{lat:35.68,lng:139.69},zoom:15});
  app.runFrame(0);
  app.runFrame(125);
  assert.ok(app.cameraMoves.at(-1).zoom>14&&app.cameraMoves.at(-1).zoom<15);
  app.runFrame(250);
  assert.equal(app.cameraMoves.at(-1).zoom,15);
  app.map.getZoom=()=>15;
  app.mapListeners.zoomend();
  app.mapListeners.zoomanim({center:{lat:35.68,lng:139.69},zoom:14});
  app.runFrame(300);
  app.runFrame(425);
  assert.ok(app.cameraMoves.at(-1).zoom>14&&app.cameraMoves.at(-1).zoom<15);
  app.runFrame(550);
  assert.equal(app.cameraMoves.at(-1).zoom,14);
});

test('category bounds may center offshore without switching the retained Naver map',async()=>{
 const app=setup(config,{mainMap:true});
 const controller=app.window.PinmapMapProviders.attach(app.map);await flush();
 controller.retainCurrentProvider?.();
 app.map.getCenter=()=>({lat:36.3,lng:129.8});
 app.mapListeners.moveend();await flush();
 assert.equal(controller.current,'naver','fitting domestic islands must not switch to Google');
 app.mapListeners.dragstart?.();
 app.map.getCenter=()=>({lat:35.68,lng:139.69});
 app.mapListeners.moveend();await flush();
 assert.equal(controller.current,'google','a real map gesture can still cross into the overseas map');
});

test('a retained Google category view does not switch to Naver when its bounds center in Korea',async()=>{
 const app=setup(config,{mainMap:true});
 const controller=app.window.PinmapMapProviders.attach(app.map);await flush();
 controller.setPreferredProvider('google');await flush();
 controller.retainCurrentProvider?.();
 app.map.getCenter=()=>({lat:35.68,lng:139.69});app.mapListeners.moveend();await flush();
 app.map.getCenter=()=>({lat:37.5,lng:127});app.mapListeners.moveend();await flush();
 assert.equal(controller.current,'google');
 app.mapListeners.dragstart?.();app.mapListeners.moveend();await flush();assert.equal(controller.current,'naver');
});

test('account rerender restores a retained category provider before the map SDK becomes ready',async()=>{
 const app=setup(config,{mainMap:true});
 const controller=app.window.PinmapMapProviders.attach(app.map,()=>{},{preferredProvider:'google'});
 await flush();
 assert.equal(controller.current,'google');assert.equal(controller.requested,'google');
});


test('a broken map SDK shows a provider-specific message without internal JavaScript errors',async()=>{
 const app=setup(config,{mainMap:true,naverThrows:true});
 app.window.PinmapMapProviders.attach(app.map);await flush();
 const error=app.elements.find(node=>node.className==='pm-map-error');
 assert.equal(error.textContent,'네이버 지도 연결을 확인해 주세요.');
 assert.equal(app.getGoogleOptions(),undefined);
});
