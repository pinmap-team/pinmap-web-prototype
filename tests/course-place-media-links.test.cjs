const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('course.js','utf8');
test('place cards start with their own detail cover while the hero keeps the source gallery',()=>{
  const post={photo:'https://example.test/post.jpg',photos:['https://example.test/page1.jpg','https://example.test/page2.jpg']};
  const a={photo:'https://example.test/place-a.jpg',sourceItem:post},b={photo:'https://example.test/place-b.jpg',sourceItem:post};
  const c=vm.createContext({PM_ENV:{placeholderImage:'placeholder'},thumbnail:p=>p.photo||p.sourceItem?.photo,esc:String,coverIndices:new Map()});
  vm.runInContext(source.slice(source.indexOf('  const coverPhotos='),source.indexOf('  function selectCurrentStop(')),c);
  c.a=a;c.b=b;
  assert.equal(vm.runInContext('placeCoverPhotos(a)[0]',c),a.photo);assert.equal(vm.runInContext('placeCoverPhotos(b)[0]',c),b.photo);
  assert.equal(vm.runInContext('coverPhotos(a)[0]',c),post.photos[0]);
  assert.equal(vm.runInContext('placeCoverPhotos(a).length',c),3);
  post.photos=[post.photos[0]];assert.equal(vm.runInContext('placeCoverPhotos(a).length',c),1,'a single post cover is not appended as a second resized version');
  a.photo=post.photo;assert.equal(vm.runInContext('placeCoverPhotos(a)[0]',c),post.photos[0]);
});
test('course place links search only the place name in Naver with safe new-tab options',()=>{
  const calls=[],c=vm.createContext({window:{open:(...args)=>calls.push(args)}});
  vm.runInContext(source.slice(source.indexOf('  const openStopMap='),source.indexOf("  pageName.course=")),c);
  vm.runInContext('openStopMap({title:"터방내",address:"서울특별시 동작구 흑석로 101-7"})',c);
  assert.equal(decodeURIComponent(calls[0][0]),'https://map.naver.com/p/search/터방내');
  assert.deepEqual(calls[0].slice(1),['_blank','noopener,noreferrer']);
  vm.runInContext('openStopMap(null);openStopMap({title:" "})',c);assert.equal(calls.length,1);
});
