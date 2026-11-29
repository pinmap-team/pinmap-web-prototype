const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

const source=fs.readFileSync('map-live.js','utf8');
const summaryCode=source.match(/  function placeSummary\(place,index\) \{[\s\S]*?\n  \}/)?.[0];
const clickCode=source.match(/  document\.addEventListener\('click',event => \{[\s\S]*?\n  \}\);/)?.[0];
assert(summaryCode&&clickCode,'map summary and click handlers exist');

test('a summary toggle expands its own place without selecting the map badge and keeps the state',()=>{
  const expandedSummaryKeys=new Set();
  const summary={classList:{toggle(name,on){summary.expanded=on;}},expanded:false};
  const attrs={'aria-controls':'lm-place-summary-0','aria-expanded':'false'};
  const button={dataset:{lm:'toggle-summary',placeKey:'place-1'},getAttribute(name){return attrs[name];},setAttribute(name,value){attrs[name]=value;},textContent:'더보기'};
  let click,selected=false;
  const context=vm.createContext({
    expandedSummaryKeys,
    placeKey:place=>place.placeId,
    safe:value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;'),
    document:{getElementById:id=>id==='lm-place-summary-0'?summary:null,addEventListener(type,handler){if(type==='click')click=handler;}},
    expandPlace(){selected=true;}
  });
  vm.runInContext(`${summaryCode}\n${clickCode}\nthis.placeSummary=placeSummary`,context);
  const place={placeId:'place-1',description:'첫째 줄과 긴 요약'};
  const markup=context.placeSummary(place,0);
  assert.match(markup,/aria-expanded="false" hidden>더보기/);
  click({target:{closest(selector){return selector==='[data-lm]'?button:null;}}});
  assert.equal(summary.expanded,true);
  assert.equal(button.textContent,'접기');
  assert.equal(attrs['aria-expanded'],'true');
  assert.equal(selected,false);
  assert.match(context.placeSummary(place,0),/is-expanded/);
  click({target:{closest(selector){return selector==='[data-lm]'?button:null;}}});
  assert.equal(summary.expanded,false);
  assert.equal(button.textContent,'더보기');
  assert.equal(expandedSummaryKeys.size,0);
});
