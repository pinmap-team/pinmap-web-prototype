const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

const detailHelpers=fs.readFileSync('detail.js','utf8').split('\ndetail = function(){')[0];

test('detail marks a full extracted date without a review-needed badge',()=>{
  const context={esc:value=>String(value),icon:()=>'',Date};
  vm.runInNewContext(detailHelpers,context);
  const markup=vm.runInNewContext(`dtEventInfo([
    {title:'겨울 전시',event_type:'exhibition',start_date:'2026-12-11',end_date:'2027-04-11',needs_review:true},
    {title:'날짜 미상 전시',event_type:'exhibition',date_text:'12월 중',needs_review:true}
  ])`,context);
  const [dated,undated]=markup.match(/<li>.*?<\/li>/g);
  assert.doesNotMatch(dated,/날짜 추출/); // 2026-12-28: 날짜가 확정된 일정은 상태 문구를 표시하지 않아요
  assert.match(dated,/2026\.12\.11 – 2027\.04\.11/);
  assert.doesNotMatch(dated,/확인 필요/);
  assert.match(undated,/전시 정보를 불러오지 못했어요/); // 2026-12-28: 상태 문구 대신 느낌표 버튼과 설명 창
});

test('invalid calendar dates do not become dated event badges',()=>{
  const context={esc:value=>String(value),icon:()=>'',libThumb:()=>'',fmtDay:()=>'',
    NAV:[],pageName:{},items:[{id:7,title:'전시 모음',art:'exhibit',events:[
      {title:'겨울 전시',start_date:'2026-12-11',needs_review:true},
      {title:'날짜 오류',start_date:'2026-02-30',needs_review:true}]}],
    settings:{calSeeded:true},PM_ENV:{development:true},afterChange:()=>{},render:()=>{},pages:{},actions:{},
    document:{addEventListener:()=>{}},Date,Number,Math};
  vm.runInNewContext(fs.readFileSync('calendar.js','utf8'),context);
  assert.equal(vm.runInNewContext('calDueList().length',context),1);
  const markup=vm.runInNewContext('calRow(calDueList()[0])',context);
  assert.doesNotMatch(markup,/확인 필요|추출 일정 후보/);
});

test('detail cleans imported event text and splits multi-day schedules',()=>{
  const context={esc:value=>String(value),icon:name=>`[${name}]`,Date};
  vm.runInNewContext(detailHelpers,context);
  assert.equal(vm.runInNewContext("dtCleanText('❶ 대전근현대사전시관')",context),'대전근현대사전시관');
  assert.equal(vm.runInNewContext("dtCleanText('• 영업시간: 10:00-18:00(월 정기휴무)')",context),'영업시간: 10:00-18:00(월 정기휴무)');
  assert.equal(vm.runInNewContext("dtCleanText('대 전 근 현 대 사 전시관')",context),'대전근현대사전시관');
  const markup=vm.runInNewContext(`dtEventInfo([{title:'공간 팝업',start_date:'2000-11-21',time_text:'📅 11월 20일(금) 16:00-22:00 / 11월 21일(토) 11:00-18:00',notes:['종료일이 명시되지 않았습니다.']}],new Date(2026,10,1))`,context);
  assert.doesNotMatch(markup,/2000|\[clock\]|종료일이 명시/);
  assert.match(markup,/11월 20일\(금\) 16:00-22:00<br>11월 21일\(토\) 11:00-18:00/);
});
