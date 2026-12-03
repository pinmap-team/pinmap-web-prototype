const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../course.js'),'utf8');

test('course map selection enlarges only the selected cover and point, retained after map movement',()=>{
  const markers=[],circles=[],events={},panes={};let routeStyle;
  function element(){const classes=new Set(),attrs={};return {classes,attrs,classList:{toggle(name,on){if(on)classes.add(name);else classes.delete(name);}},setAttribute(k,v){attrs[k]=v;},removeAttribute(k){delete attrs[k];}};}
  const map={setView(){return this;},fitBounds(){},remove(){},invalidateSize(){},getSize:()=>({x:354,y:216}),
    latLngToContainerPoint:point=>({x:point[0],y:point[1]}),createPane(name){return panes[name]={style:{}};},on(names,fn){names.split(' ').forEach(name=>events[name]=fn);}};
  const places=[{id:'a',title:'첫 장소',point:[80,80]},{id:'b',title:'둘째 장소',point:[220,120]}];
  const context=vm.createContext({courseMap:null,currentStopId:null,updateCourseMapSelection:null,course:{id:'course'},
    document:{getElementById:()=>({})},requestAnimationFrame(){},icon:()=>'',cssVar:()=> '#6c6c6c',
    dayStops:()=>places.map(p=>({id:p.id})),findPlace:id=>places.find(p=>p.id===id),sameMapRegion:stops=>stops,coordinates:p=>p.point,
    photoPin:()=>'<span>cover</span>',coursePhotoLayout:points=>points.map(p=>({x:p.x-24,y:p.y-24})),openStopDetail(){},
    drawWalkingRoute:async(_map,_points,style)=>{routeStyle=style;return [];},window:{attachPinmapBasemap(){}},
    L:{map:()=>map,control:{zoom:()=>({addTo(){}})},divIcon:options=>options,
      circleMarker(_point,options){const layer={...options,addTo(){circles.push(this);return this;},setRadius(value){this.radius=value;},setStyle(value){Object.assign(this,value);}};return layer;},
      marker(_point,options){const marker={options,el:element(),on(){return this;},addTo(){markers.push(this);return this;},getElement(){return this.el;},setIcon(value){this.options.icon=value;this.el=element();},setZIndexOffset(value){this.offset=value;}};return marker;}}
  });
  context.window.L=context.L;
  vm.runInContext(source.slice(source.indexOf('  window.unmountCourseMap='),source.indexOf('  const renderInPlace=')),context);
  context.window.mountCourseMap();
  assert(markers[0].el.classes.has('is-current'));assert(!markers[1].el.classes.has('is-current'));
  context.currentStopId='b';context.updateCourseMapSelection();
  assert(!markers[0].el.classes.has('is-current'));assert(markers[1].el.classes.has('is-current'));
  assert.equal(markers[1].el.attrs['aria-current'],'location');assert.equal(markers[1].offset,1000);
  assert.equal(circles[0].radius,9);assert.equal(circles[1].radius,11);
  assert.equal(circles[3].radius,4);assert.equal(circles[1].fillOpacity,1);
  assert.equal(panes['course-points'].style.zIndex,'450');
  assert.equal(routeStyle.weight,1.5);assert.equal(routeStyle.color,'#6c6c6c');
  events.moveend();assert(markers[1].el.classes.has('is-current'),'recreated cover keeps the selected style after map movement');
  context.window.unmountCourseMap();assert.equal(context.updateCourseMapSelection,null);
});
