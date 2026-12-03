const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const detail=fs.readFileSync('detail.js','utf8');
const action=detail.slice(detail.indexOf('actions.dtclassifyretry='),detail.indexOf("document.addEventListener('scroll'"));
const {run}=require('../button-state.js');
function setup(submit){
  const attrs=new Map(),button={disabled:false,getAttribute:k=>attrs.get(k)??null,setAttribute:(k,v)=>attrs.set(k,v),removeAttribute:k=>attrs.delete(k)};
  const messages=[],item={id:7,url:'https://www.instagram.com/p/example/',failed:true};
  const c={actions:{},items:[item],detailId:7,pinmapAnalysisFailure:x=>x.failed?{}:null,document:{querySelector:()=>button},window:{PinmapButton:{run},PinmapSubmitLinks:submit},toast:s=>messages.push(s)};
  vm.runInNewContext(action,c);return {c,button,messages,item};
}
test('classification retry submits the current failed post once while pending',async()=>{
  let resolve;const calls=[];const s=setup(url=>{calls.push(url);return new Promise(r=>resolve=r);});
  const pending=s.c.actions.dtclassifyretry();
  assert.equal(s.button.disabled,true);assert.equal(s.button.getAttribute('aria-busy'),'true');
  await s.c.actions.dtclassifyretry();assert.deepEqual(calls,[s.item.url]);
  resolve();await pending;assert.equal(s.button.disabled,false);assert.equal(s.button.getAttribute('aria-busy'),null);
});
test('classification retry recovers after errors and never retries successful or missing posts',async()=>{
  let calls=0;const s=setup(async()=>{calls++;throw Error('분석 서비스 오류');});
  await s.c.actions.dtclassifyretry();assert.deepEqual(s.messages,['분석 서비스 오류']);assert.equal(s.button.disabled,false);
  s.item.failed=false;await s.c.actions.dtclassifyretry();assert.equal(calls,1);
  s.c.detailId=8;await s.c.actions.dtclassifyretry();assert.equal(calls,1);
});
