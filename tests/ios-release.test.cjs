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
test('Apple sign-in is on, and is still guarded when clicked',()=>{
 assert.match(read('auth-client.js'),/const APPLE_LOGIN = true;/);
 const page=read('auth-page.js');
 assert.match(page,/PinmapAuth\.appleLoginAvailable === true \? `<button class="auth-apple"/);
 assert.match(page,/action === 'apple' && PinmapAuth\.appleLoginAvailable === true/);
});
test('the iOS terms are free only and share the unpaid sections with the web terms',()=>{
 const web=read('terms.html'),ios=read('terms-ios.html');
 assert.doesNotMatch(ios,/5,000|Paddle|월간|300개|결제|환불|유료 이용권|Android|plans\.html|refunds\.html|"terms\.html"/);
 assert.match(ios,/매월 콘텐츠 분석 50회/);assert.match(ios,/콘텐츠는 100개/);assert.match(ios,/<p>시행일: 2027년 1월 1일<\/p>/);assert.match(read('privacy.html'),/<p>시행일: 2027년 1월 1일<\/p>/);
 const section=(html,title)=>html.match(new RegExp('<section><h2>'+title+'[\\s\\S]*?</section>'))?.[0];
 for(const title of ['1\\. 서비스','5\\. 변경과 문의','운영자·문의']){assert(section(web,title),title);assert.equal(section(ios,title),section(web,title));}
 assert.match(web,/매월 5,000원/);
});
test('both terms state the same age condition',()=>{
 for(const name of ['terms.html','terms-ios.html'])assert.match(read(name),/만 14세 이상만 이용할 수 있습니다\. 만 19세 미만이면 보호자\(법정대리인\)의 동의/);
});
test('the privacy policy names the address search service the app calls',()=>{
 assert.match(read('location-page.js'),/photon\.komoot\.io/);
 assert.match(read('privacy.html'),/Photon\(komoot\)/);
});
test('only the iOS app is moved from the web terms to the iOS terms',()=>{
 for(const page of ['/terms.html','/terms'])assert.deepEqual(host('ios',page).replaced,['terms-ios.html']);
 for(const page of ['/terms-ios.html','/privacy.html','/app.html'])assert.deepEqual(host('ios',page).replaced,[]);
 for(const platform of [undefined,'android'])assert.deepEqual(host(platform,'/terms.html').replaced,[]);
 assert.match(read('mypages.js'),/href === 'terms\.html' && window\.PinmapNative\?\.platform === 'ios'\) href = 'terms-ios\.html'/);
});
test('browsers read about both apps in the privacy page, and each app reads only about itself',()=>{
 const html=read('privacy.html'),drop=(text,name)=>text.replace(new RegExp('<(span|a) class="'+name+'"[^>]*>.*?</\\1>','g'),'');
 const plain=text=>text.replace(/<[^>]+>/g,''),visible=text=>plain(text.replace(/<span class="copy-ios" hidden>.*?<\/span>/g,''));
 const web=visible(html),android=plain(drop(drop(html,'copy-ios'),'copy-both')),ios=plain(drop(drop(html,'copy-default'),'copy-both'));
 assert.match(web,/현재 Android 앱에서는 새 이용권 결제를 제공하지 않고 기존 이용권 상태를 조회합니다\. iOS 앱에서는 이용권 결제를 제공하지 않으며, 웹에서 구매한 이용권을 적용하지 않습니다\./);
 assert.match(web,/Android 앱과 iOS 앱은 화면을 사용하는 동안의 위치 권한/);
 assert.doesNotMatch(android,/iOS/);assert.match(android,/\. Android 앱은 화면을/);
 assert.doesNotMatch(ios,/Android/);assert.match(ios,/\. iOS 앱은 화면을/);
 for(const text of [web,android,ios])assert.equal(text.match(/Paddle 개인정보 안내/g).length,1);
 assert.doesNotMatch(drop(html,'copy-default'),/paddle\.com/);
 for(const platform of [undefined,'android'])assert.match(host(platform).css,/\.copy-both,html\.pinmap-native \.copy-ios\{display:none/);
 assert.doesNotMatch(host('ios').css,/\.copy-ios\{display:none/);
});
test('the privacy page names OpenAI as the AI provider on every platform',()=>{
 const html=read('privacy.html');
 assert.doesNotMatch(html,/Gemini/);
 assert.match(html,/콘텐츠 분석·요약과 AI 코스 추천에는 OpenAI API/);
 assert.match(html,/href="https:\/\/openai\.com\/policies\/privacy-policy\/"/);
});
test('buyers are told that a plan does not apply in the iOS app, and the iOS app never says so',()=>{
 for(const page of ['plans.html','terms.html','checkout.html','billing.js'])assert.match(read(page),/이용권은 핀맵 웹과 Android 앱에서 적용(?:됩니다|돼요)\. iOS 앱에서는 무료 한도로 이용(?:합니다|해요)\./,page);
 assert.doesNotMatch(read('terms-ios.html'),/이용권은 핀맵/);
});
test('the support page uses the operator contact, is reachable in both apps and hides payment help on iOS',()=>{
 const html=read('support.html'),mail=/mailto:[^"]+/.exec(read('privacy.html'))[0];
 assert(html.includes(mail));assert.match(read('mypages.js'),/href="support\.html"/);assert.match(read('mypages.js'),/LEGAL_PAGES = \[[^\]]*'support\.html'/);
 const ios=html.replace(/<section class="copy-default">.*?<\/section>/g,'').replace(/<nav.*?<\/nav>/g,'').replace(/<a class="legal-brand".*?<\/a>/,'');
 assert.doesNotMatch(ios,/Android|결제|이용권|환불|refunds\.html|plans\.html/);
});
test('the Apple refresh token is sent once per sign-in, and only for Apple accounts',async()=>{
 const sent=[],store={};let listen;
 const source=read('auth-client.js');
 const context={window:{supabase:{createClient:()=>({auth:{onAuthStateChange:fn=>{listen=fn;}}})}},location:{protocol:'https:',origin:'https://pinmap.test'},AbortSignal,Error,JSON,
  sessionStorage:{getItem:key=>store[key]??null,setItem:(key,value)=>{store[key]=value;}},
  fetch:async(url,options)=>{if(url==='/api/auth/config')return {ok:true,json:async()=>({})};sent.push([url,options.method,options.headers.Authorization,options.body]);return {ok:true};}};
 vm.runInNewContext(source,context);await context.window.PinmapAuth.ready();
 const session=(provider,at,token='r.token')=>({access_token:'access',provider_refresh_token:token,user:{id:'u1',last_sign_in_at:at,app_metadata:{provider}}});
 const emit=async value=>{listen('SIGNED_IN',value);await new Promise(setImmediate);};
 await emit(session('google','1'));await emit(session('apple','1',null));await emit(null);assert.equal(sent.length,0);
 await emit(session('apple','1'));await emit(session('apple','1'));
 assert.deepEqual(sent,[['/api/apple-token','POST','Bearer access','{"refresh_token":"r.token"}']]);
 await emit(session('apple','2'));assert.equal(sent.length,2);
});
