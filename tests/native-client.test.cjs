const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('native-client.js','utf8');
function nativeContext(options={}){
 const posts=[],listeners=new Map(),opened=[];
 const context={location:{origin:'https://pinmap.test',pathname:'/app.html'},navigator:{},setTimeout,clearTimeout,URL,URLSearchParams,Number,
  document:{readyState:'complete',documentElement:{classList:{add(){}},dataset:{theme:'light'}},head:{append(){}},createElement:()=>({}),addEventListener:(name,fn)=>listeners.set(name,fn),querySelector:()=>null,querySelectorAll:()=>[]}};
 context.window={ReactNativeWebView:{postMessage:raw=>posts.push(JSON.parse(raw))},addEventListener:(name,fn)=>listeners.set(name,fn),PinmapLinkProgress:{open:(...args)=>opened.push(args)},...options};
 vm.runInNewContext(source,context);return {context,window:context.window,posts,listeners,opened};
}
const config={nonce:'test-host-nonce',origin:'https://pinmap.test',callback:'pinmap://auth/callback'};
test('native host cannot activate from query text alone or a foreign origin',()=>{
 const env=nativeContext({ReactNativeWebView:undefined});env.window.PinmapInstallNative(config);assert.equal(env.window.PinmapNative,undefined);
 const foreign=nativeContext();foreign.window.PinmapInstallNative({...config,origin:'https://evil.test'});assert.equal(foreign.window.PinmapNative,undefined);
});
test('shared links wait for a verified loaded account, start analysis, and acknowledge consumption',()=>{
 const env=nativeContext();env.window.PinmapInstallNative(config);
 const url='https://www.instagram.com/reel/Example123/';
 env.window.PinmapNativeReceive({type:'share',nonce:'forged',url});assert.equal(env.opened.length,0);
 env.window.PinmapNativeReceive({type:'share',nonce:config.nonce,url});assert.equal(env.opened.length,0);
 env.window.PinmapAccountLoaded=true;env.listeners.get('pinmap:account-loaded')();
 assert.deepEqual(env.opened,[['links',url,null,null,true]]);assert(env.posts.some(post=>post.type==='share-received'&&post.url===url));
 env.listeners.get('pinmap:account-loaded')();assert.equal(env.opened.length,1);
});
test('only a shared link is submitted without another key press',()=>{
 const source=fs.readFileSync('link-progress.js','utf8');
 assert.match(source,/autoSubmit = false\)/);
 assert.match(source,/if \(autoSubmit && inputMode === 'links' && prefill\) void submitLinks\(\);/);
 assert.equal(fs.readFileSync('native-client.js','utf8').match(/null,null,true\)/g).length,1);
});
test('Android hears ready again after the address changes in the same page; iOS is left alone',()=>{
 for(const [platform,expected] of [[undefined,2],['ios',0]]){
  const timers=[],history={pushState(){},replaceState(){}};
  const env=nativeContext({history});env.context.setTimeout=fn=>timers.push(fn);env.context.document.documentElement.classList.contains=()=>false;
  env.window.PinmapInstallNative({...config,platform});
  const before=env.posts.filter(post=>post.type==='ready').length;
  env.window.history.replaceState(null,'','/auth.html');timers.splice(0).forEach(fn=>fn());
  assert.equal(env.posts.filter(post=>post.type==='ready').length-before,expected);
 }
});
test('location replies require matching host nonce and one outstanding request',()=>{
 const env=nativeContext();env.window.PinmapInstallNative(config);let resolved=0;
 env.context.navigator.geolocation.getCurrentPosition(()=>resolved++,()=>{});
 const message=env.posts.find(post=>post.type==='location');assert(message);
 env.window.PinmapNativeReceive({type:'location',id:message.id,nonce:'wrong',coords:{latitude:37.5,longitude:127}});assert.equal(resolved,0);
 env.window.PinmapNativeReceive({type:'location',id:message.id,nonce:config.nonce,coords:{latitude:37.5,longitude:127},timestamp:1});assert.equal(resolved,1);
 env.window.PinmapNativeReceive({type:'location',id:message.id,nonce:config.nonce,coords:{latitude:37.5,longitude:127}});assert.equal(resolved,1);
});
test('native billing retains status lookup without rendering or invoking external checkout',async()=>{
 const context={window:{PinmapNative:{},addEventListener(){}},document:{addEventListener(){}},PARENT_TAB:{},pageName:{},pages:{},actions:{},myPage:(_title,body)=>body,esc:x=>x,toast(){},fetch(){throw Error('Unexpected payment request');},setTimeout,clearTimeout};
 vm.runInNewContext(fs.readFileSync('billing.js','utf8'),context);
 const body=context.pages.billing();assert(body.includes('현재 이용권'));assert(!body.includes('paddlecheckout'));assert(!body.includes('5,000'));
 await context.actions.paddlecheckout();await context.actions.billingportal();
});
test('native root entry keeps the authenticated gate, while browser reload behavior remains intact',()=>{
 for(const native of [false,true]){
  let redirected;const classes=[];const window={ReactNativeWebView:native?{postMessage(){}}:undefined};window.top=window;window.self=window;
  const context={window,location:{search:'?mode=development&auth=required',replace:value=>redirected=value},URLSearchParams,performance:{getEntriesByType:()=>[]},document:{documentElement:{classList:{add:value=>classes.push(value)}}}};
  vm.runInNewContext(fs.readFileSync('app-entry-guard.js','utf8'),context);
  if(native){assert.equal(redirected,undefined);assert(classes.includes('auth-pending'));}else assert.equal(redirected,'index.html');
 }
});

test('foreground location watch delivers multiple fixes, stops explicitly, and ignores late fixes',()=>{
 const env=nativeContext();env.window.PinmapInstallNative(config);let resolved=0;
 const geo=env.context.navigator.geolocation;
 const id=geo.watchPosition(()=>resolved++,()=>{});
 assert(env.posts.some(post=>post.type==='location-watch'&&post.id===id));
 for(let n=0;n<2;n++)env.window.PinmapNativeReceive({type:'location',id,nonce:config.nonce,coords:{latitude:37+n/100,longitude:127},timestamp:n});
 assert.equal(resolved,2);geo.clearWatch(id);
 assert(env.posts.some(post=>post.type==='location-clear'&&post.id===id));
 env.window.PinmapNativeReceive({type:'location',id,nonce:config.nonce,coords:{latitude:38,longitude:127}});assert.equal(resolved,2);
});

test('native login callback uses the first-party HTTPS return page and fixed app callback',()=>{
 const env=nativeContext();env.window.PinmapInstallNative(config);
 assert.equal(env.window.PinmapNative.callback,'https://pinmap.test/native-auth.html');
 assert.equal(env.window.PinmapNative.appCallback,'pinmap://auth/callback');
});
