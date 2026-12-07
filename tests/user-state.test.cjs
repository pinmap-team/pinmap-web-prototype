const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');const vm=require('node:vm');
const State=require('../user-state.js');
function server(){
 let current='a',fail=false,slow=null;
 const users={a:{id:'a',user_metadata:{pinmap_favorites:['keep'],pinmap_collections:{names:['keep']}}},b:{id:'b',user_metadata:{}}};
 const client={auth:{getUser:async()=>({data:{user:structuredClone(users[current])}}),updateUser:async({data})=>{if(slow)await slow;if(fail)throw Error('offline');Object.assign(users[current].user_metadata,structuredClone(data));return {data:{user:structuredClone(users[current])}};}}};
 return {client,users,switch:id=>{current=id},fail:(value=true)=>{fail=value},pause:p=>{slow=p}};
}
test('settings whitelist retains addresses and preferences without importing account identity or billing',()=>{
 const value=State.normalize({settings:{places:['학교','학교'],placeLabels:{학교:'학교',__proto__:{evil:1}},placeDetails:{학교:{address:'서울',memo:'메모',lat:37,lng:127}},notiDeadline:true,avatar:'secret',active:true},preferences:['cafe'],appearance:'dark'});
 assert.deepEqual(value.settings.places,['학교']);assert.equal(value.settings.placeDetails.학교.lat,37);assert.equal(value.settings.notiDeadline,true);
 assert.equal(value.settings.active,undefined);assert.equal(value.settings.avatar,undefined);assert.equal({}.evil,undefined);
 assert.equal(State.normalize({settings:{placeDetails:{bad:{lat:99}}}}).settings.placeDetails.bad,undefined);
 assert.equal(State.normalize({onboardingDone:true}).onboardingDone,true);
 assert.equal(State.normalize({onboardingDone:'true'}).onboardingDone,false);
});
test('custom collection icons and purchase links survive account settings without unsafe URLs',()=>{
 const value=State.normalize({settings:{customFolderIcons:{여행:'travel',나쁜값:'<svg>'},purchaseLinks:{post:'https://shop.example/item?x=1',unsafe:'javascript:alert(1)'}}});
 assert.equal(value.settings.customFolderIcons.여행,'travel');
 assert.equal(value.settings.customFolderIcons.나쁜값,undefined);
 assert.equal(value.settings.purchaseLinks.post,'https://shop.example/item?x=1');
 assert.equal(value.settings.purchaseLinks.unsafe,undefined);
});
test('home widget placements validate order and migrate older pins to the end',()=>{
  assert.deepEqual(State.normalize({}).settings.pinnedHomeWidgets,[]);
  assert.deepEqual(State.normalize({settings:{homeWidgets:['featured','calendar']}}).settings.pinnedHomeWidgets,[]);
  const settings={pinnedHomeWidgets:['folders',{id:'places',slot:'calendar'},'unknown','places',null,{id:'favorites',slot:'invalid'}]};
  assert.deepEqual(State.normalize({settings}).settings.pinnedHomeWidgets,
    [{id:'places',slot:'calendar'},{id:'favorites',slot:'end'}]);
  assert.deepEqual(State.normalize({settings:{pinnedHomeWidgets:[]}}).settings.pinnedHomeWidgets,[]);
  const mixed=[{id:'calendar',slot:'featured',isDefault:true},{id:'calendar',slot:'recent'},{id:'favorites',slot:'end',isDefault:true}];
  assert.deepEqual(State.normalizeHomeWidgets(mixed),[{...mixed[0],slot:'calendar'},mixed[1]]);
  assert.deepEqual(State.normalizeHomeWidgets(['photo-stack',{id:'deadline-stack',slot:'calendar'}]),
    [{id:'favorites',slot:'end'},{id:'deadline-stack',slot:'calendar'}]);
  assert.deepEqual(State.normalizeHomeWidgets([{id:'places-wide',slot:'featured'},'places','calendar-compact','calendar']),
    [{id:'places-wide',slot:'calendar'},{id:'places',slot:'end'},{id:'calendar',slot:'end'}]);
  assert.deepEqual(State.normalizeHomeWidgets(['categories',{id:'calendar-wide',slot:'categories'},{id:'categories',slot:'end',isDefault:true}]),
    [{id:'calendar-wide',slot:'categories'},{id:'categories',slot:'end',isDefault:true}]);
  assert.deepEqual(State.normalizeHomeWidgets([{id:'deadlines',slot:'featured'},'calendar',{id:'deadlines',slot:'end',isDefault:true}]),
    [{id:'calendar',slot:'calendar'},{id:'deadlines',slot:'end',isDefault:true}]);
  assert.deepEqual(State.normalizeHomeWidgets([{id:'featured',slot:'end',isDefault:true},
    {id:'places',slot:'calendar'},{id:'photo-stack',slot:'featured'},'favorites']),
    [{id:'favorites',slot:'calendar'},{id:'places',slot:'calendar'}]);
  assert.deepEqual(State.normalizeHomeWidgets([{id:'places',slot:'end',column:'right'},
    {id:'calendar-wide',slot:'end',column:'right'},{id:'calendar',slot:'recent',column:'invalid'}]),
    [{id:'places',slot:'end',column:'right'},{id:'calendar-wide',slot:'end'},{id:'calendar',slot:'recent'}]);
  assert.deepEqual(State.normalize({}).settings.hiddenHomeWidgets,[]);
  assert.deepEqual(State.normalize({settings:{hiddenHomeWidgets:['featured','calendar','calendar','end','places','recent']}}).settings.hiddenHomeWidgets,['calendar','recent']);
});

