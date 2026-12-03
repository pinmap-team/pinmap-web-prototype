const {test}=require('node:test');
const assert=require('node:assert/strict');
const {normalize,change}=require('../account-folders.js');
const records=[{id:1,backendId:'a',savedAt:'2026-01-01',memo:'keep'},{id:2,backendId:'b'}];
test('folder membership survives serialized metadata and uses stable database IDs',()=>{
  let state=change(null,{type:'create',name:'주말'},records);
  state=change(state,{type:'assign',name:'주말',ids:[1]},records);
  const restored=normalize(JSON.parse(JSON.stringify(state)));
  assert.equal(restored.assignments.a,'주말');assert.equal(restored.assignments.b,undefined);
  const changedLocalIds=records.map(x=>({...x,id:x.id+100}));
  state=change(restored,{type:'assign',name:'주말',ids:[102]},changedLocalIds);
  assert.equal(state.assignments.a,undefined);assert.equal(state.assignments.b,'주말');
});
test('removing a folder never deletes records or their saved times and notes',()=>{
  const before=JSON.stringify(records);
  const state=change({names:['주말'],assignments:{a:'주말'}},{type:'remove',name:'주말'},records);
  assert.deepEqual(state.names,[]);assert.deepEqual(Object.keys(state.assignments),[]);
  assert.equal(JSON.stringify(records),before);
});
test('renaming a folder keeps assignments and record data',()=>{
  const before=JSON.stringify(records);
  const state=change({names:['주말','카페'],assignments:{a:'주말',b:'카페'}},{type:'rename',name:'주말',nextName:'새 폴더'},records);
  assert.deepEqual(state.names,['새 폴더','카페']);
  assert.equal(state.assignments.a,'새 폴더');
  assert.equal(state.assignments.b,'카페');
  assert.equal(JSON.stringify(records),before);
  assert.throws(()=>change(state,{type:'rename',name:'새 폴더',nextName:'카페'},records),/이미/);
});
test('invalid metadata cannot create phantom folders or inherit another account state',()=>{
  assert.equal(normalize(null).names.length,0);
  assert.equal(Object.keys(normalize({names:['실제'],assignments:{a:'없는 폴더'}}).assignments).length,0);
  assert.throws(()=>change({names:['실제']},{type:'create',name:'실제'},records),/이미/);
  assert.throws(()=>change(null,{type:'create',name:'a'.repeat(21)},records),/20/);
  assert.throws(()=>change(null,{type:'assign',name:'다른 계정'},records),/찾지/);
});

test('creating an account folder preserves the list, filters and scroll without opening detail',async()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const source=fs.readFileSync('account-content.js','utf8');
 const action=source.match(/  actions.newfolder=async\(\)=>\{[\s\S]*?\n  \};/)[0];
 const helper=fs.readFileSync('collection.js','utf8').match(/function cfRefreshFolderList\(\)\{[\s\S]*?\n\}/)[0];
 let renderCount=0,saved=[],scrolls=[],fail=false,navigateDuringSave=false;
 const ctx={actions:{},page:'library',detailId:null,collection:null,filter:'전체',query:'',cfCustom:()=>[],cfDefaultFolderName:()=> '새 폴더',document:{querySelector:()=>({})},PinmapButton:{run:(_button,fn)=>fn()},saveFolder:async op=>{if(fail)throw Error('save failed');saved.push(op);if(navigateDuringSave)ctx.page='my';},render(){renderCount++;},toast(){},window:{scrollY:420,scrollTo:(x,y)=>scrolls.push([x,y])}};
 vm.createContext(ctx);vm.runInContext(helper+'\n'+action,ctx);
 await ctx.actions.newfolder();
 assert.equal(saved.length,1);assert.equal(saved[0].type,'create');assert.equal(saved[0].name,'새 폴더');
 assert.equal(ctx.page,'library');assert.equal(ctx.collection,null);assert.equal(ctx.filter,'전체');assert.equal(ctx.query,'');assert.equal(renderCount,1);assert.deepEqual(scrolls,[[0,420]]);
 fail=true;await ctx.actions.newfolder();assert.equal(renderCount,1);assert.equal(ctx.collection,null);
 fail=false;navigateDuringSave=true;await ctx.actions.newfolder();assert.equal(ctx.page,'my');assert.equal(renderCount,1);
});
