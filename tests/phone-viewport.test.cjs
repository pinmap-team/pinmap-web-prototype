const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('phone-viewport.js','utf8');

function element(tag,className=''){
  const e={tagName:tag.toUpperCase(),className,children:[],attributes:new Map(),listeners:{},values:new Map()};
  e.classList={contains:name=>e.className.split(' ').includes(name),add:name=>{if(!e.classList.contains(name))e.className+=' '+name;}};
  e.style={setProperty:(key,value)=>e.values.set(key,value)};
  e.setAttribute=(key,value)=>e.attributes.set(key,value);
  e.removeAttribute=key=>e.attributes.delete(key);
  e.append=(...nodes)=>nodes.forEach(n=>{if(n.parentElement)n.parentElement.children.splice(n.parentElement.children.indexOf(n),1);e.children.push(n);n.parentElement=e;});
  e.prepend=n=>{e.append(n);e.children.splice(e.children.indexOf(n),1);e.children.unshift(n);};
  e.before=n=>{const parent=e.parentElement;parent.append(n);parent.children.splice(parent.children.indexOf(n),1);parent.children.splice(parent.children.indexOf(e),0,n);};
  e.matches=selector=>selector.split(',').some(s=>e.classList.contains(s.slice(1)));
  e.querySelector=selector=>descendants(e).find(n=>selector==='[data-phone-viewport]'?n.attributes.has('data-phone-viewport'):n.classList.contains(selector.slice(1)))||null;
  e.addEventListener=(name,fn)=>e.listeners[name]=fn;
  return e;
}
function descendants(node){return node.children.flatMap(child=>[child,...descendants(child)]);}
function boot(body){
  const events={},observers=[];
  const context=vm.createContext({
    document:{body,querySelector:selector=>body.querySelector(selector),createElement:tag=>element(tag)},
    innerWidth:402,innerHeight:874,addEventListener:(name,fn)=>events[name]=fn,
    window:{visualViewport:{addEventListener(){}}},requestAnimationFrame:fn=>fn(),
    MutationObserver:class{constructor(fn){this.callback=fn;observers.push(this);}observe(){}disconnect(){this.disconnected=true;}}
  });
  vm.runInContext(source,context);
  return{context,events,observers,run:()=>vm.runInContext(source,context)};
}

test('authentication gets one status bar without replacing its form or scaling twice',()=>{
  const body=element('body','auth-body'),auth=element('main','auth-shell'),form=element('form');
  auth.setAttribute('data-phone-viewport','');auth.append(form);body.append(auth);
  const app=boot(body),shell=body.children[0];
  assert.equal(shell.className,'phone-mockup');
  assert.equal(shell.attributes.get('data-phone-status-visible'),'true');
  assert.equal(shell.children[1],auth);
  assert.equal(auth.children[0],form);
  assert(auth.classList.contains('phone-document'));
  assert(!auth.attributes.has('data-phone-viewport'));
  app.run();
  assert.equal(descendants(body).filter(e=>e.className==='phone-status-bar').length,1);
  app.context.innerWidth=201;app.events.resize();
  assert.equal(shell.values.get('--phone-scale'),'0.5');
});

test('standalone policy content and links remain in the scrollable page under the status bar',()=>{
  const body=element('body','legal-page'),main=element('main'),link=element('a'),script=element('script');
  main.append(link);body.append(main,script);boot(body);
  const shell=body.querySelector('.phone-mockup'),content=shell.children[1];
  assert.equal(content.children[0],main);
  assert.equal(main.children[0],link);
  assert.equal(script.parentElement,body);
  assert(content.classList.contains('phone-document'));
  content.scrollTop=40;content.listeners.scroll();
  assert(shell.attributes.has('data-phone-scrolled'));
  content.scrollTop=0;content.listeners.scroll();
  assert(!shell.attributes.has('data-phone-scrolled'));
});

test('visible status glyphs retain the content inset across iframe navigation and theme changes',()=>{
  const body=element('body'),shell=element('div','phone-mockup'),frame=element('iframe','phone-frame');
  shell.setAttribute('data-phone-viewport','');shell.append(frame);body.append(shell);
  const surface={background:'rgb(245, 245, 245)'},root={ink:'#333333','data-phone-status':'',setAttribute(key,value){this[key]=value;},removeAttribute(key){delete this[key];}};
  const scroll={scrollTop:0},listeners={};let detail=null;
  const doc={body:{background:'rgb(244, 244, 244)'},documentElement:root,querySelector:selector=>selector==='.dt'?detail:surface,scrollingElement:scroll,
    addEventListener:(name,handler)=>listeners[name]=handler,
    removeEventListener:(name,handler)=>{if(listeners[name]===handler)delete listeners[name];},
    defaultView:{getComputedStyle:node=>({backgroundColor:node.background,getPropertyValue:()=>node.ink})}};
  frame.contentDocument=doc;
  const app=boot(body);frame.listeners.load();
  assert.equal(root['data-phone-status'],'');
  assert.equal(shell.attributes.get('data-phone-status-visible'),'true');
  assert.equal(shell.values.get('--phone-surface'),'rgb(245, 245, 245)');
  surface.background='rgb(30, 30, 30)';root.ink='#f4f4f4';app.observers[0].callback();
  assert.equal(shell.values.get('--phone-surface'),'rgb(30, 30, 30)');
  assert.equal(shell.values.get('--phone-ink'),'#f4f4f4');
  scroll.scrollTop=30;listeners.scroll();
  assert(shell.attributes.has('data-phone-scrolled'));
  assert(!shell.attributes.has('data-phone-detail'));
  detail=surface;app.observers[0].callback();
  assert(shell.attributes.has('data-phone-detail'));
  detail=null;app.observers[0].callback();
  assert(!shell.attributes.has('data-phone-detail'));
  scroll.scrollTop=0;listeners.scroll();
  assert(!shell.attributes.has('data-phone-scrolled'));
  frame.listeners.load();
  assert.equal(app.observers[0].disconnected,true);
});
