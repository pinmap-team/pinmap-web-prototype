const {test}=require('node:test');
const assert=require('node:assert/strict');
const Places=require('../place-state.js');
const match=Places.matchExtracted;
const fs=require('node:fs'),vm=require('node:vm');

test('detail place covers match each location, including reordered and unlocated places',()=>{
  const places=[{name:'리니어 카페',address:'서울 서초구',hasCoordinates:true},
    {name:'주소 확인 중',hasCoordinates:false},
    {name:'노즈커피',address:'서울 강남구',hasCoordinates:true}];
  const locations=[{name:'노즈커피',address:'서울 강남구'},
    {name:'리니어 카페',address:'서울 서초구'}];
  assert.deepEqual(match(places,locations),[1,-1,0]);
  assert.deepEqual(match(places,locations.slice(0,1)),[-1,-1,0]);
});

test('edited place keeps its cover by original located order',()=>{
  assert.deepEqual(match([{name:'기존 장소',address:'기존 주소',hasCoordinates:true}],
    [{name:'수정한 장소',address:'새 주소'}]),[0]);
  assert.deepEqual(match([{name:'수정한 장소',address:'새 주소',hasCoordinates:true},
    {name:'노즈커피',address:'서울 강남구',hasCoordinates:true}],
    [{name:'노즈커피',address:'서울 강남구'},
      {name:'기존 장소',address:'기존 주소'}]),[1,0]);
});

test('older extracted places still connect to their located map entries',()=>{
  const places=[{name:'첫 카페',address:'서울 성동구 첫길 1',hasCoordinates:false},
    {name:'둘째 카페',address:'서울 성동구 둘길 2',hasCoordinates:false}];
  const locations=[{name:'둘째 카페',address:'서울 성동구 둘길 2'},
    {name:'첫 카페',address:'서울 성동구 첫길 1'}];
  assert.deepEqual(match(places,locations),[1,0]);
});

test('post detail renders each extracted place scene instead of repeating the post cover',()=>{
  const cover='data:image/jpeg;base64,Q09WRVI=',first='data:image/jpeg;base64,QUFB',second='data:image/jpeg;base64,QkJC';
  const item={id:1,title:'게시물',type:'맛집/카페',source:'Instagram',photo:cover,
    extractionPlaces:[{name:'첫 카페',hasCoordinates:true},{name:'둘째 카페',address:'인천공항 제2여객터미널 지하 1층 서편',reason:'지도에 표시할 정확한 위치 정보가 없어요.',image_data_url:second}],
    mapLocations:[{name:'첫 카페',coordinates:{lat:37.5,lng:127},image_data_url:first}],events:[],desc:'',favorite:false};
  const context={items:[item],detailId:1,page:'detail',pages:{},actions:{},paths:{},window:{},
    document:{addEventListener(){}},addEventListener(){},$:()=>({addEventListener(){}}),
    MutationObserver:class{observe(){}},requestAnimationFrame(){},PinmapPlaces:Places,
    PM_ENV:{placeholderImage:'placeholder'},pinmapAnalysisFailure:()=>null,typeOf:()=>({place:true}),
    libThumb:()=>'',esc:value=>String(value),icon:()=>'<svg></svg>',likeHeartIcon:()=>'<svg></svg>',
    savedAgo:()=>'',shortType:()=>''};
  vm.runInNewContext(fs.readFileSync('detail.js','utf8'),context);
  const html=context.detail();
  assert.deepEqual([...html.matchAll(/<img class="dt-extraction-cover" src="([^"]+)"/g)].map(match=>match[1]),[first,second]);
  assert.equal((html.match(/data-dt-map-place=/g)||[]).length,1);
  assert.match(html,/<button type="button" class="dt-extraction-map-link" data-dt-map-place="[^"]+"[^>]*>[\s\S]*?<strong>첫 카페<\/strong>[\s\S]*?<\/button><button type="button" class="dt-extraction-heart/,
    'photo and place name open the map while the favorite button stays separate');
  assert.match(html,/href="https:\/\/map\.naver\.com\/p\/search\/%EB%91%98%EC%A7%B8%20%EC%B9%B4%ED%8E%98" target="_blank" rel="noopener noreferrer"/);
  assert.match(html,/<a class="dt-extraction-map-link" href="https:\/\/map\.naver\.com\/p\/search\/[^" ]+"[^>]*>[\s\S]*?<img class="dt-extraction-cover"[^>]*>[\s\S]*?<strong>둘째 카페<\/strong>[\s\S]*?<\/a>/,
    'the cover, name, and address share the external map link');
  assert.doesNotMatch(html,/>네이버지도에서 검색<\/a>/,'no separate search button is shown');
  assert.doesNotMatch(html,/dt-extraction-map-preview/);
  assert.match(html,/인천공항 제2여객터미널 지하 1층 서편/);
  assert.doesNotMatch(html,/지도에 표시할 정확한 위치 정보가 없어요/);
});

