const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const policy=require('../screen-policy.js');
const read=name=>fs.readFileSync(name,'utf8');

function appNavigation(){
  const pages=Object.fromEntries(policy.screens.map(name=>[name,()=>name]));
  const context=vm.createContext({PinmapScreenPolicy:policy,pages,page:'home',detailId:null,collection:null,filter:'',query:'',render(){},window:{scrollTo(){}},settings:{nickname:'테스트'},esc:x=>x,icon:()=>'',imageFillIcon:()=>'',PM_ENV:{requiresAuth:true}});
  const go=read('app.js').match(/const screenReturns=PinmapScreenPolicy.createReturnRoutes\(\);\nfunction go\(p\)\{[^\n]+\}/);
  assert(go);vm.runInContext(go[0],context);
  vm.runInContext(read('mysub.js').split('// 사진을 정사각형')[0],context);
  return {go:page=>context.go(page),back:page=>vm.runInContext(`screenReturns.back('${page}')`,context),profile:()=>context.pages.profile(),page:()=>context.page};
}

test('profile back returns to its entry and remains stable through rerenders',()=>{
  const app=appNavigation();
  app.go('my');app.go('profile');
  assert.match(app.profile(),/data-page="my" aria-label="마이로 돌아가기"/);
  assert.match(app.profile(),/data-page="my"/);
  app.go(app.back('profile'));assert.equal(app.page(),'my');
  app.go('settingspage');app.go('account');app.go('profile');
  assert.match(app.profile(),/data-page="account" aria-label="계정 관리로 돌아가기"/);
  app.go(app.back('profile'));assert.equal(app.page(),'account');
  app.go(app.back('account'));assert.equal(app.page(),'settingspage');
});

test('return origins do not leak between home, my and nested account visits',()=>{
  const app=appNavigation();
  for(const parent of ['home','my','home']){
    app.go(parent);app.go('favorites');assert.equal(app.back('favorites'),parent);
    app.go(app.back('favorites'));assert.equal(app.page(),parent);
  }
  for(const parent of ['my','settingspage']){
    app.go('my');if(parent==='settingspage')app.go(parent);
    app.go('account');app.go('profile');app.go(app.back('profile'));
    assert.equal(app.back('account'),parent);
  }
  app.go('home');app.go('profile');assert.equal(app.back('profile'),'my');
  app.go('my');app.go('profile');assert.equal(app.back('profile'),'my');
});

test('multi-entry page headers use the shared return route and static destinations are registered',()=>{
  const my=read('mypages.js');
  assert.match(my,/'accountpage', screenReturns.back\('account'\)/);
  assert.match(my,/screenReturns.back\('favorites'\)/);
  assert(!my.includes('accountBack'));
  const files=['my.js','mysub.js','mypages.js','course.js','home.js','calendar.js','location-page.js','collection.js','detail.js'];
  for(const file of files){
    for(const match of read(file).matchAll(/data-page="([a-z]+)"/g))assert(policy.screens.includes(match[1]),`${file}: ${match[1]}`);
  }
});

test('location return path follows the actual route, including direct settings entry',()=>{
  const source=read('location-page.js');
  const predicate=source.match(/const fromMy=\(\)=>[^;]+;/)[0];
  const back=source.match(/addressback:(\(\)=>\{[^\n]+\}),/)[1];
  const list=source.match(/function showList\(\)\{[^\n]+\}/)[0];
  const context=vm.createContext({page:'myaddresses',editing:false,go(p){context.page=p;},requestAnimationFrame(){},focusHeading(){}});
  vm.runInContext(`${predicate}\n${list}\nconst back=${back};`,context);
  for(const route of ['myaddresses','myaddressedit','myaddresssearch','myaddressconfirm','myaddressmanage']){
    context.page=route;vm.runInContext('back()',context);assert.equal(context.page,'settingspage',route);
  }
  context.page='addresses';vm.runInContext('back()',context);assert.equal(context.page,'map');
  context.page='myaddresssearch';vm.runInContext('showList()',context);assert.equal(context.page,'myaddresses');
  context.page='addresssearch';vm.runInContext('showList()',context);assert.equal(context.page,'addresses');
});
