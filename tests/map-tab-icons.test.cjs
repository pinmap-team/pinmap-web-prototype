const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('map-live.js', 'utf8');
const declarations = [
  /  const placeTabIcon = active => .*;$/m,
  /  const courseTabIcon = \(\) => .*;$/m
].map(pattern => source.match(pattern)?.[0] || (() => { throw Error('map tab icon declaration missing'); })()).join('\n');
const icons = vm.runInNewContext(`${declarations}\n({placeTabIcon,courseTabIcon})`);

test('selected and unselected map tabs use the original outline icons', () => {
  const place = icons.placeTabIcon(true);
  const course = icons.courseTabIcon();
  assert.match(place, /lm-place-tab-icon is-active/);
  assert.match(course, /lm-course-tab-icon/);
  assert.doesNotMatch(course, /is-active|lm-course-tab-line/);
  assert.doesNotMatch(icons.placeTabIcon(false), /is-active/);
  const css = fs.readFileSync('design-alignment.css', 'utf8');
  assert.match(css, /button\[aria-selected="true"\] svg\.lm-tab-icon\{width:20px!important;height:20px!important;fill:none!important;stroke:currentColor!important/);
  assert.match(css, /svg\.lm-tab-icon path\{fill:none!important;stroke:currentColor!important;stroke-width:1\.7px!important/);
  assert.doesNotMatch(css, /button\[aria-selected="true"\] svg\.lm-tab-icon path\{fill:currentColor!important/);
});

test('switching map tabs updates selection without changing the course outline', () => {
  const replacements = {};
  const state = { places: 'true', courses: 'false' };
  const buttons = Object.fromEntries(['places', 'courses'].map(name => [name, {
    setAttribute(key, value) { if (key === 'aria-selected') state[name] = value; },
    querySelector() { return { replaceWith(node) { replacements[name] = node.markup; } }; }
  }]));
  const panels = Object.fromEntries(['places', 'courses'].map(name => [name, { setAttribute() {}, inert: false }]));
  const context = vm.createContext({
    ...icons, panelTab: 'places', liveMap: null, document: { createElement() { return { set innerHTML(markup) { this.content = { firstChild: { markup } }; } }; } },
    $: selector => selector.includes('.lm-sheet-scroll') ? { dataset: {} } : selector.startsWith('#lm-tab-') ? buttons[selector.slice(8)] : panels[selector.slice(10)],
    clearSelection() {}, syncTabPill() {}, renderCourseRoute() {}, requestAnimationFrame() {}, window: { setTimeout() {} }
  });
  const fn = source.match(/  function switchPanelTab\(next\)\{[\s\S]*?\n  \}/)?.[0];
  assert(fn);
  vm.runInContext(fn, context);
  vm.runInContext("switchPanelTab('courses')", context);
  assert.deepEqual(state, { places: 'false', courses: 'true' });
  assert.equal(replacements.courses, undefined);
  assert.doesNotMatch(replacements.places, /is-active/);
  vm.runInContext("switchPanelTab('places')", context);
  assert.deepEqual(state, { places: 'true', courses: 'false' });
  assert.match(replacements.places, /is-active/);
  assert.equal(replacements.courses, undefined);
});
