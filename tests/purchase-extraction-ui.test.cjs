const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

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
