const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('course.js','utf8');

test('timeline progress follows measured button centers in both directions and after resizing',()=>{
  let centers=[24,184,364];const values={},classes=new Map();
  const buttons=['a','b','c'].map((id,i)=>({dataset:{courseCurrent:id},getBoundingClientRect:()=>({top:100+centers[i]-22,height:44})}));
  const timeline={querySelectorAll:()=>buttons,getBoundingClientRect:()=>({top:100}),classList:{toggle:(name,on)=>classes.set(name,on)},style:{setProperty:(name,value)=>values[name]=value}};
  const context=vm.createContext({currentStopId:'a',document:{querySelector:()=>timeline}});
  vm.runInContext(source.slice(source.indexOf('  function syncTimelineProgress('),source.indexOf('  const coursePhotoMotions=')),context);
  context.syncTimelineProgress();
  assert.equal(values['--timeline-length'],'364px');assert.equal(Number(values['--timeline-progress']),24/364);assert.equal(classes.get('is-progress-ready'),false);
  context.currentStopId='c';context.syncTimelineProgress(true);assert.equal(values['--timeline-progress'],'1');assert.equal(classes.get('is-progress-ready'),true);
  context.currentStopId='b';context.syncTimelineProgress(true);assert.equal(Number(values['--timeline-progress']),184/364);
  centers=[24,210,410];context.syncTimelineProgress();assert.equal(values['--timeline-length'],'410px');assert.equal(Number(values['--timeline-progress']),210/410);assert.equal(classes.get('is-progress-ready'),false);
  context.currentStopId='missing';context.syncTimelineProgress();assert.equal(Number(values['--timeline-progress']),24/410);
});

test('timeline geometry tolerates empty and single-place courses',()=>{
  const values={};let buttons=[];
  const timeline={querySelectorAll:()=>buttons,getBoundingClientRect:()=>({top:0}),classList:{toggle(){}},style:{setProperty:(name,value)=>values[name]=value}};
  const context=vm.createContext({currentStopId:null,document:{querySelector:()=>timeline}});
  vm.runInContext(source.slice(source.indexOf('  function syncTimelineProgress('),source.indexOf('  const coursePhotoMotions=')),context);
  assert.doesNotThrow(()=>context.syncTimelineProgress());
  buttons=[{dataset:{courseCurrent:'a'},getBoundingClientRect:()=>({top:2,height:44})}];context.syncTimelineProgress();
  assert.equal(values['--timeline-length'],'24px');assert.equal(values['--timeline-progress'],'1');
});
