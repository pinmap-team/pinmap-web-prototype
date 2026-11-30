const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync('detail.js','utf8').split('\ndetail = function(){')[0];
test('gallery preserves ordered unique photos, escapes and falls back for single/failed posts',()=>{
 const ctx={esc:x=>String(x),icon:()=>'',libThumb:()=>'<cover>',pinmapAnalysisFailure:x=>x.failed};
 vm.runInNewContext(source,ctx);
 const a='data:image/jpeg;base64,QUFB',b='data:image/jpeg;base64,QkJC';
 const html=ctx.dtGallery({photos:[a,b,a,'javascript:bad']});
 assert(html.indexOf(a)<html.indexOf(b));assert.equal((html.match(/class="dt-gallery-slide"/g)||[]).length,2);
 assert(html.includes('dt-gallery-dots'));assert.equal((html.match(/<i class="on"><\/i>/g)||[]).length,1);assert(html.includes('1 / 2'));assert(html.includes('aria-label="다음 사진"'));
 assert.equal(ctx.dtGallery({photos:[a]}),'<cover>');assert.equal(ctx.dtGallery({photos:[a,b],failed:true}),'<cover>');
});
test('gallery next/previous stay in bounds and synchronize count and disabled controls',()=>{
 const ctx={};vm.runInNewContext(source,ctx);
 const nodes={'.dt-gallery-status':{},'[data-dt-gallery="-1"]':{},'[data-dt-gallery="1"]':{}};
 const track={clientWidth:402,scrollLeft:0,children:[1,2,3],closest:()=>({querySelector:s=>nodes[s],querySelectorAll:()=>[]}),scrollTo({left}){this.scrollLeft=left;}};
 ctx.dtGalleryMove(track,1);assert.equal(track.scrollLeft,402);assert.equal(nodes['.dt-gallery-status'].textContent,'2 / 3');
 ctx.dtGalleryMove(track,9);assert.equal(track.scrollLeft,804);assert.equal(nodes['[data-dt-gallery="1"]'].disabled,true);
 ctx.dtGalleryMove(track,-9);assert.equal(track.scrollLeft,0);assert.equal(nodes['[data-dt-gallery="-1"]'].disabled,true);
});
