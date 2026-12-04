const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../detail.js'),'utf8');

test('photo gallery follows the title and author without shrinking covers or accumulating offsets',()=>{
  const values=new Map();let baseTop=262,titleBottom=310,hasGallery=true;
  const track={},title={getBoundingClientRect:()=>({bottom:titleBottom})};
  const hero={getBoundingClientRect:()=>({top:0}),querySelector:()=>hasGallery?track:null,
    style:{getPropertyValue:key=>values.get(key),setProperty:(key,value)=>values.set(key,value),removeProperty:key=>values.delete(key)}};
  const context=vm.createContext({document:{querySelector:selector=>selector.includes('dthero')?hero:title},
    getComputedStyle:node=>node===track?{top:`${baseTop+(parseFloat(values.get('--dt-hero-extra'))||0)}px`}:{rowGap:'12px'}});
  vm.runInContext(source.slice(source.indexOf('function dtHeroLayout()'),source.indexOf('function dtSheetLayout()')),context);
  context.dtHeroLayout();assert.equal(values.get('--dt-hero-extra'),'60px');
  context.dtHeroLayout();assert.equal(values.get('--dt-hero-extra'),'60px');
  titleBottom=350;baseTop=220;context.dtHeroLayout();assert.equal(values.get('--dt-hero-extra'),'142px');
  hasGallery=false;context.dtHeroLayout();assert.equal(values.has('--dt-hero-extra'),false);
});

test('reel metadata moves with the sheet flow while photo posts keep metadata in the hero',()=>{
  const item={id:1,title:'게시물',type:'맛집/카페',source:'Instagram',authorUsername:'author',url:'https://www.instagram.com/reel/ABC/'};
  const context={items:[item],detailId:1,page:'detail',pages:{},actions:{},paths:{},window:{},
    document:{addEventListener(){}},addEventListener(){},$:()=>({addEventListener(){}}),
    MutationObserver:class{observe(){}},requestAnimationFrame(){},
    PinmapPlaces:{matchExtracted:()=>[],forExtracted:()=>[]},
    pinmapAnalysisFailure:()=>null,typeOf:()=>({}),libThumb:()=>'',esc:String,icon:()=>'',likeHeartIcon:()=>'',savedAgo:()=> '3일 전',shortType:()=>''};
  vm.runInNewContext(source,context);
  const reel=context.detail();
  assert.equal((reel.match(/class="dt-author-meta"/g)||[]).length,1);
  assert.match(reel,/<div class="dt-sheet-stack"><div class="dt-sheet-lead"><div class="dt-author-meta">/);
  assert(reel.indexOf('dt-sheet-lead')>reel.indexOf('</h1>'));
  assert(reel.indexOf('dt-sheet-lead')<reel.indexOf('id="detail-info"'));
  assert.match(reel,/@author/);assert.match(reel,/3일 전 저장/);
  item.url='https://www.instagram.com/tv/ABC/';
  assert.match(context.detail(),/dt-sheet-stack/);
  item.url='https://www.instagram.com/p/ABC/';item.mediaType='video';
  assert.match(context.detail(),/dt-sheet-stack/);
  delete item.mediaType;
  item.desc='영상에서 제품을 소개합니다.';item.photos=['cover'];
  assert.match(context.detail(),/dt-sheet-stack/,'single-cover videos stored as /p/ follow the sheet too');
  item.photos=['page1','page2'];
  assert.doesNotMatch(context.detail(),/dt-sheet-stack/,'a photo carousel is not inferred as a reel from summary wording alone');
  delete item.desc;delete item.photos;
  item.url='https://www.instagram.com/p/ABC/';
  const post=context.detail();
  assert.doesNotMatch(post,/dt-sheet-lead/);
  assert.equal((post.match(/class="dt-author-meta"/g)||[]).length,1);
  context.pinmapAnalysisFailure=()=>({kind:'unknown',label:'분석 확인 필요',action:'original',actionLabel:'원본에서 확인'});
  const failed=context.detail();
  assert.match(failed,/<div class="dt-sheet-stack"><div class="dt-sheet-lead"><div class="dt-author-meta">/);
  assert.equal((failed.match(/class="dt-author-meta"/g)||[]).length,1);
  assert(failed.indexOf('dt-sheet-lead')>failed.indexOf('</h1>'));
});

test('expanded reel sheet reserves metadata height and title gap without overlapping the title',()=>{
  let lead=null;
  const context={innerHeight:874,getComputedStyle:()=>({rowGap:'12px'}),document:{querySelector:selector=>
    selector.includes('dt-sheet-lead')?lead:{getBoundingClientRect:()=>selector.includes('dthtitle')?{bottom:260}:{top:0}}}};
  vm.runInNewContext(source.slice(source.indexOf('function dtSheetStop()'),source.indexOf('function dtSheetLayout()')),context);
  assert.equal(context.dtSheetStop(),284);
  lead={getBoundingClientRect:()=>({height:24})};
  assert.equal(context.dtSheetStop(),320);
});
