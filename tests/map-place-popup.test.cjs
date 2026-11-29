const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('map-live.js', 'utf8');
const popupCode = source.match(/  const placePopupContent=place=>[\s\S]*?\n  function markerIcon\(/)?.[0].replace(/\n  function markerIcon\($/, '');
assert(popupCode, 'place popup functions exist');

test('a place badge opens an anchored card with the place photo, details, and working actions', () => {
  const options = {};
  const popup = {
    setLatLng(value) { this.latLng = value; return this; },
    setContent(value) { this.content = value; return this; },
    openOn(value) { this.map = value; return this; }
  };
  const liveMap = { getSize: () => ({ x: 402, y: 874 }) };
  const context = vm.createContext({
    liveMap,
    L: { point: (x, y) => ({ x, y }), popup: settings => { Object.assign(options, settings); return popup; } },
    $: () => ({ offsetHeight: 383 }),
    icon: name => `<svg data-icon="${name}"></svg>`,
    safe: value => String(value || '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;'),
    localPhoto: () => 'img/fallback.jpg',
    placeKey: place => place.placeId
  });
  vm.runInContext(`${popupCode}\nthis.openPlacePopup=openPlacePopup`, context);
  context.openPlacePopup({ placeId: 'place-1', title: '신성다방', category: '카페', savedLabel: '저장한 장소', address: '서울 성동구', image: 'img/cafe.jpg', lat: 37.54, lng: 127.04 });

  assert.equal(popup.map, liveMap);
  assert.deepEqual(Array.from(popup.latLng), [37.54, 127.04]);
  assert.match(popup.content, /img\/cafe\.jpg/);
  assert.match(popup.content, /신성다방/);
  assert.match(popup.content, /서울 성동구/);
  assert.match(popup.content, /data-lm="open-place" data-place-key="place-1"/);
  assert.match(popup.content, /data-lm="popup-course" data-place-key="place-1"/);
  assert.equal(options.closeButton, false);
  assert.equal(options.maxWidth, 350);
  assert.equal(options.autoPan, true);
  assert.equal(options.autoPanPaddingBottomRight.y, 399);
});

test('place information and action attributes are escaped before entering the card', () => {
  const context = vm.createContext({
    icon: () => '',
    safe: value => String(value || '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;'),
    localPhoto: () => 'img/fallback.jpg',
    placeKey: place => place.placeId
  });
  vm.runInContext(`${popupCode}\nthis.placePopupContent=placePopupContent`, context);
  const html = context.placePopupContent({ placeId: 'a" onclick="alert(1)', title: '<script>', image: '', lat: 0, lng: 0 });
  assert.doesNotMatch(html, /<script>|data-place-key="a" onclick=/);
  assert.match(html, /&lt;script>/);
  assert.match(html, /img\/fallback\.jpg/);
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
