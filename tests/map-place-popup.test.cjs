const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('map-live.js', 'utf8');
const popupCode = source.match(/  const externalMapLabel=provider=>[\s\S]*?\n  function markerIcon\(/)?.[0].replace(/\n  function markerIcon\($/, '');
assert(popupCode, 'place popup functions exist');

test('a place badge opens the same centered card clear of the top chips and bottom controls', () => {
  const popup = { hidden: true, style: {}, getBoundingClientRect: () => ({ height: 180 }) };
  const chips = { getBoundingClientRect: () => ({ bottom: 156 }) };
  const sheet = { getBoundingClientRect: () => ({ top: 491 }) };
  const favorite = { getBoundingClientRect: () => ({ top: 358 }) };
  const map = {
    getBoundingClientRect: () => ({ top: 0, bottom: 874 }),
    querySelector: selector => selector === '.lm-categories' ? chips : selector === '.lm-sheet' ? sheet : null,
    querySelectorAll: () => [favorite]
  };
  const context = vm.createContext({
    $: selector => selector === '#lm-place-popup' ? popup : map,
    getComputedStyle: () => ({ display: 'block' }),
    searchOpen: false,
    icon: name => `<svg data-icon="${name}"></svg>`,
    safe: value => String(value || '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;'),
    localPhoto: () => 'img/fallback.jpg',
    placeKey: place => place.placeId,
    mapProviderController: {current:'naver'}
  });
  vm.runInContext(`${popupCode}\nthis.openPlacePopup=openPlacePopup`, context);
  context.openPlacePopup({ placeId: 'place-1', title: '신성다방', category: '카페', savedLabel: '저장한 장소', address: '서울 성동구', image: 'img/cafe.jpg', lat: 37.54, lng: 127.04 });

  assert.equal(popup.hidden, false);
  assert.equal(popup.style.top, '168px');
  assert.match(popup.innerHTML, /img\/cafe\.jpg/);
  assert.match(popup.innerHTML, /신성다방/);
  assert.match(popup.innerHTML, /서울 성동구/);
  assert.match(popup.innerHTML, /data-lm="open-place" data-place-key="place-1"/);
  assert.match(popup.innerHTML, /data-lm="external-map" data-place-key="place-1">네이버지도 바로가기/);
  context.openPlacePopup({ placeId: 'place-2', title: '다른 장소', lat: 36, lng: 128 });
  assert.equal(popup.style.top, '168px', 'the card position does not follow the marker');
});

test('place information and action attributes are escaped before entering the card', () => {
  const context = vm.createContext({
    icon: () => '',
    safe: value => String(value || '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;'),
    localPhoto: () => 'img/fallback.jpg',
    placeKey: place => place.placeId,
    mapProviderController: {current:'google'}
  });
  vm.runInContext(`${popupCode}\nthis.placePopupContent=placePopupContent`, context);
  const html = context.placePopupContent({ placeId: 'a" onclick="alert(1)', title: '<script>', image: '', lat: 0, lng: 0 });
  assert.doesNotMatch(html, /<script>|data-place-key="a" onclick=/);
  assert.match(html, /&lt;script>/);
  assert.match(html, /img\/fallback\.jpg/);
  assert.match(html, /구글지도 바로가기/);
});

test('external map shortcut follows the currently visible map provider', () => {
  const context=vm.createContext({});
  vm.runInContext(`${popupCode}\nthis.externalPlaceMapUrl=externalPlaceMapUrl`,context);
  const place={title:'우사나 사우나 하우스',address:'서울특별시 마포구 동교로12안길',lat:37.550566,lng:126.923418};
  const naver=new URL(context.externalPlaceMapUrl(place,'naver'));
  const google=new URL(context.externalPlaceMapUrl(place,'google'));
  assert.equal(naver.origin,'https://map.naver.com');
  assert.equal(decodeURIComponent(naver.pathname),'/p/search/우사나 사우나 하우스 서울특별시 마포구 동교로12안길');
  assert.equal(google.origin,'https://www.google.com');
  assert.equal(google.pathname,'/maps/search/');
  assert.equal(google.searchParams.get('api'),'1');
  assert.equal(google.searchParams.get('query'),'37.550566,126.923418');
  assert.equal(new URL(context.externalPlaceMapUrl({title:'좌표 없는 장소',address:'서울'},'google')).searchParams.get('query'),'좌표 없는 장소, 서울');
  assert.equal(context.externalPlaceMapUrl(place,'loading'),'');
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
    syncMarkerVisibility() {}, renderSheet() {}, status() {}, searchResults: null,
    expandPlace(...args) { selected = args; }
  });
  const markerCode = source.match(/  function markers\(\) \{[\s\S]*?\n  \}/)?.[0];
  assert(markerCode);
  vm.runInContext(`${markerCode}\nmarkers()`, context);
  assert.equal(typeof click, 'function');
  click();
  assert.equal(selected[0], place);
  assert.deepEqual(selected.slice(1), [true, true, true]);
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
    expandPlace(...args) { selected = args; }
  });
  vm.runInContext(clickCode, context);
  click({ target: { closest(selector) { return selector === '[data-lm]' ? { dataset: { lm: 'select-place', placeKey: 'place-1' } } : null; } } });
  assert.equal(selected[0], place);
  assert.deepEqual(selected.slice(1), [true, true, true]);
});
