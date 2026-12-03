const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('course.js','utf8');
const helpers=source.slice(source.indexOf('  const coursePhotoMotions='),source.indexOf('  let photoSwipe='));
function setup({reduced=false,count=3}={}){
  let clock=0,nextFrame=0;const frames=new Map(),commits=[];
  const button={clientWidth:300,isConnected:true,children:[],dataset:{coursePhotoNext:'place-a'},
    querySelector(){return this.children[0];},get lastElementChild(){return this.children.at(-1);},
    insertAdjacentHTML(_position,markup){this.children.push(node(markup));}};
  function node(markup){return {markup,style:{},classList:{add(){}},setAttribute(){},remove(){button.children.splice(button.children.indexOf(this),1);}};}
  button.children.push(node('current'));
  const photos=['a','b','c'].slice(0,count),place={id:'place-a',title:'장소'};
  const c=vm.createContext({page:'course',coverIndex:0,coverIndices:new Map(),findPlace:()=>place,placeCoverPhotos:()=>photos,coverPanel:(photos,label)=>photos[0]+':'+label,
    performance:{now:()=>clock},matchMedia:()=>({matches:reduced}),requestAnimationFrame:fn=>{frames.set(++nextFrame,fn);return nextFrame;},cancelAnimationFrame:id=>frames.delete(id),
    changeCover(_button,delta){c.coverIndex=(c.coverIndex+delta+count)%count;c.coverIndices.set(place.id,c.coverIndex);commits.push(delta);}});
  vm.runInContext(helpers,c);
  return {c,button,frames,commits,advance(time){clock=time;const pending=[...frames.values()];frames.clear();pending.forEach(fn=>fn(time));}};
}
test('drag reveals adjacent covers and settles continuously before committing the next page',()=>{
  const s=setup(),motion=s.c.prepareCoursePhoto(s.button);
  assert.equal(s.button.children.length,3);
  assert.match(s.button.children[1].markup,/c:장소 사진/);assert.match(s.button.children[2].markup,/b:장소 사진/);
  motion.move(-75);
  assert.equal(s.button.children[0].style.transform,'translate3d(-75px,0,0)');
  assert.equal(s.button.children[2].style.transform,'translate3d(225px,0,0)');
  motion.settle(1);assert.equal(s.c.coverIndex,0);
  s.advance(150);assert.equal(s.c.coverIndex,0);assert(s.button.children[0].style.transform!=='translate3d(-75px,0,0)');
  s.advance(700);assert.equal(s.c.coverIndex,1);assert.equal(s.button.children.length,1);assert.equal(s.button.children[0].style.transform,'');
});
test('short or cancelled drags roll back, while an interrupted slide commits only once',()=>{
  const s=setup();let motion=s.c.prepareCoursePhoto(s.button);
  motion.move(-20);motion.settle(0);s.advance(700);assert.equal(s.c.coverIndex,0);assert.deepEqual(s.commits,[]);
  motion=s.c.prepareCoursePhoto(s.button);motion.move(-100);motion.settle(1);s.advance(800);
  s.c.slideCoursePhoto(s.button,-1);assert.equal(s.c.coverIndex,1);s.advance(1500);
  assert.equal(s.c.coverIndex,0);assert.deepEqual(s.commits,[1,-1]);assert.equal(s.button.children.length,1);
});
test('reduced motion changes immediately and a detached carousel cleans up without changing course state',()=>{
  const reduced=setup({reduced:true});reduced.c.slideCoursePhoto(reduced.button,1);
  assert.equal(reduced.c.coverIndex,1);assert.equal(reduced.frames.size,0);assert.equal(reduced.button.children.length,1);
  const s=setup(),motion=s.c.prepareCoursePhoto(s.button);motion.settle(1);s.button.isConnected=false;s.advance(700);
  assert.equal(s.c.coverIndex,0);assert.equal(s.button.children.length,1);
  const single=setup({count:1});assert.equal(single.c.prepareCoursePhoto(single.button),null);assert.equal(single.button.children.length,1);
});