test('courses persist backend references and resolve after numeric item IDs change; missing places remain recoverable',()=>{
 const values=[{id:'course',title:'나의 코스',date:'2026-11-22',days:[[{id:1,time:'10:00'},{id:2,time:'11:30'}]]}];
 const item=(id,backendId)=>({id,backendId,title:'장소',type:'맛집/카페',address:'서울',lat:37.5,lng:127});
 const stored=State.encodeCourses(values,[item(1,'post-a'),item(2,'manual:pin-b')]);
 assert.equal(stored[0].days[0][0].id,undefined);
 assert.deepEqual(stored[0].days[0].map(s=>s.placeId),['place:post-a:0','place:manual:pin-b:0']);
 const restored=State.decodeCourses(stored,[item(9001,'post-a'),item(9009,'manual:pin-b')]);
 assert.deepEqual(restored[0].days[0].map(s=>s.id),['place:post-a:0','place:manual:pin-b:0']);
 const missing=State.decodeCourses(stored,[]);assert.equal(missing[0].days[0][0].placeId,'place:post-a:0');
 assert.deepEqual(State.encodeCourses(missing,[]),stored);
});
test('serialized account writes retain unrelated metadata, survive a new session, and isolate users',async()=>{
 const db=server();let current='a';const store=State.createStore(db.client,'a',()=>current==='a');
 const settings=State.normalize({settings:{notiNearby:true,places:['집']},preferences:['cafe'],appearance:'dark'});
 await Promise.all([store.write({pinmap_preferences:settings}),store.write({pinmap_courses:[{id:'trip'}]})]);
 const reloaded=await db.client.auth.getUser();assert.equal(reloaded.data.user.user_metadata.pinmap_preferences.settings.notiNearby,true);
 assert.deepEqual(reloaded.data.user.user_metadata.pinmap_favorites,['keep']);assert.equal(reloaded.data.user.user_metadata.pinmap_courses[0].id,'trip');
 current='b';db.switch('b');await assert.rejects(store.write({pinmap_preferences:settings}),/계정/);assert.equal(db.users.b.user_metadata.pinmap_preferences,undefined);
});
test('a failed metadata update rejects and a later retry can succeed',async()=>{
 const db=server(),store=State.createStore(db.client,'a',()=>true);db.fail();await assert.rejects(store.write({pinmap_courses:[]}),/offline/);assert.equal(db.users.a.user_metadata.pinmap_courses,undefined);
 db.fail(false);await store.write({pinmap_courses:[]});assert.deepEqual(db.users.a.user_metadata.pinmap_courses,[]);
});
function ui(){
 const db=server(),events={},messages=[];
 const context=vm.createContext({PM_ENV:{requiresAuth:true},PinmapUserState:State,PinmapCategories:{get:id=>['cafe','food'].includes(id)?{id}:null},settings:{},preferences:[],onboardDone:false,homeViewIds:null,items:[],PinmapAccountLoaded:true,PinmapAccountLoadError:false,
  PinmapTheme:{mode:'system',set(v){this.mode=v}},render(){},toast:m=>messages.push(m),console});
 context.window=context;context.addEventListener=(name,fn)=>events[name]=fn;context.dispatchEvent=()=>{};
 vm.runInContext(fs.readFileSync('account-state.js','utf8'),context);
 return {db,context,events,messages,api:context.PinmapAccountState};
}
test('account adapter saves settings, rolls back errors, reloads them, and clears on sign out',async()=>{
 const {db,context,api,events,messages}=ui();api.hydrate(db.users.a,db.client);
 context.settings.notiNearby=true;context.settings.places=['집'];context.preferences=['cafe'];assert.equal(await api.persist(),true);
 context.settings.notiNearby=false;api.hydrate(db.users.a,db.client);assert.equal(context.settings.notiNearby,true);assert.equal(context.preferences[0],'cafe');
 db.fail();context.settings.notiNearby=false;assert.equal(await api.persist(),false);assert.equal(context.settings.notiNearby,true);assert(messages.includes('offline'));
 events['pinmap:account-cleared']();assert.equal(context.settings.places.length,0);assert.equal(context.preferences.length,0);assert.equal(api.userId,null);
});
test('first-run onboarding completion is saved per account and restored on login',async()=>{
 const {db,context,api,events}=ui();api.hydrate(db.users.a,db.client);
 assert.equal(context.onboardDone,false);
 context.onboardDone=true;assert.equal(await api.persist(),true);
 assert.equal(db.users.a.user_metadata.pinmap_preferences.onboardingDone,true);
 api.clear();api.hydrate(db.users.a,db.client);assert.equal(context.onboardDone,true);
 api.clear();db.switch('b');api.hydrate(db.users.b,db.client);assert.equal(context.onboardDone,false);
 events['pinmap:account-cleared']();assert.equal(context.onboardDone,false);
});
test('retired development restrictions are not shipped in the shared app',()=>{
 assert(!fs.readFileSync('app.html','utf8').includes('src="development.js'));
 assert(!fs.existsSync('development.js'));
});
test('a metadata read started before a settings change cannot roll the UI back',async()=>{
 const {db,context,api}=ui();api.hydrate(db.users.a,db.client);
 const oldUser=structuredClone(db.users.a),readRevision=api.revision;
 context.settings.notiReminder=true;await api.persist();
 api.hydrate(oldUser,db.client,readRevision);
 assert.equal(context.settings.notiReminder,true);
});
test('rapid settings updates are serialized and a failed earlier write cannot roll back a later success',async()=>{
 const {db,context,api}=ui();api.hydrate(db.users.a,db.client);
 const update=db.client.auth.updateUser;let calls=0;
 db.client.auth.updateUser=async change=>{if(++calls===1)throw Error('first write failed');return update(change)};
 context.settings.notiNearby=true;const first=api.persist();
 context.settings.notiReminder=true;const second=api.persist();
 assert.deepEqual(await Promise.all([first,second]),[false,true]);
 assert.equal(context.settings.notiNearby,true);assert.equal(context.settings.notiReminder,true);
 assert.equal(db.users.a.user_metadata.pinmap_preferences.settings.notiReminder,true);
});


test('addressless course references survive account serialization and reloading',()=>{
  const item={id:7,backendId:'post-addressless',extractionPlaces:[{name:'플래드커피'}]};
  const courses=[{id:'course',title:'코스',date:'2026-12-04',days:[[{id:'place:post-addressless:unlocated:0',time:'10:00'}]]}];
  const stored=State.encodeCourses(courses,[item]);
  assert.equal(stored[0].days[0][0].placeId,'place:post-addressless:unlocated:0');
  const restored=State.decodeCourses(stored,[{...item,id:70}]);
  assert.equal(restored[0].days[0][0].id,'place:post-addressless:unlocated:0');
  assert.deepEqual(State.encodeCourses(restored,[]),stored,'missing original posts remain recoverable');
});
