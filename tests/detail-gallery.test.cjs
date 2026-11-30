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
 assert(html.includes('dt-gallery-mosaic'));assert(html.includes(`class="dt-gallery-backdrop" src="${a}"`));
 assert(html.includes('dt-gallery-dots'));assert.equal((html.match(/<i class="on"><\/i>/g)||[]).length,1);assert(html.includes('1 / 2'));assert(!html.includes('data-dt-gallery='));assert(!html.includes('<button'));
 assert.equal(ctx.dtGallery({photos:[a]}),'<cover>');assert.equal(ctx.dtGallery({photos:[a,b],failed:true}),'<cover>');
});
test('gallery keyboard movement stays in bounds and synchronizes active dots',()=>{
 const ctx={};vm.runInNewContext(source,ctx);
 const nodes={'.dt-gallery-status':{}},dots=[0,1,2].map(()=>({active:false,classList:{toggle(name,value){this.owner.active=value;}}}));dots.forEach(dot=>dot.classList.owner=dot);
 const track={clientWidth:402,scrollLeft:0,children:[{offsetLeft:24},{offsetLeft:181},{offsetLeft:338}],closest:()=>({querySelector:s=>nodes[s],querySelectorAll:()=>dots}),scrollTo({left}){this.scrollLeft=left;}};
 ctx.dtGalleryMove(track,1);assert.equal(track.scrollLeft,157);assert.equal(nodes['.dt-gallery-status'].textContent,'2 / 3');
 ctx.dtGalleryMove(track,9);assert.equal(track.scrollLeft,314);assert.equal(dots[2].active,true);assert.equal(dots.filter(x=>x.active).length,1);
 ctx.dtGalleryMove(track,-9);assert.equal(track.scrollLeft,0);assert.equal(dots[0].active,true);assert.equal(dots.filter(x=>x.active).length,1);
});
