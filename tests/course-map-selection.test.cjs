const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../course.js'),'utf8');

test('course map photos stay fixed and all points stay uniform independently of timeline selection',()=>{
  const markers=[],circles=[],events={},panes={};let routeStyle;const container={};let shift=0,size={x:354,y:216};
  function element(){const classes=new Set(),attrs={};return {classes,attrs,style:{setProperty(k,v){this[k]=v;}},classList:{toggle(name,on){if(on)classes.add(name);else classes.delete(name);}},setAttribute(k,v){attrs[k]=v;},removeAttribute(k){delete attrs[k];}};}
  const map={setView(){return this;},fitBounds(){},remove(){},invalidateSize(){},getSize:()=>({...size}),
    getContainer:()=>container,latLngToContainerPoint:point=>({x:point[0]+shift,y:point[1]+shift}),createPane(name,parent){return panes[name]={style:{},parent,classList:{add(){}}};},on(names,fn){names.split(' ').forEach(name=>events[name]=fn);}};
  const places=[{id:'a',title:'첫 장소',point:[80,80]},{id:'b',title:'둘째 장소',point:[220,120]}];
  const context=vm.createContext({courseMap:null,currentStopId:null,course:{id:'course'},
    courseTimelineObserver:null,syncTimelineProgress(){},document:{getElementById:()=>({}),querySelector:()=>null},requestAnimationFrame(){},icon:()=>'',cssVar:()=> '#6c6c6c',
    dayStops:()=>places.map(p=>({id:p.id})),findPlace:id=>places.find(p=>p.id===id),sameMapRegion:stops=>stops,coordinates:p=>p.point,
    photoPin:()=>'<span>cover</span>',coursePhotoLayout:points=>points.map(p=>({x:p.x-24,y:p.y-24})),openStopMap(){},
    drawWalkingRoute:async(_map,_points,style)=>{routeStyle=style;return [];},window:{attachPinmapBasemap(){}},
    L:{map:()=>map,control:{zoom:()=>({addTo(){}})},divIcon:options=>options,
      circleMarker(_point,options){const layer={...options,addTo(){circles.push(this);return this;},setRadius(value){this.radius=value;},setStyle(value){Object.assign(this,value);}};return layer;},
      marker(_point,options){const marker={options,el:element(),on(){return this;},addTo(){markers.push(this);return this;},getElement(){return this.el;},setIcon(value){this.options.icon=value;this.el=element();},setZIndexOffset(value){this.offset=value;}};return marker;}}
  });
  context.window.L=context.L;
  vm.runInContext(source.slice(source.indexOf('  window.unmountCourseMap='),source.indexOf('  const renderInPlace=')),context);
  context.window.mountCourseMap();
  assert(markers.every(marker=>!marker.el.classes.has('is-current')));
  context.currentStopId='b';
  assert.deepEqual(markers.map(m=>Array.from(m.options.icon.iconSize)),[[48,48],[48,48]]);
  assert(markers.every(marker=>!marker.el.attrs['aria-current']&&marker.offset===undefined));
  assert.deepEqual(circles.slice(0,2).map(c=>[c.radius,c.fillOpacity,c.fillColor]),[[7,.15,'#000000'],[7,.15,'#000000']]);
  assert.deepEqual(circles.slice(2).map(c=>[c.radius,c.fillOpacity]),[[3.5,1],[3.5,1]]);
  assert.equal(panes['course-points'].style.zIndex,'450');
  assert.equal(routeStyle.weight,1.5);assert.equal(routeStyle.color,'#6c6c6c');
  assert.equal(panes['course-photos'].parent,container);
  assert(markers.every(m=>m.options.pane==='course-photos'));
  assert.equal(events.moveend,undefined);assert.equal(events.zoomend,undefined);
  const fixed=markers.map(m=>[m.el.style['--course-photo-x'],m.el.style['--course-photo-y']]);
  shift=100;events.resize();assert.deepEqual(markers.map(m=>[m.el.style['--course-photo-x'],m.el.style['--course-photo-y']]),fixed);
  size={x:708,y:432};events.resize();
  assert.deepEqual(markers.map(m=>[parseFloat(m.el.style['--course-photo-x']),parseFloat(m.el.style['--course-photo-y'])]),fixed.map(pair=>pair.map(v=>parseFloat(v)*2)));
  assert(markers.every(marker=>!marker.el.classes.has('is-current')));
  context.window.unmountCourseMap();assert.equal(context.courseTimelineObserver,null);
});
