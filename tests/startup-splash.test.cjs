const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('startup-splash.js','utf8');
function launch({auth=false,framed=false,storageBlocked=false,storage=new Map(),now=10000}={}) {
  let time=now,nextId=0,inspect,removed=false,appended=0,observing=false;
  const timers=new Map(),events={};
  const guarded={inert:false,getAttribute:()=>guarded.busy};guarded.busy='true';
  const surface={append:()=>appended++,querySelector:()=>guarded};
  const window={addEventListener:(name,fn)=>events[name]=fn,removeEventListener:name=>delete events[name]};
  window.self=window;window.top=framed?{}:window;
  const context={window,Date:{now:()=>time},sessionStorage:{
    getItem:key=>{if(storageBlocked)throw Error();return storage.get(key)||null;},
    setItem:(key,value)=>{if(storageBlocked)throw Error();storage.set(key,value);},
    removeItem:key=>{if(storageBlocked)throw Error();storage.delete(key);}},
    document:{querySelector:()=>surface,getElementById:id=>id==='auth-main'&&auth?guarded:null,
      body:surface,createElement:()=>({setAttribute(){},remove:()=>removed=true})},
    MutationObserver:class{constructor(fn){inspect=fn;}observe(){observing=true;}disconnect(){observing=false;}},
    setTimeout:(fn,ms)=>{const id=++nextId;timers.set(id,{fn,at:time+ms});return id;},
    clearTimeout:id=>timers.delete(id)};
  vm.runInNewContext(source,context);
  function advance(ms){time+=ms;for(const [id,timer] of [...timers])if(timer.at<=time){timers.delete(id);timer.fn();}}
  return {window,events,storage,guarded,advance,get removed(){return removed;},get appended(){return appended;},get observing(){return observing;},readyAuth(){guarded.busy='false';inspect();}};
}
test('ready account waits only for the short launch frame, then restores access',()=>{
  const s=launch();assert.equal(s.appended,1);assert.equal(s.guarded.inert,true);
  s.window.PinmapStartupSplash.ready();s.window.PinmapStartupSplash.ready();
  s.advance(899);assert.equal(s.removed,false);s.advance(1);
  assert.equal(s.removed,true);assert.equal(s.guarded.inert,false);
  assert.equal(s.storage.get('pinmap.startup.shown.v1'),'1');
  assert.equal(s.storage.has('pinmap.startup.handoff.v1'),false);
});
test('slow or failed boot always releases the screen after five seconds',()=>{
  const s=launch({auth:true,storageBlocked:true});
  s.advance(4999);assert.equal(s.removed,false);s.advance(1);
  assert.equal(s.removed,true);assert.equal(s.observing,false);assert.equal(s.guarded.inert,false);
});
test('auth render signals readiness independently from large image/map downloads',()=>{
  const s=launch({auth:true});s.advance(1200);s.readyAuth();s.advance(0);
  assert.equal(s.removed,true);assert.equal(s.observing,false);
});
test('root to auth redirect carries elapsed time rather than showing a second delay',()=>{
  const root=launch();root.advance(600);root.events.pagehide();
  const auth=launch({auth:true,storage:root.storage,now:10600});auth.readyAuth();
  auth.advance(299);assert.equal(auth.removed,false);auth.advance(1);assert.equal(auth.removed,true);
});
test('inner iframe never draws a duplicate splash and back-cache restores without an overlay',()=>{
  const inner=launch({framed:true});assert.equal(inner.appended,0);
  const s=launch();s.events.pageshow({persisted:true});assert.equal(s.removed,true);assert.equal(s.guarded.inert,false);
});

test('a completed launch is never repeated after login, refresh or another app document',()=>{
  const login=launch({auth:true});login.readyAuth();login.advance(900);
  const app=launch({storage:login.storage,now:50000});assert.equal(app.appended,0);
  const refreshed=launch({auth:true,storage:login.storage,now:100000});assert.equal(refreshed.appended,0);
  const newSession=launch({now:100000});assert.equal(newSession.appended,1);
});
test('fast successful login marks launch complete before navigating to the app',()=>{
  const login=launch({auth:true});login.window.PinmapStartupSplash.complete();login.events.pagehide();
  const app=launch({storage:login.storage,now:10100});assert.equal(app.appended,0);
});
