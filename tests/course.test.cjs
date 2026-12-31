const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const PinmapPlaces=require('../place-state.js');
const source = fs.readFileSync(require('node:path').join(__dirname, '../course.js'), 'utf8');
const mapCourseListSource = fs.readFileSync(require('node:path').join(__dirname, '../map-course-list.js'), 'utf8');

test('AI recommendation opens an editable course draft without saving it', async () => {
  const match=source.match(/  async function recommendAi\(form\)\{[\s\S]*?\n  \}\n  document\.addEventListener\('submit'/);
  assert(match);
  const ids=[0,1,2].map(index=>`place:123e4567-e89b-42d3-a456-426614174000:${index}`);
  const places=ids.map(id=>({id})),submit={disabled:false,textContent:''},error={hidden:true,textContent:''};
  let opened=null,closed=false,consent=true,sent=0;
  const context=vm.createContext({
    window:{PinmapAiConsent:{request:async()=>consent,reset(){}}},
    aiRecommending:false,aiController:null,aiCandidates:()=>places,AbortController,page:'courses',
    PinmapAuth:{ready:async()=>({auth:{getSession:async()=>({data:{session:{access_token:'token'}}})}})},
    fetch:async(_url,options)=>{sent++;assert.equal(JSON.parse(options.body).action,'course_recommend');assert.deepEqual(JSON.parse(options.body).place_ids,ids);
      return {ok:true,json:async()=>({title:'추천 코스',reason:'가까운 장소',place_ids:ids,stop_times:['14:00','15:00','16:00']})};},
    document:{querySelector:()=>({open:true,close(){closed=true;}})},
    openCourse:value=>{opened=value;},newId:()=> 'new-course',today:'2026-11-30',
    toast:()=>{},Set,JSON,Number
  });
  vm.runInContext(match[0].replace(/\n  document\.addEventListener\('submit'$/, ''),context);
  const form={elements:{count:{value:'3'},theme:{value:'카페'},start_time:{value:'14:00'},end_time:{value:'18:00'}},querySelectorAll:()=>[{value:'cafe'}],querySelector:selector=>selector==='[type="submit"]'?submit:error};
  await vm.runInContext('recommendAi(form)',Object.assign(context,{form}));
  assert.equal(opened.title,'추천 코스');
  assert.deepEqual([...opened.days[0].map(stop=>stop.id)],ids);
  assert.equal(opened.aiReason,'가까운 장소');
  assert.deepEqual([...opened.days[0].map(stop=>stop.time)],['14:00','15:00','16:00']);
  opened=null;form.querySelectorAll=()=>[];await context.recommendAi(form);assert.equal(opened,null);assert.match(error.textContent,/카테고리/);
  form.querySelectorAll=()=>[{value:'cafe'}];form.elements.end_time.value='13:00';await context.recommendAi(form);assert.equal(opened,null);assert.match(error.textContent,/종료 시간/);
  assert.equal(closed,true);
  consent=false;opened=null;sent=0;form.elements.end_time.value='18:00';await context.recommendAi(form);
  assert.equal(sent,0);assert.equal(opened,null);assert.match(error.textContent,/동의하지 않아/);
});

test('walking route keeps successful legs visible when another leg fails', async () => {
  const drawSource = source.match(/  async function drawWalkingRoute\([\s\S]*?\n  }\n  \/\/ 지도 화면/);
  assert(drawSource, 'course route renderer exists');
  const lines = [];
  const map = { fitBounds() {} };
  const context = {
    fetch: () => {},
    walkingLeg: async (start) => {
      if (start[0] === 2) throw Error('temporary provider failure');
      return { path: [start, [start[0] + 0.1, start[1] + 0.1]], meters: 100 };
    },
    L: { polyline(path) { lines.push(path); return { addTo() {} }; } },
    document: { querySelector() { throw Error('removed route tip must not be queried'); } },
    courseMap: map
  };
  context.map = map;
  const vmContext = vm.createContext(context);
  vm.runInContext(drawSource[0].replace(/\n  \/\/ 지도 화면$/, ''), vmContext);
  const paths = await vm.runInContext('drawWalkingRoute(map, [[1,1],[2,2],[3,3]], {}, "route", () => true)', vmContext);
  assert.equal(lines.length, 1);
  assert.equal(paths.length, 1);
  assert.deepEqual(Array.from(paths[0][0]), [1,1]);
});
const appSource = fs.readFileSync(require('node:path').join(__dirname, '../app.js'), 'utf8');
const formatDaySource = appSource.match(/^const fmtDay = .+;$/m)?.[0];
if (!formatDaySource) throw Error('app.js no longer defines fmtDay');

function app(seed = {}, development = false) {
  const storage = new Map(Object.entries(seed));
  const listeners = {};
  let failSave = false;
  const context = vm.createContext({
    PM_ENV: { development },
    PinmapPlaces, PinmapCategories: require('../categories.js'),
    crypto: { randomUUID: require('node:crypto').randomUUID },
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => { if (failSave && key === 'pinmap-courses-v1') throw Error('quota'); storage.set(key, value); },
      removeItem: key => storage.delete(key)
    },
    items: [1, 4, 8].map(id => ({ id, title: `Place ${id}`, address: 'Seoul', art: 'cafe', type: '맛집/카페' })),
    isPlace: () => true, esc: value => String(value), icon: () => '', dtAiSparkIcon: () => '',
    page: 'courses', pageName: {}, pages: {},
    document: { addEventListener: (type, fn) => (listeners[type] ??= []).push(fn), querySelector: () => null, querySelectorAll: () => [], body: { classList: { remove() {} } } },
    window: { addEventListener() {}, scrollY: 0, scrollTo() {}, open: url => { context.openedMap = url; } },
    openDetail: (id, trigger) => { context.openedContent = {id, trigger}; },
    render() {}, requestAnimationFrame: fn => fn(), cancelAnimationFrame() {}, setTimeout, clearTimeout,
    toast: message => { context.message = message; },
    go: page => { context.page = page; }
  });
  // app.html loads app.js before course.js; mirror that shared date helper here.
  vm.runInContext(formatDaySource, context);
  vm.runInContext(mapCourseListSource, context);
  vm.runInContext(source, context);
  return {
    context, storage,
    fail: () => { failSave = true; },
    html: page => context.pages[page](),
    async click(attribute, value = '') {
      const datasetKey = attribute.slice(5).replace(/-([a-z])/g, (_, char) => char.toUpperCase());
      const button = { dataset: { [datasetKey]: value }, hasAttribute: name => name === attribute };
      const event = { preventDefault() {}, target: { closest: selectors => selectors.split(',').some(selector => selector === `[${attribute}]`) ? button : null } };
      for (const fn of listeners.click) await fn(event);
    },
    input(title) { for (const fn of listeners.input ?? []) fn({ target: { dataset: { courseField: 'title' }, value: title } }); },
    keydown(event) { for (const fn of listeners.keydown ?? []) fn(event); }
  };
}

test('reordering a place finishes immediately without a done button or blocking post links', async () => {
  const a=app();
  await a.click('data-course-new');
  await a.click('data-course-add','place:1:0');
  await a.click('data-course-add','place:8:0');
  const handle={hasAttribute:name=>name==='data-course-drag'};
  handle.closest=selector=>selector==='[data-course-id]'?{dataset:{courseId:'place:8:0'}}:handle;
  a.keydown({key:'ArrowUp',target:handle,preventDefault(){}});
  const html=a.html('course');
  assert.ok(html.indexOf('data-course-id="place:8:0"')<html.indexOf('data-course-id="place:1:0"'));
  assert.doesNotMatch(html,/course-edit-bar|data-course-done|is-editing/);
  await a.click('data-course-stop','place:8:0');
  assert.equal(a.context.openedContent.id,8);
});

test('new course stays a draft until Save; reload and editing update the existing entry', async () => {
  const a = app();
  assert.match(a.html('courses'), /예정된 코스가 없어요.*코스 추가하기.*지난 코스/s);
  await a.click('data-course-new');
  assert.equal(a.context.page, 'course');
  await a.click('data-course-save');
  assert.equal(a.context.page, 'course');
  assert.match(a.context.message, /한 곳 이상/);
  a.input('Weekend');
  await a.click('data-course-add', 'place:1:0');
  await a.click('data-course-add', 'place:1:0');
  await a.click('data-course-add', 'place:8:0');
  assert.equal(a.storage.has('pinmap-courses-v1'), false);
  await a.click('data-course-save');
  assert.equal(a.context.page, 'courses');
  let saved = JSON.parse(a.storage.get('pinmap-courses-v1'));
  assert.deepEqual(saved[0].days[0].map(stop => stop.id), ['place:1:0', 'place:8:0']);
  assert.equal(a.storage.has('pinmap-course-draft-v1'), false);
  const reloaded = app(Object.fromEntries(a.storage));
  assert.match(reloaded.html('courses'), /Weekend/);
  await reloaded.click('data-course-open', saved[0].id);
  reloaded.input('Updated');
  assert.equal(JSON.parse(reloaded.storage.get('pinmap-courses-v1'))[0].title, 'Weekend');
  await reloaded.click('data-course-save');
  saved = JSON.parse(reloaded.storage.get('pinmap-courses-v1'));
  assert.equal(saved.length, 1);
  assert.equal(saved[0].title, 'Updated');
});

test('saved courses use the map course sections and open their existing course', async () => {
  const seed = [
    { id: 'future', title: '앞으로 갈 곳', date: '2099-12-01', days: [[{ id: 'place:1:0', time: '09:00' }]] },
    { id: 'past', title: '다녀온 곳', date: '2020-01-01', days: [[{ id: 'place:4:0', time: '10:00' }]] }
  ];
  const a = app({ 'pinmap-courses-v1': JSON.stringify(seed) });
  const html = a.html('courses');
  assert.match(html, /앞으로 갈 코스 <span>1<\/span>/);
  assert.match(html, /지난 코스 <span>1<\/span>/);
  assert.match(html, /lm-drawn-course-card/);
  assert.match(html, /data-course-open="future"/);
  assert.match(html, /data-course-map="past"/);
  assert.doesNotMatch(html, /D\+/);
  assert.doesNotMatch(html, /cx-plan|코스 2개|나만의 동선을/);
  await a.click('data-course-open', 'future');
  assert.equal(a.context.page, 'course');
});

test('legacy days merge into one ordered course without losing places or original storage', async () => {
  const old = JSON.stringify({ title: 'Legacy', date: '2026-10-19', friends: ['Name'], days: [[{ id: 1, time: '10:00' }], [{ id: 4, time: '12:00' }]] });
  const a = app({ 'pinmap-course-v2': old });
  const saved = JSON.parse(a.storage.get('pinmap-courses-v1'));
  assert.equal(saved.length, 1);
  assert.equal(saved[0].days.length, 1);
  assert.deepEqual(saved[0].days[0].map(stop => stop.id), ['place:1:0', 'place:4:0']);
  assert.equal(a.storage.get('pinmap-course-v2'), old);
  assert.equal(saved[0].friends, undefined);
  await a.click('data-course-open', saved[0].id);
  assert.doesNotMatch(a.html('course'), /일차|data-course-day|data-course-add-day/);
  assert.doesNotMatch(a.html('course'), /course-friends|course-companions|course-card-summary/);
  const reloaded = app(Object.fromEntries(a.storage));
  assert.match(reloaded.html('courses'), /lm-drawn-course-card/);
});

test('save failure keeps the draft and does not claim success', async () => {
  const a = app();
  await a.click('data-course-new');
  await a.click('data-course-add', 'place:1:0');
  a.fail();
  await a.click('data-course-save');
  assert.equal(a.context.page, 'course');
  assert.match(a.context.message, /저장하지 못/);
  assert.equal(a.storage.has('pinmap-courses-v1'), false);
  assert.equal(a.storage.has('pinmap-course-draft-v1'), true);
});

test('new courses start empty without a resume action; existing saved courses remain', async () => {
  const a = app();
  await a.click('data-course-new'); await a.click('data-course-add', 'place:1:0'); await a.click('data-course-save');
  await a.click('data-course-new'); a.input('Unfinished'); await a.click('data-course-add', 'place:4:0');
  const reloaded = app(Object.fromEntries(a.storage));
  assert.doesNotMatch(reloaded.html('courses'), /이어서|course-resume/);
  await reloaded.click('data-course-new');
  assert.doesNotMatch(reloaded.html('course'), /Unfinished|Place 4/);
  await reloaded.click('data-course-add', 'place:8:0'); await reloaded.click('data-course-save');
  const saved = JSON.parse(reloaded.storage.get('pinmap-courses-v1'));
  assert.equal(saved.length, 2);
  assert.deepEqual(saved.map(course => course.days[0].map(stop => stop.id)), [['place:8:0'], ['place:1:0']]);
});

test('existing multi-day courses become a single editable list with unique places', async () => {
  const seed = [{id:'old',title:'Old',date:'2026-10-19',days:[[{id:1,time:'10:00'}],[{id:4,time:'11:00'},{id:1,time:'12:00'}]]}];
  const a = app({'pinmap-courses-v1':JSON.stringify(seed)});
  await a.click('data-course-open', 'old');
  assert.doesNotMatch(a.html('course'), /일차|course-days/);
  await a.click('data-course-save');
  const saved = JSON.parse(a.storage.get('pinmap-courses-v1'));
  assert.equal(saved[0].days.length, 1);
  assert.deepEqual(saved[0].days[0].map(stop=>stop.id), ['place:1:0','place:4:0']);
});

test('map creation opens a fresh editor directly and preserves saved courses', async () => {
  const a = app();
  await a.click('data-course-new'); await a.click('data-course-add', 'place:1:0'); await a.click('data-course-save');
  a.context.page='map';
  await a.click('data-course-new');
  assert.equal(a.context.page, 'course');
  assert.match(a.html('course'), /코스가 비어/);
  assert.equal(JSON.parse(a.storage.get('pinmap-courses-v1')).length, 1);
});

test('disconnected initial mode neither loads nor overwrites stored development courses',async()=>{
  const payload=JSON.stringify([{id:'stored-dev',title:'Stored course',date:'2026-10-28',days:[[{id:1,time:'10:00'}]]}]);
  const originalDraft=JSON.stringify({title:'Existing draft'});
  const current=app({'pinmap.dev.courses.v1':payload,'pinmap.dev.course-draft.v1':originalDraft},true);
  assert(current.html('courses').includes('예정된 코스가 없어요.'));
  assert(!current.html('courses').includes('Stored course'));
  await current.click('data-course-new');
  assert.equal(current.context.page,'course');
  assert.equal(current.storage.get('pinmap.dev.courses.v1'),payload);
  assert.equal(current.storage.get('pinmap.dev.course-draft.v1'),originalDraft);
});

test('one saved post contributes two separately selectable course places',async()=>{
  const a=app();
  a.context.items.push({id:20,backendId:'post-20',title:'카페 모음',type:'맛집/카페',
    mapLocations:[
      {name:'첫 카페',address:'서울 첫길 1',coordinates:{lat:37.5,lng:127.01}},
      {name:'둘째 카페',address:'서울 둘길 2',coordinates:{lat:37.51,lng:127.02}}
    ]});
  await a.click('data-course-new');
  await a.click('data-course-add','place:post-20:0');
  await a.click('data-course-add','place:post-20:1');
  assert.match(a.html('course'),/첫 카페/);
  assert.match(a.html('course'),/둘째 카페/);
  await a.click('data-course-save');
  const saved=JSON.parse(a.storage.get('pinmap-courses-v1'));
  assert.deepEqual(saved[0].days[0].map(stop=>stop.id),['place:post-20:0','place:post-20:1']);
});

test('drawn map course preview shows each saved stop photo beside its route point',()=>{
  const seed=[{id:'route-1',title:'성수 코스',date:'2026-10-11',days:[[{id:'place:1:0',time:'09:00'},{id:'place:4:0',time:'11:00'}]]}];
  const a=app({'pinmap-courses-v1':JSON.stringify(seed)});
  a.context.items[0].photo='https://example.com/first.jpg';
  a.context.items[1].photo='https://example.com/second.jpg';
  const icons=[];
  const map={setView(){return this},fitBounds(){},getSize:()=>({x:158,y:150}),
    latLngToContainerPoint:point=>({x:point[1]<127.045?35:120,y:point[1]<127.045?35:110}),
    attributionControl:{remove(){}},remove(){}};
  const layer=()=>({addTo(){}});
  const L={map:()=>map,polyline:layer,circleMarker:layer,divIcon:options=>options,
    marker:(point,options)=>{icons.push(options.icon);return layer()}};
  a.context.L=L;a.context.window.L=L;
  a.context.window.attachPinmapBasemap=()=>{};
  a.context.window.PinmapMapProviders={placeProvider:()=> 'naver'};
  a.context.document.querySelectorAll=selector=>selector==='[data-course-map]'?[{
    classList:{contains:className=>className==='lm-drawn-course-map'},dataset:{courseMap:'route-1'}
  }]:[];
  a.context.window.mountCourseThumbnails();
  assert.equal(icons.length,2);
  assert(icons.every(icon=>icon.className==='course-preview-marker'));
  assert.match(icons[0].html,/first\.jpg/);
  assert.match(icons[1].html,/second\.jpg/);
  icons.forEach((icon,index)=>{
    const top=[35,110][index]-icon.iconAnchor[1];
    assert(top>=4&&top+28<=146);
    assert(Math.abs(icon.iconAnchor[1])>=9);
  });
});

test('course covers deduplicate the lead photo and cycle both ways with matching dots', () => {
  const helper=source.slice(source.indexOf('  const coverPhotos='),source.indexOf('  function selectCurrentStop'));
  const place={id:'p',title:'장소',photo:'https://example.test/a.jpg',sourceItem:{photos:['https://example.test/a.jpg','https://example.test/b.jpg','https://example.test/c.jpg']}};
  const context=vm.createContext({PM_ENV:{placeholderImage:'placeholder'},thumbnail:p=>p.photo,findPlace:()=>place,coverIndices:new Map(),esc:v=>v});
  vm.runInContext(helper,context);
  context.place=place;
  assert.deepEqual([...vm.runInContext('coverPhotos(place)',context)],['https://example.test/a.jpg','https://example.test/b.jpg','https://example.test/c.jpg']);
  const panel={},active=[false,false,false],attributes={};
  const button={dataset:{coursePhotoNext:'p'},querySelector:()=>panel,querySelectorAll:()=>active.map((_,i)=>({classList:{toggle(_name,value){active[i]=value;}}})),setAttribute(name,value){attributes[name]=value;}};
  context.button=button;
  vm.runInContext('changeCover(button,-1)',context);
  assert.match(panel.outerHTML,/https:\/\/example.test\/c.jpg/);
  assert.match(panel.outerHTML,/is-single/);
  assert.deepEqual(active,[false,false,true]);
  assert.match(attributes['aria-label'],/3 \/ 3/);
  vm.runInContext('changeCover(button)',context);
  assert.match(panel.outerHTML,/https:\/\/example.test\/a.jpg/);
  assert.deepEqual(active,[true,false,false]);
  assert.match(attributes['aria-label'],/1 \/ 3/);
  place.sourceItem.photo='https://example.test/same-cover-480.jpg';
  place.sourceItem.photos=['https://example.test/same-cover-720.jpg'];
  assert.deepEqual([...vm.runInContext('coverPhotos(place)',context)],['https://example.test/same-cover-720.jpg'],'the separately encoded lead is not prepended to the gallery');
  place.sourceItem.photos=[];
  assert.deepEqual([...vm.runInContext('coverPhotos(place)',context)],['https://example.test/same-cover-480.jpg'],'the original cover remains the fallback without a gallery');
  place.sourceItem.photos=['invalid'];
  assert.deepEqual([...vm.runInContext('coverPhotos(place)',context)],['https://example.test/same-cover-480.jpg']);
});

test('course map covers avoid route lines, solid stop dots and other covers',()=>{
  const context=vm.createContext({});
  vm.runInContext(source.slice(source.indexOf('  function coursePhotoLayout('),source.indexOf('  // 지도 화면의 장소 핀')),context);
  const points=[{x:80,y:140},{x:220,y:70},{x:270,y:170}];
  const route=[points[0],{x:160,y:140},{x:160,y:70},points[1],{x:250,y:70},{x:250,y:170},points[2]];
  const boxes=context.coursePhotoLayout(points,[route],354,216);
  const offscreen=context.coursePhotoLayout([{x:-100,y:80}],[],354,216)[0];
  assert.equal(offscreen.x,-124,'panning away does not pin offscreen covers to the map edge');
  const inside=(box,p)=>p.x>=box.x&&p.x<=box.x+48&&p.y>=box.y&&p.y<=box.y+48;
  boxes.forEach((box,i)=>{
    assert(box.x>=8&&box.x+48<=346&&box.y>=8&&box.y+48<=208,'cover fits map bounds');
    points.forEach(point=>assert(!inside(box,point),'stop dots stay visible'));
    route.slice(1).forEach((end,j)=>{const start=route[j];for(let step=0;step<=100;step++)assert(!inside(box,{x:start.x+(end.x-start.x)*step/100,y:start.y+(end.y-start.y)*step/100}),'route stays visible');});
    boxes.slice(0,i).forEach(other=>assert(!(box.x<other.x+48&&box.x+48>other.x&&box.y<other.y+48&&box.y+48>other.y),'covers do not overlap'));
  });
});

test('stop cover swipes navigate both ways and ignore vertical, short and cancelled gestures', () => {
  const listeners={},panel={style:{}};
  let coverMoves=0,clock=0;
  const button={isConnected:true,setPointerCapture(){}};
  const context=vm.createContext({page:'course',suppressClickUntil:0,performance:{now:()=>clock+=200},coursePhotoMotions:new WeakMap(),document:{addEventListener:(type,fn)=>listeners[type]=fn}});
  context.prepareCoursePhoto=()=>({width:300,move:dx=>panel.style.transform=`translateX(${dx}px)`,settle:delta=>{panel.style.transform='';coverMoves+=delta;}});
  vm.runInContext(source.slice(source.indexOf('  let photoSwipe='),source.indexOf('  const stopTime=')),context);
  const event=(x,y=0)=>({target:{closest:()=>button},button:0,isPrimary:true,pointerId:1,clientX:x,clientY:y,cancelable:true,preventDefault(){}});
  const swipe=(x,y=0,end='pointerup')=>{listeners.pointerdown(event(0));listeners.pointermove(event(x,y));listeners[end](event(x,y));};
  swipe(-80);assert.equal(coverMoves,1);assert(context.suppressClickUntil>Date.now());
  swipe(80);assert.equal(coverMoves,0);
  swipe(-80,100);assert.equal(coverMoves,0);
  swipe(-15);assert.equal(coverMoves,0);
  swipe(-80,0,'pointercancel');assert.equal(coverMoves,0);
  context.performance.now=()=>clock+=1;
  swipe(-20);assert.equal(coverMoves,1,'a short fast flick advances like the home carousel');
  assert.equal(panel.style.transform,'');
  const wheelMoves=[];context.slideCoursePhoto=(_button,delta)=>wheelMoves.push(delta);
  listeners.wheel({...event(0),deltaX:80,deltaY:2});
  context.performance.now=()=>clock+=500;
  listeners.wheel({...event(0),deltaX:-80,deltaY:2});
  listeners.wheel({...event(0),deltaX:2,deltaY:80});
  assert.deepEqual(wheelMoves,[1,-1],'horizontal trackpad input changes photos while vertical scrolling is left alone');
});

test('cover panels limit multiple portraits and use the same image behind a single cover',()=>{
  const context=vm.createContext({thumbnail:p=>p.photo,coverIndices:new Map(),esc:String});
  vm.runInContext(source.slice(source.indexOf('  const coverPhotos='),source.indexOf('  function selectCurrentStop')),context);
  const photos=['https://example.test/a.jpg','https://example.test/b.jpg','https://example.test/c.jpg','https://example.test/d.jpg'];
  context.place={photo:photos[0],sourceItem:{photos}};
  assert.equal(vm.runInContext('coverPhotos(place).length',context),3);
  const markup=context.coverPanel(photos,'장소');
  assert.equal((markup.match(/class="cx-photo-tile"/g)||[]).length,3);
  const single=context.coverPanel([photos[0]],'장소');
  assert.match(single,/is-single/);
  assert.equal((single.match(/https:\/\/example.test\/a.jpg/g)||[]).length,2);
});

test('timeline selection updates route styling without moving the map',()=>{
  const current=[],past=[],aria=[];
  const rows=['a','b','c'].map((id,i)=>({dataset:{courseId:id},classList:{toggle(name,value){(name==='is-current'?current:past)[i]=value;}},querySelector:()=>({setAttribute(_name,value){aria[i]=value;},removeAttribute(){aria[i]=null;}})}));
  let updates=0;
  const context=vm.createContext({currentStopId:null,courseMap:null,courseRouteSegments:[],dayStops:()=>[],updateCourseMapSelection:()=>updates++,document:{querySelectorAll:()=>rows,querySelector:()=>null}});
  vm.runInContext(source.slice(source.indexOf('  function selectCurrentStop('),source.indexOf('  const coursePhotoMotions=')),context);
  context.selectCurrentStop('b');
  assert.equal(context.currentStopId,'b');assert.equal(updates,0);
  assert.deepEqual(current,[false,true,false]);assert.deepEqual(past,[true,false,false]);assert.equal(aria[1],'step');
});


test('course covers open their source post while addresses search the place name on Naver', async () => {
  const a=app();
  a.context.items.push({id:20,backendId:'post-20',title:'카페 모음',type:'맛집/카페',mapLocations:[
    {name:'첫 카페',address:'서울 첫길 1',coordinates:{lat:37.5,lng:127.01}},
    {name:'둘째 카페',address:'서울 둘길 2',coordinates:{lat:37.51,lng:127.02}}
  ]});
  await a.click('data-course-new');
  await a.click('data-course-add','place:post-20:0');
  await a.click('data-course-add','place:post-20:1');
  assert.match(a.html('course'),/data-course-address="place:post-20:1"/);
  await a.click('data-course-photo-next','place:post-20:1');
  assert.equal(a.context.openedContent.id,20,'uses the parent post, not the extracted place id');
  assert.equal(a.context.window.pmDetailPlace,null);
  assert.equal(a.context.openedMap,undefined,'cover click does not open a map');
  a.context.openedContent=null;
  await a.click('data-course-stop','place:post-20:1');
  assert.equal(a.context.openedContent.id,20,'title and card body also open the source post');
  assert.equal(a.context.openedMap,undefined);
  a.context.openedContent=null;
  await a.click('data-course-address','place:post-20:1');
  assert.equal(a.context.openedMap,`https://map.naver.com/p/search/${encodeURIComponent('둘째 카페')}`);
  assert.equal(a.context.openedContent,null,'address click does not also open the post');
});


test('course map photo badges open the original post without launching a map search', async () => {
  const a=app();
  await a.click('data-course-new');
  await a.click('data-course-add','place:1:0');
  const markers=[];
  const map={setView(){return this},createPane:()=>({style:{}}),on(){},invalidateSize(){},
    getSize:()=>({x:354,y:216}),latLngToContainerPoint:()=>({x:177,y:108})};
  const layer=()=>({addTo(){return this}});
  const L={map:()=>map,control:{zoom:layer},circleMarker:layer,divIcon:options=>options,
    marker:(_point,options)=>{const marker={...layer(),options,setIcon(){},on(_event,handler){this.click=handler;return this}};markers.push(marker);return marker}};
  a.context.L=L;a.context.window.L=L;
  a.context.window.attachPinmapBasemap=()=>{};
  a.context.window.PinmapMapProviders={placeProvider:()=> 'naver'};
  a.context.document.getElementById=()=>({});
  a.context.window.mountCourseMap();
  assert.equal(markers.length,1);
  assert.match(markers[0].options.title,/게시물 상세 보기/);
  markers[0].click({originalEvent:{target:{}}});
  assert.equal(a.context.openedContent.id,1);
  assert.equal(a.context.openedMap,undefined);
});


test('route emphasis stops at the selected destination and resets when going back',()=>{
  const styles=[null,null,null];
  const context=vm.createContext({currentStopId:null,courseMap:null,dayStops:()=>['a','b','c','d'].map(id=>({id})),
    cssVar:name=>name==='--color-on-surface'?'#333333':'#6c6c6c',
    courseRouteSegments:['b','c','d'].map((endId,i)=>({endId,layer:{setStyle:style=>styles[i]=style}}))});
  vm.runInContext(source.slice(source.indexOf('  function courseRouteGray('),source.indexOf('  function syncTimelineProgress(')),context);
  context.updateCourseRouteProgress();
  assert.deepEqual(styles.map(style=>style.weight),[2.5,2.5,2.5]);
  context.currentStopId='c';context.updateCourseRouteProgress();
  assert.deepEqual(styles.map(style=>style.weight),[4.5,4.5,2.5]);
  assert.deepEqual(styles.map(style=>style.color),['#4d4d4d','#4d4d4d','#737373']);
  context.currentStopId='a';context.updateCourseRouteProgress();
  assert.deepEqual(styles.map(style=>style.weight),[2.5,2.5,2.5]);
  context.currentStopId='d';context.updateCourseRouteProgress();
  assert.deepEqual(styles.map(style=>style.weight),[4.5,4.5,4.5]);
});


test('selected route SVG gradients join continuously and stay anchored after zoom',()=>{
  let svg,scale=1,serial=0;const styles=[];
  const node=()=>({children:[],attrs:{},ownerSVGElement:svg,setAttribute(k,v){this.attrs[k]=String(v)},append(n){this.children.push(n)}});
  svg={defs:null,querySelector(){return this.defs},insertBefore(n){this.defs=n}};
  const segments=['b','c'].map((endId,i)=>({endId,length:i?3:1,path:[[i,0],[i+1,1]],layer:{getElement:()=>({ownerSVGElement:svg}),setStyle:style=>styles[i]=style}}));
  const context=vm.createContext({currentStopId:'b',courseRouteSegments:segments,
    courseMap:{latLngToLayerPoint:p=>({x:p[0]*scale,y:p[1]*scale})},
    dayStops:()=>['a','b','c'].map(id=>({id})),document:{createElementNS:node},crypto:{randomUUID:()=>String(++serial)}});
  vm.runInContext(source.slice(source.indexOf('  function courseRouteGray('),source.indexOf('  function syncTimelineProgress(')),context);
  context.updateCourseRouteProgress();
  assert.match(styles[0].color,/^url\(#course-route-/);assert.equal(styles[1].color,'#737373');
  assert.equal(segments[0].gradient.children[0].attrs['stop-color'],'#b4b4b4');
  assert.equal(segments[0].gradient.children[1].attrs['stop-color'],'#4d4d4d');
  context.currentStopId='c';context.updateCourseRouteProgress();
  assert.equal(segments[0].gradient.children[1].attrs['stop-color'],segments[1].gradient.children[0].attrs['stop-color']);
  assert.equal(segments[1].gradient.children[1].attrs['stop-color'],'#4d4d4d');
  assert.equal(segments[0].gradient.attrs.gradientUnits,'userSpaceOnUse');
  const before=Number(segments[1].gradient.attrs.x2);scale=2;context.updateCourseRouteProgress();
  assert.equal(Number(segments[1].gradient.attrs.x2),before*2);
  assert.equal(svg.defs.children.length,2,'selection and zoom reuse each gradient');
  context.currentStopId='a';context.updateCourseRouteProgress();
  assert.deepEqual(styles.map(s=>s.weight),[2.5,2.5]);
  assert(styles.every(s=>s.color==='#737373'),'unselected routes do not retain a gradient');
});


test('course retains addressless extracted places with a Naver search fallback and no fabricated map point',async()=>{
  const a=app();a.context.items.push({id:90,backendId:'post-90',title:'카페 모음',type:'맛집/카페',extractionPlaces:[{name:'플래드커피',address:''}]});
  await a.click('data-course-new');await a.click('data-course-add','place:post-90:unlocated:0');
  const html=a.html('course');assert.match(html,/>네이버 지도 검색<\/a>/);assert.match(html,/플래드커피/);
  assert.equal(a.context.window.PinmapCourses.list().length,0,'adding does not automatically save a course');
  await a.click('data-course-address','place:post-90:unlocated:0');
  assert.equal(a.context.openedMap,'https://map.naver.com/p/search/'+encodeURIComponent('플래드커피'));
  await a.click('data-course-save');
  assert.equal(JSON.parse(a.storage.get('pinmap-courses-v1'))[0].days[0][0].id,'place:post-90:unlocated:0');
});
