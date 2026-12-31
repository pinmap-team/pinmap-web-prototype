/* One supported screen registry for the authenticated account app. This is UI
   routing, not authorization: account and billing APIs still verify users. */
(function(root){
  const screens=new Set(['home','map','library','my','calendar','topic','profile','courses','course',
    'settingspage','homelayout','themeset','interestset','notiset','favorites','appinfo','faq','notice','terms','guide','howtopage','account','calexport','calsettings','calweek','billing',
    'addresses','addressedit','addressmanage','addresssearch','addressconfirm','myaddresses','myaddressedit','myaddressmanage','myaddresssearch','myaddressconfirm']);
  const publicDocuments=Object.freeze(['app.html','auth.html','checkout.html','delete-account.html','index.html','native-auth.html','plans.html','privacy.html','refunds.html','support.html','terms.html','terms-ios.html']);
  const aliases={placeset:'myaddresses',accountaccess:'account'};
  const retired=new Set(['snsdemo','sample','pushdemo','pushallow','pushdeny','localways','nearbyon','location','allow','later','resetdata','accounts','accadd','accsync','appearance']);
  function resolve(value,pages){
    const key=Object.hasOwn(aliases,value)?aliases[value]:value;
    return screens.has(key)&&Object.hasOwn(pages,key)&&typeof pages[key]==='function'?key:'home';
  }
  // Only multi-entry screens remember their entry page; child returns preserve it.
  function createReturnRoutes(){
    const routes={profile:{parents:['my','account'],fallback:'my'},favorites:{parents:['my','home'],fallback:'my'},account:{parents:['settingspage','my'],children:['profile'],fallback:'settingspage'},interestset:{parents:['settingspage','home'],fallback:'settingspage'}};
    const origins=new Map();
    return Object.freeze({
      enter(target,source){
        if(['home','map','library','my'].includes(target))origins.clear();
        const route=Object.hasOwn(routes,target)?routes[target]:null;
        if(!route||target===source||route.children?.includes(source))return;
        origins.set(target,route.parents.includes(source)?source:route.fallback);
      },
      back(target){const route=Object.hasOwn(routes,target)?routes[target]:null;return route?origins.get(target)||route.fallback:'my';}
    });
  }
  root.PinmapScreenPolicy=Object.freeze({resolve,createReturnRoutes,publicDocuments,allowsDocument:name=>typeof name==='string'&&publicDocuments.includes(name),allowsAction:name=>typeof name==='string'&&!retired.has(name),screens:Object.freeze([...screens])});
  if(typeof module!=='undefined'&&module.exports)module.exports=root.PinmapScreenPolicy;
})(typeof window!=='undefined'?window:globalThis);
