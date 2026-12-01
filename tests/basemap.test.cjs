const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

function setup(config,{naverAvailable=true,naverReadyAfterCallback=false,mainMap=false}={}){
  const elements=[];
  const element=tag=>({tag,style:{},dataset:{},children:[],setAttribute(){},remove(){},prepend(child){this.children.unshift(child)},append(child){this.children.push(child)},replaceChildren(...children){this.children=children},querySelector(selector){return selector==='.pm-map-error'?this.children.find(child=>child.className==='pm-map-error')||null:null}});
  const host=element('div');
  host.getBoundingClientRect=()=>({top:0,width:402,height:874});
  host.closest=selector=>mainMap&&['.lm-drawn-map','.live-map'].includes(selector)?{querySelector:()=>null}:null;
  const mapListeners={};
  const map={getContainer:()=>host,getCenter:()=>({lat:37.5,lng:127}),getZoom:()=>14,containerPointToLatLng:()=>({lat:37.5,lng:127}),on(name,handler){mapListeners[name]=handler}};
  const listeners={};
  const window={addEventListener(name,handler){listeners[name]=handler},removeEventListener(name){delete listeners[name]}};
  let googleOptions,naverOptions,updatedOptions;
  const cameraMoves=[],naverMoves=[];
  const google={maps:{Map:class{constructor(surface,options){googleOptions=options;this.surface=surface}moveCamera(options){cameraMoves.push(options)}setOptions(options){updatedOptions=options}},event:{clearInstanceListeners(){}}}};
  const naver={maps:{LatLng:class{constructor(lat,lng){this.lat=lat;this.lng=lng}},Size:class{constructor(width,height){this.width=width;this.height=height}},Map:class{constructor(surface,options){naverOptions=options;this.surface=surface}setSize(size){naverMoves.push({size})}setCenter(center){naverMoves.push({center})}setZoom(zoom){naverMoves.push({zoom})}}}};
  const document={documentElement:{dataset:{theme:'light'}},createElement:tag=>{const node=element(tag);elements.push(node);return node},head:{append(script){if(script.src.includes('maps.googleapis.com'))window.__pinmapGoogleMapsReady();else if(!naverAvailable)script.onerror();else {if(!naverReadyAfterCallback)window.naver=naver;window.__pinmapNaverMapsReady();if(naverReadyAfterCallback)setTimeout(()=>{window.naver=naver},5)}}}};
  const context={window,document,google,naver,fetch:async()=>({ok:true,json:async()=>config}),setTimeout,clearTimeout,requestAnimationFrame:callback=>{callback();return 1},cancelAnimationFrame(){}};
  vm.runInNewContext(fs.readFileSync('map-providers.js','utf8'),context);
  return {window,host,map,mapListeners,cameraMoves,naverMoves,elements,document,listeners,getGoogleOptions:()=>googleOptions,getNaverOptions:()=>naverOptions,getUpdatedOptions:()=>updatedOptions};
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

test('native maps follow the Leaflet center without changing pin coordinates',async()=>{
  const app=setup(config);
  app.window.PinmapMapProviders.attach(app.map);
  await flush();
  const before=app.naverMoves.length;
  app.map.containerPointToLatLng=()=>({lat:37.6,lng:127.1});
  app.mapListeners['move zoom resize']();
  assert.equal(app.naverMoves.length,before+3);
  assert.equal(app.naverMoves.at(-2).center.lat,37.6);
});
