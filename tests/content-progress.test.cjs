const {test}=require('node:test');
const assert=require('node:assert/strict');
const progress=require('../content-progress.js');

function stream(lines) {
  const bytes=new TextEncoder().encode(lines.join('\n')+'\n');
  return new Response(new ReadableStream({start(controller) {
    for (let i=0;i<bytes.length;i+=7) controller.enqueue(bytes.slice(i,i+7));
    controller.close();
  }}));
}

test('reads split server events and reports only completed stages',async()=>{
  const received=[];
  const result=await progress.read(stream([
    JSON.stringify({type:'progress',completed:1,total:10,stage:'분석 요청 준비 완료'}),
    JSON.stringify({type:'progress',completed:6,total:10,stage:'AI 분석 완료'}),
    JSON.stringify({type:'result',data:{item:{id:'saved'}}})
  ]),event=>received.push(event));
  assert.deepEqual(received.map(event=>event.completed),[1,6]);
  assert.equal(result.item.id,'saved');
});

test('rejects malformed or incomplete streams without displaying success',async()=>{
  await assert.rejects(progress.read(stream([
    JSON.stringify({type:'progress',completed:5,total:10,stage:'완료'}),
    JSON.stringify({type:'progress',completed:4,total:10,stage:'역행'})
  ])),/올바르지/);
  await assert.rejects(progress.read(stream([
    JSON.stringify({type:'progress',completed:2,total:10,stage:'수집 완료'})
  ])),/받지 못했/);
  await assert.rejects(progress.read(stream([
    JSON.stringify({type:'error',status:503,error:'extractor_unavailable'})
  ])),error=>error.status===503&&error.code==='extractor_unavailable');
});

test('percentage uses completed items and stages, never elapsed time',()=>{
  assert.equal(progress.percent({phase:'running',source:'link',total:1,processed:0}),0);
  assert.equal(progress.percent({phase:'running',source:'link',total:1,processed:0,
    progress:{completed:6,total:10}}),60);
  assert.equal(progress.percent({phase:'running',source:'zip',total:4,processed:2,
    progress:{completed:5,total:10}}),62);
  assert.equal(progress.percent({phase:'running',source:'capture',total:1,processed:0}),null);
  assert.equal(progress.percent({phase:'done',source:'link',total:1,processed:1}),100);
});
