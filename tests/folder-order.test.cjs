const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync(require('node:path').join(__dirname,'../collection.js'),'utf8');
test('folder separator follows the first visible edge, including photos and width changes',()=>{
 let callback,activeGrid,blank;
 const edge=top=>({getBoundingClientRect:()=>({top})});
 const tile=(offsetTop,edges)=>({offsetTop,querySelectorAll:()=>edges});
 const first=tile(100,[edge(143)]),second=tile(100,[edge(143)]),later=tile(260,[edge(260)]);
 const grid={isConnected:true,firstElementChild:first,children:[first,second,later],getBoundingClientRect:()=>({top:100}),style:{setProperty:(_key,value)=>blank=value}};
 activeGrid=grid;
 const context=vm.createContext({window:{},document:{querySelector:()=>activeGrid},ResizeObserver:class{constructor(fn){callback=fn;}observe(){}disconnect(){}}});
 vm.runInContext(source.slice(source.indexOf('let cfDividerGrid='),source.indexOf('const CF_ALL_FOLDER =')),context);
 context.window.PinmapCollectionLayout();assert.equal(blank,'43px');
 second.querySelectorAll=()=>[edge(143),edge(111)];callback();assert.equal(blank,'11px');
 first.querySelectorAll=()=>[edge(151)];second.querySelectorAll=()=>[edge(151)];callback();assert.equal(blank,'51px');
 activeGrid=null;assert.doesNotThrow(()=>context.window.PinmapCollectionLayout());
});
test('new folder names advance past existing default names',()=>{
 const ctx={settings:{customFolders:['새 폴더']},COLLECTIONS:[],items:[],cfCategories:()=>[],collectionNames:()=>[],cfCustom:()=>ctx.settings.customFolders};
 vm.createContext(ctx);
 const start=source.indexOf('const cfDefaultFolderName ='),end=source.indexOf('/* 상단 고정 폴더:',start);
 vm.runInContext(source.slice(start,end)+'\nthis.nextName=cfDefaultFolderName;',ctx);
 assert.equal(ctx.nextName(),'새 폴더 2');
 ctx.settings.customFolders.push('새 폴더 2');
 assert.equal(ctx.nextName(),'새 폴더 3');
});
function setup(mode){
 const ctx={settings:{folderSort:mode},cfCustom:()=>['나','가'],CF_ALL:[{id:'다'}],items:[{collection:'나',folder:'다',stamp:9},{collection:'가',folder:'다',stamp:3}],savedTimestamp:x=>x.stamp,folderOf:x=>x.folder};
 vm.createContext(ctx);vm.runInContext(source.slice(source.indexOf('const CF_FOLDER_SORTS='),source.indexOf('function cfFolderToolbar(')),ctx);return ctx;
}
const folders=[{id:'나',title:'나',attr:'custom'},{id:'가',title:'가',attr:'custom'},{id:'다',title:'다'}];
test('legacy creation-order settings fall back to the current saved-time order',()=>{
 assert.deepEqual(Array.from(setup('new').cfOrderFolders(folders),x=>x.id),['나','다','가']);
 assert.deepEqual(Array.from(setup('old').cfOrderFolders(folders),x=>x.id),['나','다','가']);
});
test('folder names sort in both directions without changing source data',()=>{
 const before=JSON.stringify(folders);
 assert.deepEqual(Array.from(setup('name').cfOrderFolders(folders),x=>x.id),['가','나','다']);
 assert.deepEqual(Array.from(setup('name-desc').cfOrderFolders(folders),x=>x.id),['다','나','가']);
 assert.equal(JSON.stringify(folders),before);
});
test('recently saved ordering derives from content timestamps',()=>{
 assert.deepEqual(Array.from(setup('saved').cfOrderFolders(folders),x=>x.id),['나','다','가']);
 const oldest=setup('oldest');oldest.items=[{collection:'나',stamp:9},{collection:'가',stamp:3},{folder:'다',stamp:6}];
 assert.deepEqual(Array.from(oldest.cfOrderFolders(folders),x=>x.id),['가','다','나']);
 oldest.items=[{collection:'나',stamp:9},{folder:'다',stamp:6}];
 assert.deepEqual(Array.from(oldest.cfOrderFolders(folders),x=>x.id),['다','나','가']);
});
test('folder content counts sort in both directions, breaking ties by latest save',()=>{
 const counted=[{...folders[0],count:2},{...folders[1],count:1},{...folders[2],count:2}];
 const before=JSON.stringify(counted);
 const records=[{collection:'나',folder:'가',stamp:9},{collection:'나',folder:'가',stamp:5},{collection:'가',folder:'가',stamp:3},{collection:'',folder:'다',stamp:10},{collection:'',folder:'다',stamp:4}];
 const descending=setup('count-desc');descending.items=records;
 const ascending=setup('count-asc');ascending.items=records;
 assert.deepEqual(Array.from(descending.cfOrderFolders(counted),x=>x.id),['다','나','가']);
 assert.deepEqual(Array.from(ascending.cfOrderFolders(counted),x=>x.id),['가','다','나']);
 assert.equal(JSON.stringify(counted),before);
});
test('custom folder deletion retains content, memo and saved time',()=>{
 const items=[{id:1,collection:'나',memo:'메모',savedAt:'2026-11-01'},{id:2,collection:'가',memo:'유지'}];
 const ctx={actions:{},cfFolderToDelete:'나',settings:{customFolders:['나','가']},items,COLLECTIONS:[['나'],['가']],cfCustom:()=>ctx.settings.customFolders,afterChange(){},$:()=>({close(){}}),render(){},window:{scrollTo(){}},toast(){}};
 vm.createContext(ctx);const a=source.indexOf('actions.cfdelfolderok = () => {'),b=source.indexOf('\n};',a)+3;vm.runInContext(source.slice(a,b),ctx);ctx.actions.cfdelfolderok();
 assert.deepEqual(Array.from(ctx.settings.customFolders),['가']);assert.equal(items.length,2);assert.equal(items[0].collection,'');assert.equal(items[0].memo,'메모');assert.equal(items[0].savedAt,'2026-11-01');assert.equal(items[1].collection,'가');
});
test('AI folders stay above manually added folders, with a divider before more is needed',()=>{
 const ctx={
  items:[{collection:'내 폴더'}],collection:null,
  cfQ:()=>'',cfOpenTitle:()=>'',cfMatches:()=>[{collection:'내 폴더'}],
  cfCustom:()=>['내 폴더'],cfThumbs:()=>[],cfOrderFolders:folders=>folders,
  cfFolderData:()=>[{id:'고정',title:'고정'},{id:'일반',title:'일반'}],
  cfPinned:()=>['k:고정','c:내 폴더'],cfFolderKey:folder=>(folder.attr?'c:':'k:')+folder.id,
  CF_ALL_FOLDER:{id:'전체 저장',title:'전체'},CF_EDGE:'',esc:value=>value,icon:()=>'',
  CollectionFolder:folder=>`<folder data-id="${folder.id}"></folder>`,cfFolderToolbar:()=>'',cfAiExpanded:false
 };
 vm.createContext(ctx);
 const start=source.indexOf('const accountResultCards = function(){');
 const end=source.indexOf('resultCards = function(){',start);
 vm.runInContext(source.slice(start,end)+'\nthis.build=accountResultCards;',ctx);
 const order=[...ctx.build().matchAll(/<folder data-id="([^"]+)"><\/folder>/g)].map(match=>match[1]);
 assert.deepEqual(order,['전체 저장','고정','일반','내 폴더']);
 assert.equal((ctx.build().match(/class="cf-folder-divider"/g)||[]).length,1);
 // 새 폴더 타일은 구분선 아래 '직접 분류' 묶음의 첫 자리에 있다.
 const first=ctx.build(),add=first.indexOf('data-action="newfolder"');
 assert.ok(first.indexOf('cf-folder-divider')<add&&add<first.indexOf('data-id="내 폴더"'));
 ctx.cfFolderData=()=>[{id:'고정',title:'고정'},{id:'일반',title:'일반'},{id:'세 번째',title:'세 번째'}];
 const four=ctx.build();
 assert.equal((four.match(/class="cf-folder-divider"/g)||[]).length,1);
 assert.ok(four.indexOf('data-id="세 번째"')<four.indexOf('cf-folder-divider'));
 assert.ok(four.indexOf('cf-folder-divider')<four.indexOf('data-action="newfolder"'));
 ctx.cfFolderData=()=>[];
 assert.equal((ctx.build().match(/class="cf-folder-divider"/g)||[]).length,1);
});
test('AI collection grid shows four rows until expanded, then keeps manual folders below',()=>{
 const ctx={
  items:[],collection:null,cfQ:()=>'',cfOpenTitle:()=>'',cfMatches:()=>[],
  cfCustom:()=>['개인'],cfThumbs:()=>[],cfOrderFolders:folders=>folders,
  cfFolderData:()=>Array.from({length:8},(_,i)=>({id:`AI ${i+1}`,title:`AI ${i+1}`})),
  cfPinned:()=>[],cfFolderKey:folder=>(folder.attr?'c:':'k:')+folder.id,
  CF_ALL_FOLDER:{id:'전체 저장',title:'전체'},CF_EDGE:'',esc:value=>value,icon:()=>'',
  CollectionFolder:folder=>`<folder data-id="${folder.id}"></folder>`,cfFolderToolbar:()=>'',cfAiExpanded:false
 };
 vm.createContext(ctx);
 const start=source.indexOf('const accountResultCards = function(){');
 const end=source.indexOf('resultCards = function(){',start);
 vm.runInContext(source.slice(start,end)+'\nthis.build=accountResultCards;',ctx);
 let html=ctx.build();
 assert.equal((html.split('id="cf-ai-grid">')[1].split('</div>')[0].match(/<folder /g)||[]).length,8);
 assert.match(html,/컬렉션 더보기/);
 assert.match(html,/cf-folder-divider/);
 assert.ok(html.indexOf('data-action="newfolder"')<html.indexOf('data-id="개인"'));
 ctx.cfAiExpanded=true;html=ctx.build();
 assert.equal((html.split('id="cf-ai-grid">')[1].split('</div>')[0].match(/<folder /g)||[]).length,9);
 assert.match(html,/aria-expanded="true">접기/);
 ctx.cfFolderData=()=>Array.from({length:6},(_,i)=>({id:`AI ${i+1}`,title:`AI ${i+1}`}));
 html=ctx.build();
 assert.equal((html.split('id="cf-ai-grid">')[1].split('</div>')[0].match(/<folder /g)||[]).length,7);
 assert.doesNotMatch(html,/컬렉션 더보기/);
 assert.match(html,/cf-folder-divider/);
});