test('each unlocated place opens Naver Map from its cover or text',()=>{
  const item={id:1,title:'게시물',type:'맛집/카페',source:'Instagram',photo:'cover',
    extractionPlaces:[{name:'앤트러사이트 연희점',address:'서울 서대문구'},
      {name:'박서보 미술관',address:'제주'}, {name:'',address:'주소만 있음'}, {name:'리치하우스'}],
    mapLocations:[],events:[],desc:'',favorite:false};
  const context={items:[item],detailId:1,page:'detail',pages:{},actions:{},paths:{},window:{},
    document:{addEventListener(){}},addEventListener(){},$:()=>({addEventListener(){}}),
    MutationObserver:class{observe(){}},requestAnimationFrame(){},PinmapPlaces:Places,
    PM_ENV:{placeholderImage:'placeholder'},pinmapAnalysisFailure:()=>null,typeOf:()=>({place:true}),
    libThumb:()=>'',esc:value=>String(value),icon:()=>'<svg></svg>',likeHeartIcon:()=>'<svg></svg>',
    savedAgo:()=>'',shortType:()=>''};
  vm.runInNewContext(fs.readFileSync('detail.js','utf8'),context);
  const html=context.detail();
  const urls=[...html.matchAll(/<a class="dt-extraction-map-link" href="([^"]+)"/g)].map(match=>match[1]);
  assert.deepEqual(urls,[
    `https://map.naver.com/p/search/${encodeURIComponent('앤트러사이트 연희점')}`,
    `https://map.naver.com/p/search/${encodeURIComponent('박서보 미술관')}`,
    `https://map.naver.com/p/search/${encodeURIComponent('주소만 있음')}`,
    `https://map.naver.com/p/search/${encodeURIComponent('리치하우스')}`]);
  const searchLinks=[...html.matchAll(/<a class="dt-extraction-map-link"[\s\S]*?<\/a>/g)].map(match=>match[0]);
  assert(searchLinks.every(link=>link.includes('<span class="dt-extraction-address"><span>네이버 지도 검색</span></span>')));
  assert.match(searchLinks[0],/서울 서대문구/,'partial addresses remain visible beside the search fallback');
  assert.doesNotMatch(urls.slice(0,2).join(' '),/서울|제주|%EC%84%9C%EC%9A%B8/);
});

test('saved Instagram detail omits the manual cover refresh button',()=>{
  const item={id:1,backendId:'saved-1',url:'https://www.instagram.com/p/Example123/',
    title:'게시물',type:'맛집/카페',source:'Instagram',photo:'cover',
    extractionPlaces:[{name:'크림라벨',hasCoordinates:true}],
    mapLocations:[{name:'크림라벨',coordinates:{lat:37.5,lng:127}}],events:[],desc:'',favorite:false};
  const context={items:[item],detailId:1,page:'detail',pages:{},actions:{},paths:{},window:{},
    document:{addEventListener(){}},addEventListener(){},$:()=>({addEventListener(){}}),
    MutationObserver:class{observe(){}},requestAnimationFrame(){},PinmapPlaces:Places,
    PM_ENV:{requiresAuth:true,placeholderImage:'placeholder'},pinmapAnalysisFailure:()=>null,
    typeOf:()=>({place:true}),libThumb:()=>'',esc:value=>String(value),icon:()=>'<svg></svg>',
    likeHeartIcon:()=>'<svg></svg>',savedAgo:()=>'',shortType:()=>''};
  vm.runInNewContext(fs.readFileSync('detail.js','utf8'),context);
  const before=context.detail();
  assert.doesNotMatch(before,/data-dt-refresh-place-covers/);
  assert.match(before,/<img class="dt-extraction-cover" src="cover"/);
  item.mapLocations[0].image_data_url='data:image/jpeg;base64,QUFB';
  const after=context.detail();
  assert.doesNotMatch(after,/data-dt-refresh-place-covers/);
  assert.match(after,/<img class="dt-extraction-cover" src="data:image\/jpeg;base64,QUFB"/);
});
