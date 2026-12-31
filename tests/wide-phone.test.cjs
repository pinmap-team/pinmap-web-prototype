const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

test('app screens are not capped below the widest phones',()=>{
  for(const file of ['map-live.css','integration.css']){
    const css=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
    const caps=[...css.matchAll(/max-width:\s*(?:min\(100%,\s*)?(\d+)px/g)].map(m=>Number(m[1]));
    assert.ok(!caps.includes(402),file+' still caps a screen at 402px');
  }
  assert.match(fs.readFileSync(path.join(__dirname,'..','map-live.css'),'utf8'),/\.live-map \{\s*width:100%!important; max-width:480px!important;/);
});
