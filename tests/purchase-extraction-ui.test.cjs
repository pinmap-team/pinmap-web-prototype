const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const helpers=fs.readFileSync('detail.js','utf8').split('\ndetail = function(){')[0];
const helperContext=()=>{const context={URL,icon:()=>'<svg></svg>',esc:value=>String(value).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;')};vm.runInNewContext(helpers,context);return context;};

test('existing camera summaries show one shopping link per named model without inventing seller URLs',()=>{
  const c=helperContext();
  const item={title:'휴대성과 영상미',desc:'영상에서는 여행 유튜버가 직접 구매해 사용하는 다양한 촬영 장비를 소개합니다. 소니 ZV-E1과 FE 20-70mm 렌즈, DJI 오즈모 포켓3 짐벌 내장 카메라, DJI Mini 3 pro 드론, 그리고 리코 GR3X 사진용 카메라를 보여주며 각 장비의 사용 용도와 특징을 설명합니다.'};
  assert.deepEqual([...c.dtProductCandidates(item)].map(p=>p.name),['소니 ZV-E1','소니 FE 20-70mm','DJI 오즈모 포켓3','DJI Mini 3 pro','리코 GR3X']);
  const html=c.dtPurchaseInfo(item);
  assert.equal((html.match(/class="dt-product-link"/g)||[]).length,5);
  assert.match(html,/네이버 쇼핑 검색/);
  assert.match(html,/query=%EC%86%8C%EB%8B%88%20ZV-E1/);
  assert.doesNotMatch(html,/>구매 페이지<\/a>/);
});

test('explicit non-model products and verified seller links take priority over inferred duplicate names',()=>{
  const c=helperContext(),item={desc:'소니 ZV-E1 카메라를 소개합니다.',purchaseProducts:[{name:'Sony ZV-E1',url:'https://shop.example/camera',price:'100원'},{name:'머그컵',url:''}]};
  const products=c.dtProductCandidates(item);
  assert.equal(products.length,2);
  assert.equal(products[0].url,'https://shop.example/camera');
  assert.match(c.dtPurchaseInfo(item),/href="https:\/\/shop.example\/camera"/);
  assert.match(c.dtPurchaseInfo({desc:'제품명: 도자기 머그컵'}),/도자기 머그컵/);
});

test('phone and tablet model names work outside shopping categories without dropping model variants',()=>{
  const c=helperContext();
  assert.deepEqual([...c.dtProductCandidates({desc:'아이폰 17 Pro와 아이패드 에어5를 기본 장비로 사용합니다.'})].map(p=>p.name),['아이폰 17 Pro','아이패드 에어5']);
  assert.deepEqual([...c.dtProductCandidates({desc:'갤럭시 S25 울트라 스마트폰을 사용합니다.'})].map(p=>p.name),['갤럭시 S25 울트라']);
});

test('technical settings and unrelated place/date summaries do not become products; unsafe seller URLs use search',()=>{
  const c=helperContext();
  assert.equal(c.dtProductCandidates({desc:'2026년 12월 3일 서울에서 카메라 사진 전시를 열어요. ISO 3200, FPS 60 설정.'}).length,0);
  for(const url of ['javascript:alert(1)','http://127.0.0.1/item','http://172.16.0.1/item','https://user:pass@shop.example/item']){
    const html=c.dtPurchaseInfo({purchaseProducts:[{name:'머그컵',url}]});
    assert.match(html,/search.shopping.naver.com/);
    assert.doesNotMatch(html,/>구매 페이지<\/a>/);
  }
});

test('account purchase results render as a read-only extracted list',()=>{
  const account=fs.readFileSync('categories.js','utf8')+'\n'+fs.readFileSync('account-content.js','utf8').split('\nif (PM_ENV.requiresAuth)')[0];
  const record={id:'item',source_url:'https://www.instagram.com/p/Shop123/',content_kind:'unknown',
    status:'extracted',ai_title:'린넨 셔츠',ai_summary:'린넨 셔츠를 소개해요.',places:[],events:[],map_locations:[],
    classification:{source:'gemini_decisions',model:'gemini-decision-1',status:'classified',kind:'unknown',
      category:'shopping',confidence:.95,products:[{name:'린넨 셔츠',price:'39,000원',url:'https://shop.example/shirt'}]}};
  const item=vm.runInNewContext(`${account}\npinmapAccountItem(record, 7)`,{record});
  assert.equal(item.purchaseProducts[0].url,'https://shop.example/shirt');
  const helpers=fs.readFileSync('detail.js','utf8').split('\ndetail = function(){')[0];
  const markup=vm.runInNewContext(`${helpers}\ndtPurchaseInfo(item)`,{
    item,URL,icon:()=>'<svg></svg>',esc:value=>String(value).replaceAll('&','&amp;').replaceAll('"','&quot;')});
  assert.match(markup,/게시물에서 찾은 구매 정보/);
  assert.match(markup,/린넨 셔츠/);
  assert.match(markup,/39,000원/);
  assert.match(markup,/https:\/\/shop.example\/shirt/);
  assert.doesNotMatch(markup,/<form|구매 링크 추가|구매 링크 변경/);
});
