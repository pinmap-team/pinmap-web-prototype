/* Android and iOS host integration. Browser behavior stays unchanged without the native host. */
(() => {
  function install(config) {
    if(window.PinmapNative || !config || typeof config.nonce!=='string' || config.origin!==location.origin ||
       config.callback!=='pinmap://auth/callback' || typeof window.ReactNativeWebView?.postMessage!=='function')return;
    const callbacks=new Map();let serial=0,pendingShare='';
    const post=(type,values={})=>window.ReactNativeWebView.postMessage(JSON.stringify({nonce:config.nonce,type,...values}));
    const style=document.createElement('style');style.id='pinmap-native-layout';
    style.textContent='html.pinmap-native{--top:0px!important}html.pinmap-native body{min-width:0!important;max-width:none!important;width:100%!important;margin:0!important}html.pinmap-native #app,html.pinmap-native .layout,html.pinmap-native .layout>.main{width:100%!important;max-width:none!important;margin:0!important}html.pinmap-native .phone-mockup{width:100%!important;height:100dvh!important;transform:none!important;box-shadow:none!important;--phone-status-height:0px!important}html.pinmap-native .phone-status-bar{display:none!important}html.pinmap-native .phone-document{padding-top:0!important}html.pinmap-native a[href="plans.html"],html.pinmap-native a[href="checkout.html"],html.pinmap-native .billing-tabs,html.pinmap-native .billing-pages,html.pinmap-native .billing-checkout,html.pinmap-native [data-action="billingportal"],html.pinmap-native [data-action="paddlecheckout"]{display:none!important}';
    // Older Android hosts do not send a platform. Plans and checkout are
    // already hidden in both apps; iOS also drops links to the web payment policy, because
    // App Store rules forbid pointing people to payment outside the store.
    const platform=config.platform==='ios'?'ios':'android';
    // Pages name both apps in a browser. Each app shows only its own text.
    style.textContent+='html.pinmap-native .copy-both'+(platform==='ios'?'':',html.pinmap-native .copy-ios')+'{display:none!important}';
    if(platform==='ios'){
      document.documentElement.classList.add('pinmap-ios');
      style.textContent+='html.pinmap-ios .legal-nav a[href="refunds.html"],html.pinmap-ios .policy-list a[href="refunds.html"],html.pinmap-ios .copy-default{display:none!important}html.pinmap-ios .copy-ios{display:inline!important}';
      // The iOS app is free only, so every route to the web terms opens the iOS terms.
      if(/\/terms(?:\.html)?$/.test(location.pathname))location.replace('terms-ios.html');
    }
    document.documentElement.classList.add('pinmap-native');document.head.append(style);
    const appUrl='/app.html?mode=development&auth=required';
    window.PinmapNative=Object.freeze({platform,callback:location.origin+'/native-auth.html',appCallback:config.callback,appUrl,post});
    const showShare=()=>{
      if(!pendingShare || !window.PinmapAccountLoaded || window.PinmapAccountLoadError || !window.PinmapLinkProgress)return;
      const value=pendingShare;pendingShare='';window.PinmapLinkProgress.open('links',value,null,null,true);post('share-received',{url:value});
    };
    window.addEventListener('pinmap:account-loaded',showShare);
    window.PinmapNativeReceive=async message=>{
      if(message?.nonce!==config.nonce)return;
      if(message.type==='share' && typeof message.url==='string' && /^https:\/\/www\.instagram\.com\/(?:p|reel|tv)\/[A-Za-z0-9_-]+\/$/.test(message.url)){
        pendingShare=message.url;showShare();
      }
      if(message.type==='location'){
        const entry=callbacks.get(message.id);if(!entry)return;clearTimeout(entry.timer);
        if(!entry.watch||message.error)callbacks.delete(message.id);
        if(message.error)entry.error?.({code:message.code||2,message:message.error});
        else if(Number.isFinite(message.coords?.latitude)&&Number.isFinite(message.coords?.longitude))entry.success({coords:message.coords,timestamp:message.timestamp});
      }
      if(message.type==='back'){
        const dialog=[...document.querySelectorAll('dialog[open]')].pop();if(dialog){dialog.close();return;}
        const button=[...document.querySelectorAll('[data-action="back"],[data-action="pageback"],[aria-label*="뒤로"],[aria-label*="돌아가기"]')].find(node=>node.getClientRects().length);
        if(button){button.click();return;}
        if(typeof page!=='undefined' && page!=='home' && typeof go==='function'){go('home');return;}
        if(/auth\.html$/.test(location.pathname) && !document.querySelector('.auth-welcome')){
          const back=document.querySelector('.auth-back');if(back){back.click();return;}
        }
        post('exit');
      }
    };
    try{
      Object.defineProperty(navigator,'geolocation',{configurable:true,value:{
        getCurrentPosition(success,error,options={}){
          const id='location-'+(++serial);
          const timer=setTimeout(()=>{callbacks.delete(id);error?.({code:3,message:'위치 확인 시간이 초과됐어요.'});},Math.min(60000,Math.max(1000,options.timeout||20000)));
          callbacks.set(id,{success,error,timer});post('location',{id});
        },
        watchPosition(success,error,options={}){
          const id='location-'+(++serial);
          const timer=setTimeout(()=>{callbacks.delete(id);post('location-clear',{id});error?.({code:3,message:'위치 확인 시간이 초과됐어요.'});},Math.min(60000,Math.max(1000,options.timeout||20000)));
          callbacks.set(id,{success,error,timer,watch:true});post('location-watch',{id});return id;
        },
        clearWatch(id){const entry=callbacks.get(id);if(!entry)return;clearTimeout(entry.timer);callbacks.delete(id);post('location-clear',{id});}
      }});
    }catch{/* The web UI retains its regular permission error if the host cannot override this API. */}
    document.addEventListener('click',async event=>{
      const target=event.target.closest?.('[data-action],a');if(!target)return;
      if(['paddlecheckout','billingportal'].includes(target.dataset.action)){
        event.preventDefault();event.stopImmediatePropagation();if(typeof toast==='function')toast('이 앱에서는 현재 이용권 정보만 확인할 수 있어요.');return;
      }
      if(target.tagName==='A' && target.download?.endsWith('.ics') && target.href.startsWith('blob:'+location.origin+'/')){
        event.preventDefault();event.stopImmediatePropagation();
        try{const ics=await fetch(target.href).then(response=>response.text());if(ics.length<=260000)post('calendar',{ics});}catch{if(typeof toast==='function')toast('캘린더 파일을 열지 못했어요.');}
      }
    },true);
    const theme=()=>post('theme',{theme:document.documentElement.dataset.theme==='dark'?'dark':'light'});
    window.addEventListener('pinmap:theme-changed',theme);
    const ready=()=>{
      // iOS zooms the page when a field under 16px is focused and never zooms back.
      if(platform==='ios')document.querySelector('meta[name="viewport"]')?.setAttribute('content','width=device-width,initial-scale=1,maximum-scale=1');
      theme();post('ready');showShare();if(platform==='android')watchHistory();};
    // Android apps show their loading screen again whenever the address changes
    // inside the same page, and nothing else tells them the page is still ready.
    let watching=false;
    const watchHistory=()=>{
      if(watching)return;watching=true;
      const again=()=>{for(const delay of [100,1000])setTimeout(()=>post('ready'),delay);};
      for(const name of ['pushState','replaceState']){
        const original=window.history?.[name];if(!original)continue;
        window.history[name]=function(...args){const result=original.apply(this,args);again();return result;};
      }
      window.addEventListener('popstate',again);window.addEventListener('hashchange',again);
    };
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ready,{once:true});else ready();
  }
  window.PinmapInstallNative=install;
  if(window.__PINMAP_NATIVE__)install(window.__PINMAP_NATIVE__);
})();
