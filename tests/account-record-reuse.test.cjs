const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('account-content.js','utf8').split('\nif (PM_ENV.requiresAuth)')[0];
function runtime(){const context={crypto:require('node:crypto').webcrypto,TextEncoder,btoa,Date};vm.runInNewContext(source,context);return context;}
const row={id:'a',user_id:'owner-a',source_url:'https://www.instagram.com/p/Example/',
 cover_data_url:'data:image/jpeg;base64,QUFB',gallery_images:['data:image/jpeg;base64,QUFB','data:image/webp;base64,QkJC'],
 places:[{name:'one',image_data_url:'data:image/webp;base64,QkJC'}],updated_at:'unchanged'};
const plain=value=>JSON.parse(JSON.stringify(value));

test('reordered pages restore all original photos from owned records without retransmission',async()=>{
 const api=runtime(),fresh=await api.pinmapAccountRecordReuse('owner-a');
 const version=await api.pinmapRecordVersion('owner-a',row);
 const first=await fresh.expand({items:[row],versions:[version],next_offset:null});
 assert.deepEqual(plain(first.items),[row]);
 const reuse=await api.pinmapAccountRecordReuse('owner-a',[...fresh.pending.values()]);
 assert.equal(reuse.known,version);
 const restored=await reuse.expand({items:[{$pinmapRecord:version}],versions:[version],next_offset:5});
 assert.deepEqual(plain(restored.items),[row]);assert.equal(restored.next_offset,5);
 const photoChanged={...row,gallery_images:[...row.gallery_images,'data:image/jpeg;base64,Q0ND']};
 const changedVersion=await api.pinmapRecordVersion('owner-a',photoChanged);
 assert.notEqual(changedVersion,version);
 assert.deepEqual(plain((await reuse.expand({items:[photoChanged],versions:[changedVersion]})).items),[photoChanged]);
});

test('different accounts, corrupt cache bytes and missing references cannot reuse saved private data',async()=>{
 const api=runtime(),version=await api.pinmapRecordVersion('owner-a',row);
 const saved={owner:'owner-a',id:'a',version,record:row};
 for(const [owner,cache] of [['owner-b',[saved]],['owner-a',[{...saved,record:{...row,ai_summary:'corrupted'}}]],['owner-a',[]]]){
  const reuse=await api.pinmapAccountRecordReuse(owner,cache);assert.equal(reuse.known,'');
  await assert.rejects(reuse.expand({items:[{$pinmapRecord:version}],versions:[version]}));
 }
 const other=await api.pinmapAccountRecordReuse('owner-b');
 await assert.rejects(other.expand({items:[row],versions:[version]}));
});

function storageFixture(entries=[],failWrite=false){
 const data=new Map(entries.map(entry=>[entry.key,entry]));let closed=0;
 const request=value=>{const req={};queueMicrotask(()=>{req.result=value;req.onsuccess?.();});return req;};
 const db={close(){closed++;},transaction(name,mode){
  const transaction={objectStore:()=>({getAll:()=>request([...data.values()]),
   delete:key=>data.delete(key),put:entry=>data.set(entry.key,entry)})};
  if(mode==='readwrite')queueMicrotask(()=>failWrite?transaction.onabort?.():transaction.oncomplete?.());
  return transaction;
 }};
 return {storage:{open:()=>request(db)},data,get closed(){return closed;}};
}

test('persistent cache survives a new app instance; unavailable storage and write quota do not break posts',async()=>{
 const api=runtime(),version=await api.pinmapRecordVersion('owner-a',row),fixture=storageFixture();
 let cache=await api.pinmapOpenRecordCache('owner-a',fixture.storage);
 await cache.expand({items:[row],versions:[version]});await cache.save();assert.equal(fixture.closed,1);
 cache=await api.pinmapOpenRecordCache('owner-a',fixture.storage);assert.equal(cache.known,version);cache.close();
 for(const storage of [undefined,{open(){throw Error('denied');}},storageFixture([],true).storage]){
  cache=await api.pinmapOpenRecordCache('owner-a',storage);
  assert.deepEqual(plain((await cache.expand({items:[row],versions:[version]})).items),[row]);
  await cache.save();cache.close();
 }
});

test('cache prunes expired rows, caps total bytes, and keeps old server responses compatible',async()=>{
 const api=runtime(),version=await api.pinmapRecordVersion('owner-a',row);
 const entry={key:'owner-a:a',owner:'owner-a',id:'a',version,record:row,savedAt:Date.now()-8*86400000,bytes:100};
 const fixture=storageFixture([entry,{...entry,key:'owner-b:b',owner:'owner-b',savedAt:Date.now(),bytes:101*1024*1024}]);
 const cache=await api.pinmapOpenRecordCache('owner-a',fixture.storage);assert.equal(cache.known,'');
 const old={items:[row],next_offset:null};assert.equal(await cache.expand(old),old);
 await cache.save();assert.equal(fixture.data.size,0);
});

test('account deletion clears only the verified owner cache and prevents an in-flight loader from restoring photos',async()=>{
 const api=runtime(),version=await api.pinmapRecordVersion('owner-a',row);
 const entry={key:'owner-a:a',owner:'owner-a',id:'a',version,record:row,savedAt:Date.now(),bytes:100};
 const other={...entry,key:'owner-b:b',owner:'owner-b',id:'b',record:{...row,id:'b',user_id:'owner-b'}};
 const fixture=storageFixture([entry,other]);
 const loading=await api.pinmapOpenRecordCache('owner-a',fixture.storage);
 await loading.expand({items:[row],versions:[version]});
 assert.equal(await api.pinmapPurgeAccountRecordCache('owner-a',fixture.storage),true);
 assert(!fixture.data.has(entry.key));assert(fixture.data.has(other.key));
 await loading.save();assert(!fixture.data.has(entry.key));assert(fixture.data.has(other.key));
});
test('cache cleanup reports denied storage without inventing deletion success',async()=>{
 const api=runtime();assert.equal(await api.pinmapPurgeAccountRecordCache('owner-a',{open(){throw Error('denied');}}),false);
 assert.equal(await api.pinmapPurgeAccountRecordCache('owner-a',undefined),true);
});
