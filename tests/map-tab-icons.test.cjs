const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('map-live.js', 'utf8');
const declarations = [
  /  const placeTabIcon = active => .*;$/m,
  /  const courseTabIcon = active => .*;$/m
].map(pattern => source.match(pattern)?.[0] || (() => { throw Error('map tab icon declaration missing'); })()).join('\n');
const icons = vm.runInNewContext(`${declarations}\n({placeTabIcon,courseTabIcon})`);

test('map tabs use outline icons by default and filled icons when selected (2026-11-30)', () => {
  const place = icons.placeTabIcon(true), course = icons.courseTabIcon(true);
  assert.match(place, /lm-place-tab-icon is-active/);
  assert.match(place, /class="lm-tab-solid" fill-rule="evenodd"/);
  assert.match(course, /lm-course-tab-icon is-active/);
  assert.match(course, /class="lm-tab-line"[\s\S]*class="lm-tab-fill"/);
  assert.doesNotMatch(icons.placeTabIcon(false), /is-active|lm-tab-fill|lm-tab-solid/);
  assert.doesNotMatch(icons.courseTabIcon(false), /is-active|lm-tab-fill/);
  const css = fs.readFileSync('design-alignment.css', 'utf8');
  assert.match(css, /svg\.lm-tab-icon path\.lm-tab-line\{fill:none!important;stroke:currentColor!important;stroke-width:1\.7px!important/);
  assert.match(css, /svg\.lm-tab-icon path\.lm-tab-fill\{fill:currentColor!important;stroke:none!important\}/);
});

test('switching map tabs swaps both tab icons between outline and filled', () => {
  const replacements = {};
  const state = { places: 'true', courses: 'false' };
  const favoriteFilter={hidden:false};
  const scroll={dataset:{mapPanel:'places'}};
  const buttons = Object.fromEntries(['places', 'courses'].map(name => [name, {
    setAttribute(key, value) { if (key === 'aria-selected') state[name] = value; },
    querySelector() { return { replaceWith(node) { replacements[name] = node.markup; } }; }
  }]));
  const panels = Object.fromEntries(['places', 'courses'].map(name => [name, { setAttribute() {}, inert: false }]));
  const context = vm.createContext({
    ...icons, panelTab: 'places', liveMap: null, document: { createElement() { return { set innerHTML(markup) { this.content = { firstChild: { markup } }; } }; } },
    $: selector => selector==='#app .lm-drawn-favorites' ? favoriteFilter : selector.includes('.lm-sheet-scroll') ? scroll : selector.startsWith('#lm-tab-') ? buttons[selector.slice(8)] : panels[selector.slice(10)],
    clearSelection() {}, refreshSheetPlaces() {}, syncTabPill() {}, renderCourseRoute() {}, requestAnimationFrame() {}, window: { setTimeout() {} }
  });
  const fn = source.match(/  function switchPanelTab\(next\)\{[\s\S]*?\n  \}/)?.[0];
  assert(fn);
  vm.runInContext(fn, context);
  vm.runInContext("switchPanelTab('courses')", context);
  assert.deepEqual(state, { places: 'false', courses: 'true' });
  assert.equal(scroll.dataset.mapPanel,'courses');
  assert.equal(favoriteFilter.hidden,true,'course tab hides the map favorite filter');
  assert.match(replacements.courses, /is-active/);
  assert.doesNotMatch(replacements.places, /is-active/);
  vm.runInContext("switchPanelTab('places')", context);
  assert.deepEqual(state, { places: 'true', courses: 'false' });
  assert.equal(scroll.dataset.mapPanel,'places');
  assert.equal(favoriteFilter.hidden,false,'place tab restores the map favorite filter');
  assert.match(replacements.places, /is-active/);
  assert.doesNotMatch(replacements.courses, /is-active/);
  const css=fs.readFileSync('design-alignment.css','utf8');
  assert.match(css,/\.lm-drawn-favorites\[hidden\]\{display:none!important\}/);
});
