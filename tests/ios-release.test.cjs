const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=name=>fs.readFileSync(name,'utf8');
function host(platform,pathname='/app.html'){
 const classes=[],styles=[],replaced=[];
 const context={location:{origin:'https://pinmap.test',pathname,replace:value=>replaced.push(value)},navigator:{},setTimeout,clearTimeout,URL,Number,
  document:{readyState:'complete',documentElement:{classList:{add:value=>classes.push(value)},dataset:{}},head:{append:node=>styles.push(node.textContent)},createElement:()=>({}),addEventListener(){},querySelector:()=>null}};
 context.window={ReactNativeWebView:{postMessage(){}},addEventListener(){}};
 vm.runInNewContext(read('native-client.js'),context);
 context.window.PinmapInstallNative({nonce:'n',origin:'https://pinmap.test',callback:'pinmap://auth/callback',...(platform?{platform}:{})});
 return {native:context.window.PinmapNative,classes,css:styles.join(''),replaced};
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
test('the iOS terms are free only and share the unpaid sections with the web terms',()=>{
 const web=read('terms.html'),ios=read('terms-ios.html');
 assert.doesNotMatch(ios,/5,000|Paddle|월간|300개|결제|환불|유료 이용권|Android|plans\.html|refunds\.html|"terms\.html"/);
 assert.match(ios,/매월 콘텐츠 분석 50회/);assert.match(ios,/콘텐츠는 100개/);assert.match(ios,/<p>시행일: [^<]+<\/p>/);
 const section=(html,title)=>html.match(new RegExp('<section><h2>'+title+'[\\s\\S]*?</section>'))?.[0];
 for(const title of ['1\\. 서비스','5\\. 변경과 문의','운영자·문의']){assert(section(web,title),title);assert.equal(section(ios,title),section(web,title));}
 assert.match(web,/매월 5,000원/);
});
test('only the iOS app is moved from the web terms to the iOS terms',()=>{
 for(const page of ['/terms.html','/terms'])assert.deepEqual(host('ios',page).replaced,['terms-ios.html']);
 for(const page of ['/terms-ios.html','/privacy.html','/app.html'])assert.deepEqual(host('ios',page).replaced,[]);
 for(const platform of [undefined,'android'])assert.deepEqual(host(platform,'/terms.html').replaced,[]);
 assert.match(read('mypages.js'),/href === 'terms\.html' && window\.PinmapNative\?\.platform === 'ios'\) href = 'terms-ios\.html'/);
});
test('privacy text reads the same on web and Android, and names only iOS in the iOS app',()=>{
 const html=read('privacy.html');
 const web=html.replace(/<span class="copy-ios" hidden>.*?<\/span>/g,''),ios=html.replace(/<(span|a) class="copy-default"[^>]*>.*?<\/\1>/g,'');
 assert.match(web,/현재 Android 앱에서는/);assert.match(web,/Android 앱은<\/span> 화면을/);assert.doesNotMatch(web,/iOS/);
 assert.doesNotMatch(ios,/Android|paddle\.com/);assert.match(ios,/iOS 앱은<\/span> 화면을/);
 assert.equal((html.match(/copy-ios" hidden/g)||[]).length,3);
});
