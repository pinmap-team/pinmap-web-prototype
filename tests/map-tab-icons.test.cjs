const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('map-live.js', 'utf8');
const declarations = [
  /  const placeTabIcon = active => .*;$/m,
  /  const courseTabIcon = \(\) => .*;$/m,
  /  const filledCourseTabIcon = \(\) => .*;$/m,
  /  const tabCourseIcon = active => .*;$/m
].map(pattern => source.match(pattern)?.[0] || (() => { throw Error('map tab icon declaration missing'); })()).join('\n');
const icons = vm.runInNewContext(`${declarations}\n({placeTabIcon,tabCourseIcon})`);

test('selected map tabs use filled icons and unselected tabs keep outlines', () => {
  const place = icons.placeTabIcon(true);
  const course = icons.tabCourseIcon(true);
  assert.match(place, /lm-place-tab-icon is-active/);
  assert.match(course, /lm-course-tab-icon is-active/);
  assert.notEqual(course, icons.tabCourseIcon(false));
  assert.doesNotMatch(icons.placeTabIcon(false), /is-active/);
  assert.doesNotMatch(icons.tabCourseIcon(false), /is-active/);
  const css = fs.readFileSync('design-alignment.css', 'utf8');
  assert.match(css, /button\[aria-selected="true"\] svg\.lm-tab-icon path\{fill:currentColor!important;stroke:currentColor!important;stroke-width:1\.7px!important\}/);
  assert.match(css, /svg\.lm-place-tab-icon path\{fill-rule:evenodd!important\}/);
  assert.match(course, /class="lm-course-tab-line"/);
  assert.match(css, /svg\.lm-course-tab-icon \.lm-course-tab-line\{fill:none!important;stroke:#fff!important/);
});

test('switching map tabs updates both icon variants', () => {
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
    syncTabPill() {}, renderCourseRoute() {}, requestAnimationFrame() {}, window: { setTimeout() {} }
  });
  const fn = source.match(/  function switchPanelTab\(next\)\{[\s\S]*?\n  \}/)?.[0];
  assert(fn);
  vm.runInContext(fn, context);
  vm.runInContext("switchPanelTab('courses')", context);
  assert.deepEqual(state, { places: 'false', courses: 'true' });
  assert.match(replacements.courses, /is-active/);
  assert.doesNotMatch(replacements.places, /is-active/);
  vm.runInContext("switchPanelTab('places')", context);
  assert.deepEqual(state, { places: 'true', courses: 'false' });
  assert.match(replacements.places, /is-active/);
  assert.doesNotMatch(replacements.courses, /is-active/);
});
