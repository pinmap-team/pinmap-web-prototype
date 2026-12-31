const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=name=>fs.readFileSync(name,'utf8');
const ok={agreed:true,version:1,provider:'openai',at:'2026-12-31T00:00:00Z'};
function host(record,{answer,saveFails=false}={}){
 let metadata={pinmap_ai_consent:record},owner='user-a',shown=0,writes=[];const listeners={};
 const user=()=>({id:owner,user_metadata:structuredClone(metadata)});
 const client={auth:{getUser:async()=>({data:{user:user()}}),updateUser:async({data})=>{if(saveFails)return {error:Error('offline')};writes.push(data);metadata={...metadata,...data};return {data:{user:user()}};}}};
 // A small stand-in for <dialog>: showModal answers with the button the test chose.
 const document={createElement(){const on={},error={hidden:true,textContent:''},nodes={'.aic-main':{hidden:false},'.aic-legal':{hidden:true},'.aic-error':error,'#aic-title':{focus(){}}};
  return {error,setAttribute(){},querySelector:s=>nodes[s],querySelectorAll:()=>[],addEventListener:(name,fn)=>{on[name]=fn;},remove(){},close(){on.close();},
   showModal(){shown++;const press=action=>on.click({target:{closest:()=>({dataset:{aic:action}})}});
    setImmediate(async()=>{await press(answer);if(saveFails){await new Promise(r=>setTimeout(r,5));context.shownError=error.textContent;await press('close');}});}};},body:{append(){}}};
 const window={addEventListener:(name,fn)=>{(listeners[name]||=[]).push(fn);},removeEventListener(){},PinmapAccountContent:{userId:()=>owner}};
 const context={window,document,actions:{},icon:()=>'',PinmapAuth:{ready:async()=>client},toast(){},page:'home',render(){},setTimeout,Intl,Date};
 vm.runInNewContext(read('ai-consent.js'),context);
 return {api:window.PinmapAiConsent,context,writes,shown:()=>shown,metadata:()=>metadata,switchTo:id=>{owner=id;metadata={};},setRecord:value=>{metadata={pinmap_ai_consent:value};}};
}
test('a new or existing account is asked once, and the answer is stored with its recipient, version and time',async()=>{
 const app=host(undefined,{answer:'agree'});
 assert.deepEqual(await Promise.all([app.api.request(),app.api.request()]),[true,true]);
 assert.equal(app.shown(),1);assert.equal(await app.api.request(),true);assert.equal(app.shown(),1);
 const saved=app.metadata().pinmap_ai_consent;
 assert.equal(saved.agreed,true);assert.equal(saved.version,1);assert.equal(saved.provider,'openai');assert(Number.isFinite(Date.parse(saved.at)));
});
test('declining stores nothing, blocks the save and asks again next time',async()=>{
 const app=host(undefined,{answer:'close'});
 assert.equal(await app.api.request(),false);assert.equal(app.writes.length,0);
 await assert.rejects(app.api.requireForSave(),/동의하지 않아 저장하지 않았어요/);assert.equal(app.shown(),2);
});
test('a consent that could not be stored never counts as agreement',async()=>{
 const app=host(undefined,{answer:'agree',saveFails:true});
 assert.equal(await app.api.request(),false);assert.equal(app.api.granted(),false);assert.match(app.context.shownError,/아무것도 보내지 않았어요/);
});
test('a stored consent needs no dialog; an outdated, withdrawn or other-provider record does',async()=>{
 const app=host(ok);assert.equal(await app.api.request(),true);assert.equal(app.shown(),0);
 for(const record of [{...ok,version:0},{...ok,agreed:false},{...ok,provider:'google-gemini'}]){const other=host(record,{answer:'close'});assert.equal(await other.api.request(),false);assert.equal(other.shown(),1);}
});
test('consent never carries over to another account, and a server refusal asks again',async()=>{
 const app=host(ok,{answer:'close'});await app.api.request();assert.equal(app.api.granted(),true);
 app.switchTo('user-b');assert.equal(app.api.granted(),false);assert.equal(await app.api.request(),false);
 const revoked=host(ok,{answer:'close'});await revoked.api.request();revoked.setRecord({...ok,agreed:false});revoked.api.reset();
 assert.equal(await revoked.api.request(),false);
});
test('withdrawing from settings stores the refusal',async()=>{
 const app=host(ok,{answer:'withdraw'});await app.api.request();app.context.actions.aiconsent();await new Promise(r=>setTimeout(r,20));
 assert.equal(app.metadata().pinmap_ai_consent.agreed,false);assert.equal(app.api.granted(),false);
});
test('every client entry that sends content to AI waits for consent before its request',()=>{
 const account=read('account-content.js');
 for(const [start,send] of [['window.PinmapCaptureSave = async','capture_image:image'],['async function importZipLink',"accountRequest('POST', {url"],['async function submitLinks','url:entered[0]']]){
  const block=account.slice(account.indexOf(start)),gate=block.indexOf('await window.PinmapAiConsent.requireForSave()');
  assert(gate>0&&gate<block.indexOf(send),start);
 }
 // These are the only requests that reach the AI routes. A new one must be gated above.
 assert.equal((account.match(/accountRequest\('POST', \{(?:url|capture_image)/g)||[]).length,3);
 const zip=read('add-choice.js');assert(zip.indexOf('requireForSave()')<zip.indexOf('PinmapZipImport.start(parsed.urls')&&zip.includes('requireForSave()'));
 assert(read('app.html').indexOf('ai-consent.js')<read('app.html').indexOf('account-content.js'));
});
test('the dialog and the privacy page describe the same recipient and withdrawal path',()=>{
 const dialog=read('ai-consent.js'),privacy=read('privacy.html');
 assert.match(dialog,/아래 내용을 OpenAI에 보내요/);assert.match(dialog,/음성 파일을 보내요/);assert.doesNotMatch(dialog,/Gemini|Google/);
 assert.match(privacy,/OpenAI API로 보내기 전에 동의를 받습니다/);assert.match(privacy,/음성 파일/);assert.match(privacy,/마이 → 설정 → AI 분석 동의/);
});
