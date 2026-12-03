const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

const source=fs.readFileSync('map-live.js','utf8');
const window={};
vm.runInNewContext(fs.readFileSync('map-providers.js','utf8'),{window});

test('manual Google map hides saved Korean places even while centered in Korea',()=>{
  const declarations=source.match(/  const mapRegion=\(\)=>[\s\S]*?\n  const searchResultPlaces=[^\n]+/)?.[0];
  assert(declarations);
  const places=[
    {lat:37.55,lng:126.92,address:'서울 마포구',coordinateSource:'naver_local_search'},
    {lat:37.56,lng:126.93,address:'서울 종로구',coordinateSource:'google_places'},
    {lat:35.68,lng:139.69,address:'Tokyo, Japan',coordinateSource:'google_places'}
  ];
  const controller={current:'naver'};
  const context=vm.createContext({window,liveMap:{getCenter:()=>({lat:37.55,lng:126.92})},
    mapProviderController:controller,center:[37.55,126.92],searchResults:places,savedPlaces:()=>places,providerPlaces:()=>places,
    category:'all',categoryOverview:false,favoritesOnly:false,PinmapCategories:{get:()=>null}});
  vm.runInContext(`${declarations}\nthis.visiblePlaces=visiblePlaces;this.searchResultPlaces=searchResultPlaces`,context);
  assert.deepEqual(Array.from(context.visiblePlaces()),[places[0]]);
  assert.deepEqual(Array.from(context.searchResultPlaces()),[places[0]]);
  controller.current='google';
  assert.deepEqual(Array.from(context.visiblePlaces()),[places[2]]);
  assert.deepEqual(Array.from(context.searchResultPlaces()),[places[2]]);
  context.categoryOverview=true;
  assert.deepEqual(Array.from(context.visiblePlaces()),[places[2]],'Google category overview remains limited to Google places');
  controller.current='naver';
  assert.deepEqual(Array.from(context.visiblePlaces()),[places[0]],'Naver category overview excludes overseas places');
});
