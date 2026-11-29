const {test} = require('node:test');
const assert = require('node:assert/strict');
const {createTracker} = require('../progress-estimate.js');

test('one in-flight post advances gradually and only a saved result reaches 100%', () => {
  let time = 0;
  const tracker = createTracker(() => time);
  const state = {phase:'running',total:1,processed:0};
  const first = tracker.read(state, 'single:1');
  time = 10000;
  const middle = tracker.read(state, 'single:1');
  time = 120000;
  const late = tracker.read(state, 'single:1');
  assert(first > 0 && first < middle && middle < late && late < 100);
  assert.equal(tracker.read({...state,phase:'done',processed:1}, 'single:1'), 100);
});

test('pause freezes the estimate and resume continues from the same point', () => {
  let time = 0;
  const tracker = createTracker(() => time);
  const state = {phase:'running',total:1,processed:0};
  tracker.read(state, 'single:2');
  time = 20000;
  const paused = tracker.read({...state,phase:'paused'}, 'single:2');
  time = 90000;
  assert.equal(tracker.read({...state,phase:'paused'}, 'single:2'), paused);
  assert.equal(tracker.read(state, 'single:2'), paused);
  time = 100000;
  assert(tracker.read(state, 'single:2') > paused);
});

test('batch progress includes a bounded estimate for the current item', () => {
  let time = 0;
  const tracker = createTracker(() => time);
  const state = {phase:'running',total:4,processed:1};
  const first = tracker.read(state, 'batch:4');
  time = 20000;
  assert(tracker.read(state, 'batch:4') > first);
  assert(tracker.read(state, 'batch:4') < 50);
  const next = tracker.read({...state,processed:2}, 'batch:4');
  assert(next >= 50 && next < 75);
  tracker.read({...state,phase:'done',processed:4}, 'batch:4');
  assert.equal(tracker.read({phase:'running',total:4,processed:0}, 'batch:4'), 1);
});
