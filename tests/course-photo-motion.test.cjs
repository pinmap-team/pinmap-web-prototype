const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('course.js','utf8');
const helpers=source.slice(source.indexOf('  const coursePhotoMotions='),source.indexOf('  function changeHero('));
function setup({reduced=false,count=3}={}){
  let clock=0,nextFrame=0;const frames=new Map(),commits=[];
  const button={clientWidth:300,isConnected:true,children:[],hasAttribute:()=>true,
    querySelector(){return this.children[0];},get lastElementChild(){return this.children.at(-1);},
    insertAdjacentHTML(_position,markup){this.children.push(node(markup));}};
  function node(markup){return {markup,style:{},classList:{add(){}},setAttribute(){},remove(){button.children.splice(button.children.indexOf(this),1);}};}
  button.children.push(node('current'));
  const places=['a','b','c'].slice(0,count).map(id=>({id,title:id}));
  const c=vm.createContext({page:'course',heroIndex:0,dayStops:()=>places,findPlace:id=>places.find(p=>p.id===id),heroPlaces:x=>x,heroPhotos:x=>x.map(p=>[p.id]),coverPanel:(photos,label)=>photos[0]+':'+label,
    performance:{now:()=>clock},matchMedia:()=>({matches:reduced}),requestAnimationFrame:fn=>{frames.set(++nextFrame,fn);return nextFrame;},cancelAnimationFrame:id=>frames.delete(id),
    changeHero(_button,delta){c.heroIndex=(c.heroIndex+delta+count)%count;commits.push(delta);},changeCover(){throw Error('wrong carousel');}});
  vm.runInContext(helpers,c);
  return {c,button,frames,commits,advance(time){clock=time;const pending=[...frames.values()];frames.clear();pending.forEach(fn=>fn(time));}};
}
test('drag reveals adjacent covers and settles continuously before committing the next page',()=>{
  const s=setup(),motion=s.c.prepareCoursePhoto(s.button);
  assert.equal(s.button.children.length,3);
  assert.match(s.button.children[1].markup,/c:c 표지/);assert.match(s.button.children[2].markup,/b:b 표지/);
  motion.move(-75);
  assert.equal(s.button.children[0].style.transform,'translate3d(-75px,0,0)');
  assert.equal(s.button.children[2].style.transform,'translate3d(225px,0,0)');
  motion.settle(1);assert.equal(s.c.heroIndex,0);
  s.advance(150);assert.equal(s.c.heroIndex,0);assert(s.button.children[0].style.transform!=='translate3d(-75px,0,0)');
  s.advance(700);assert.equal(s.c.heroIndex,1);assert.equal(s.button.children.length,1);assert.equal(s.button.children[0].style.transform,'');
});
test('short or cancelled drags roll back, while an interrupted slide commits only once',()=>{
  const s=setup();let motion=s.c.prepareCoursePhoto(s.button);
  motion.move(-20);motion.settle(0);s.advance(700);assert.equal(s.c.heroIndex,0);assert.deepEqual(s.commits,[]);
  motion=s.c.prepareCoursePhoto(s.button);motion.move(-100);motion.settle(1);s.advance(800);
  s.c.slideCoursePhoto(s.button,-1);assert.equal(s.c.heroIndex,1);s.advance(1500);
  assert.equal(s.c.heroIndex,0);assert.deepEqual(s.commits,[1,-1]);assert.equal(s.button.children.length,1);
});
test('reduced motion changes immediately and a detached carousel cleans up without changing course state',()=>{
  const reduced=setup({reduced:true});reduced.c.slideCoursePhoto(reduced.button,1);
  assert.equal(reduced.c.heroIndex,1);assert.equal(reduced.frames.size,0);assert.equal(reduced.button.children.length,1);
  const s=setup(),motion=s.c.prepareCoursePhoto(s.button);motion.settle(1);s.button.isConnected=false;s.advance(700);
  assert.equal(s.c.heroIndex,0);assert.equal(s.button.children.length,1);
  const single=setup({count:1});assert.equal(single.c.prepareCoursePhoto(single.button),null);assert.equal(single.button.children.length,1);
});
