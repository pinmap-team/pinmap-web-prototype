const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../home.js'),'utf8');
const Categories=require('../categories.js');
function setup(items=[],preferences=[]){
  const context=vm.createContext({items,preferences,PinmapCategories:Categories,
    window:{PinmapAccountState:{userId:'account-a'}},esc:String,icon:()=>'',libThumb:()=>'',
    pickPos:5,pickDrag:{active:true},pickInterestKey:null});
  vm.runInContext(source.slice(source.indexOf('function homeInterestIds()'),source.indexOf('// Reuse the banner')),context);
  vm.runInContext(source.slice(source.indexOf('function syncPickInterests()'),source.indexOf('const PICK',source.indexOf('function syncPickInterests()'))),context);
  return context;
}
test('home matches primary categories and canonical secondary keywords, ranked by interests then actual save date',()=>{
  const items=[
    {id:1,category:'cafe',savedAt:'2026-12-03'},
    {id:2,category:'tech',keywords:['디지털','여행','여행'],savedAt:'2026-11-01'},
    {id:3,category:'travel',savedAt:'2026-12-01'},
    {id:4,category:'food',savedAt:'2026-12-02'},
  ];
  const c=setup(items,['여행','travel']);
  assert.deepEqual([...c.homePicks()].map(p=>p.x.id),[3,2,1,4]);
  assert.deepEqual([...c.homeInterestMatches(items[1])],['travel']);
  c.preferences=['tech','travel'];
  assert.deepEqual([...c.homePicks()].map(p=>p.x.id),[2,3,1,4]);
  assert.deepEqual(items.map(p=>p.id),[1,2,3,4],'ranking never mutates the saved account list');
  assert.match(c.pickCard({x:items[1]},0),/관심사 기반 추천/);
  assert.doesNotMatch(c.pickCard({x:items[0]},0),/관심사 기반 추천/);
});
test('no interests and no matches fall back to recent saves; updates do not become new saves',()=>{
  const c=setup([{id:1,category:'cafe',savedAt:'2026-11-01',updatedAt:'2026-12-03'},
    {id:2,category:'tech',savedAt:'2026-12-01'},
    {id:3,category:'food',savedAt:'invalid'}]);
  assert.deepEqual([...c.homePicks()].map(p=>p.x.id),[2,1,3]);
  c.preferences=['pets'];
  assert.deepEqual([...c.homePicks()].map(p=>p.x.id),[2,1,3]);
  c.items=Array.from({length:12},(_,id)=>({id,category:'tech'}));
  assert.equal(c.homePicks().length,8);
  c.items=[];assert.equal(c.homePicks().length,0);
});
test('failed analysis and incidental words in descriptions never receive an interest recommendation badge',()=>{
  const c=setup([],['travel']);
  assert.equal(c.homeInterestMatches({category:'other',desc:'여행과 관련이 없는 내용'}).length,0);
  assert.equal(c.homeInterestMatches({category:'travel',status:'collection_failed'}).length,0);
  assert.equal(c.homeInterestMatches({category:'travel',status:'extractor_timeout'}).length,0);
});
test('changing interests or account starts on the newly ranked first card; ordinary renders preserve position',()=>{
  const c=setup([],['cafe']);
  c.syncPickInterests();assert.equal(c.pickPos,0);assert.equal(c.pickDrag,null);
  c.pickPos=5;c.syncPickInterests();assert.equal(c.pickPos,5);
  c.preferences=['tech'];c.syncPickInterests();assert.equal(c.pickPos,0);
  c.preferences=['travel','tech'];c.syncPickInterests();c.pickPos=3;
  c.preferences=['tech','travel'];c.syncPickInterests();assert.equal(c.pickPos,3,'selection order is not a preference change');
  c.window.PinmapAccountState.userId='account-b';c.syncPickInterests();assert.equal(c.pickPos,0);
});
