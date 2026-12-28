const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('detail.js','utf8');
const fn=source.slice(source.indexOf('function dtAiSummaryBody('),source.indexOf('function dtFitSummaries('));
const render=item=>vm.runInNewContext(fn+'\ndtAiSummaryBody(item)',{item,esc:value=>String(value).replaceAll('<','&lt;').replaceAll('>','&gt;')});
// 2026-12-28: AI 콘텐츠요약 카드에서 한 줄 요약 제목을 없애고 설명만 보여요.
test('detail AI summary shows the description without a one-line summary heading',()=>{
  const html=render({title:'2027 장수트레일레이스 개최',summaryTitle:'5km부터 70km까지 선택하는 코스',desc:'원래 설명',keywords:[]});
  assert.doesNotMatch(html,/dtai-keyline|5km부터 70km까지/);
  assert.match(html,/원래 설명/);assert.match(html,/더보기/);
  assert.doesNotMatch(render({title:'원제목',summaryTitle:'<특징>',desc:'설명'}),/특징/);
});
test('account mapping keeps content and summary titles separate',()=>{
  const account=fs.readFileSync('categories.js','utf8')+'\n'+fs.readFileSync('account-content.js','utf8').split('\nif (PM_ENV.requiresAuth)')[0];
  const record={id:'test',source_url:'https://www.instagram.com/p/Test123/',ai_title:'기존 콘텐츠 제목',
    ai_summary:'기존 설명',ai_summary_title:'핵심 특징을 담은 제목',created_at:'2026-11-28T00:00:00Z'};
  const item=vm.runInNewContext(account+'\npinmapAccountItem(record,1)',{record});
  assert.equal(item.title,record.ai_title);assert.equal(item.summaryTitle,record.ai_summary_title);
  assert.equal(item.desc,record.ai_summary);assert.equal(item.savedAt,record.created_at);
});
