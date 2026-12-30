const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=name=>fs.readFileSync(name,'utf8');
function host(platform){
 const classes=[],styles=[];
 const context={location:{origin:'https://pinmap.test',pathname:'/app.html'},navigator:{},setTimeout,clearTimeout,URL,Number,
  document:{readyState:'complete',documentElement:{classList:{add:value=>classes.push(value)},dataset:{}},head:{append:node=>styles.push(node.textContent)},createElement:()=>({}),addEventListener(){},querySelector:()=>null}};
 context.window={ReactNativeWebView:{postMessage(){}},addEventListener(){}};
 vm.runInNewContext(read('native-client.js'),context);
 context.window.PinmapInstallNative({nonce:'n',origin:'https://pinmap.test',callback:'pinmap://auth/callback',...(platform?{platform}:{})});
 return {native:context.window.PinmapNative,classes,css:styles.join('')};
}
test('only the iOS app hides web payment policy links; Android hosts without a platform stay unchanged',()=>{
 const ios=host('ios');assert.equal(ios.native.platform,'ios');assert(ios.classes.includes('pinmap-ios'));assert.match(ios.css,/refunds\.html/);
 for(const android of [host(),host('android'),host('other')]){assert.equal(android.native.platform,'android');assert(!android.classes.includes('pinmap-ios'));assert.doesNotMatch(android.css,/refunds\.html/);}
});
test('iOS wording never points to a paid plan or web payment',()=>{
 const run=platform=>{const context={window:{PinmapNative:platform?{platform}:undefined,addEventListener(){}},document:{addEventListener(){}},PARENT_TAB:{},pageName:{},pages:{},actions:{},myPage:(title,body)=>title+body,esc:x=>x,setTimeout,clearTimeout};vm.runInNewContext(read('billing.js'),context);return context;};
 const ios=run('ios');assert.equal(ios.pageName.billing,'이용권 정보');assert.doesNotMatch(ios.pages.billing(),/5,000|Paddle|구독하기|결제/);
 assert.equal(run('android').pageName.billing,'요금제 및 결제');assert.equal(run().pageName.billing,'요금제 및 결제');
});
test('Apple sign-in stays off until its consoles are configured, and is guarded when clicked',()=>{
 assert.match(read('auth-client.js'),/const APPLE_LOGIN = false;/);
 const page=read('auth-page.js');
 assert.match(page,/PinmapAuth\.appleLoginAvailable === true \? `<button class="auth-apple"/);
 assert.match(page,/action === 'apple' && PinmapAuth\.appleLoginAvailable === true/);
});
