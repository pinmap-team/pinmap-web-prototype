const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const context={};vm.runInNewContext(fs.readFileSync('account-content.js','utf8').split('\nif (PM_ENV.requiresAuth)')[0],context);
test('a transient saved-list read retries once and succeeds',async()=>{
 let calls=0;const result=await context.pinmapAccountFetch('/api/content-save',{method:'GET'},()=>true,async()=>Response.json({}, {status:++calls===1?503:200}));
 assert.equal(calls,2);assert.equal(result.status,200);
});
test('mutations and persistent read failures cannot loop or duplicate writes',async()=>{
 let writes=0;await assert.rejects(context.pinmapAccountFetch('/api/content-save',{method:'POST'},()=>true,async()=>{writes++;throw Error('network');}));assert.equal(writes,1);
 let reads=0;const result=await context.pinmapAccountFetch('/api/content-save',{method:'GET'},()=>true,async()=>{reads++;return Response.json({}, {status:503});});assert.equal(reads,2);assert.equal(result.status,503);
});
test('an account change prevents the retry from requesting another account context',async()=>{
 let active=true,calls=0;await assert.rejects(context.pinmapAccountFetch('/api/content-save',{method:'GET'},()=>active,async()=>{calls++;active=false;return Response.json({}, {status:503});}),/계정이 변경/);assert.equal(calls,1);
});
