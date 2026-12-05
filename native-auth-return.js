/* Return only a short-lived PKCE code or a provider error to the installed app. */
(function(){
  function returnUrl(search,hash=''){
    if(typeof search!=='string'||typeof hash!=='string'||search.length+hash.length>4096)return null;
    const query=new URLSearchParams(search),fragment=new URLSearchParams(hash.replace(/^#/,''));
    if(['access_token','refresh_token','provider_token'].some(key=>query.has(key)||fragment.has(key)))return null;
    const values=new URLSearchParams();
    const code=query.get('code');if(code)values.set('code',code);
    for(const key of ['error','error_code','error_description']){
      const value=query.get(key)||fragment.get(key);if(value)values.set(key,value);
    }
    return values.has('code')||values.has('error')?'pinmap://auth/callback?'+values:null;
  }
  if(typeof module==='object'&&module.exports){module.exports=returnUrl;return;}
  if(!window.PinmapScreenPolicy?.allowsDocument('native-auth.html')){document.getElementById('return-status').textContent='핀맵 앱에서 로그인을 다시 시작해 주세요.';document.getElementById('return-to-app').hidden=true;return;}
  const url=returnUrl(location.search,location.hash),button=document.getElementById('return-to-app'),status=document.getElementById('return-status');
  if(!url){status.textContent='핀맵 앱에서 로그인을 시작해 주세요.';button.hidden=true;return;}
  button.href=url;status.textContent='핀맵 앱으로 돌아가 로그인을 마무리해 주세요.';
  // A visible link remains available if the browser requires a user gesture.
  location.replace(url);
})();
