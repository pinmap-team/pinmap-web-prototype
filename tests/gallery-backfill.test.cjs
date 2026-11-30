const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync('account-content.js','utf8');
const section=source.slice(source.indexOf('  const galleryAttempts ='),source.indexOf('  function clearAccount()'));
const photo='data:image/jpeg;base64,QUFB';
function setup(){
 let resolve,count=0;
 const item={id:1,backendId:'saved-id',url:'https://www.instagram.com/p/Example123/',photos:[],memo:'my memo',favorite:true,savedAt:'2026-01-01'};
 const context={window:{},currentUserId:'a',items:[item],detailId:1,render(){},AbortSignal,pinmapAccountGallery:value=>value,accountRequest:()=>{count++;return new Promise(r=>resolve=r);}};
 vm.runInNewContext(section,context);
 return {context,item,get count(){return count;},finish:()=>resolve({gallery_images:[photo]})};
}
test('opening an old post requests images once and preserves user data',async()=>{
 const s=setup();const pending=s.context.window.PinmapEnsurePostGallery(s.item);
 await s.context.window.PinmapEnsurePostGallery(s.item);assert.equal(s.count,1);assert.equal(s.item.galleryLoading,true);
 s.finish();await pending;assert.deepEqual(s.item.photos,[photo]);assert.equal(s.item.galleryLoading,false);
 assert.equal(s.item.memo,'my memo');assert.equal(s.item.favorite,true);assert.equal(s.item.savedAt,'2026-01-01');
});
test('a late gallery response cannot change the next account',async()=>{
 const s=setup();const pending=s.context.window.PinmapEnsurePostGallery(s.item);
 const other={...s.item,photos:[]};s.context.currentUserId='b';s.context.items=[other];
 s.finish();await pending;assert.equal(other.photos.length,0);
});
