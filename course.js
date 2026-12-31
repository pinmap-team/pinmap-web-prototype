// 지도에서 여는 단일 코스 편집 화면.
(() => {
  const storageKey=PM_ENV.development?'pinmap.dev.courses.v1':'pinmap-courses-v1';
  const draftKey=PM_ENV.development?'pinmap.dev.course-draft.v1':'pinmap-course-draft-v1';
  const stopColor=index => index%3===2?'#21c5ad':index%2===1?'#ed607c':'#a65ef2';
  const now=new Date();
  const today=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  const clone=value=>JSON.parse(JSON.stringify(value));
  const newId=()=>crypto.randomUUID();
  const validDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value));
  const normalize=value=>{
    if(!value||!Array.isArray(value.days)||!value.days.length)return null;
    const seen=new Set();
    const stops=value.days.flatMap(day=>Array.isArray(day)?day:[]).map(stop=>({
      id:typeof stop?.placeId==='string'?stop.placeId:typeof stop?.id==='string'&&stop.id.startsWith('place:')?stop.id:PinmapPlaces.legacyKey(items,stop?.id),
      time:stop?.time
    })).filter(stop=>{
      if(!stop.id||!/^\d{2}:\d{2}$/.test(stop.time)||seen.has(stop.id))return false;
      seen.add(stop.id);return true;
    });
    return {
      id:typeof value.id==='string'?value.id:newId(),
      title:typeof value.title==='string'?value.title.slice(0,50):'새 코스',
      date:validDate(value.date)?value.date:today,
      days:[stops]
    };
  };
  let courses=[],course={id:newId(),title:'새 코스',date:today,days:[[]]},draft=null;
  let pickerOpen=false,courseMap=null,editing=false,courseOrigin='courses',pickRange='all',freshCourse=false,aiRecommending=false,aiController=null; // 2026-11-10 지도에서 열면 뒤로가기는 지도로
  const thumbnailMaps=[];
  let currentStopId=null,courseTimelineObserver=null;
  let courseRouteSegments=[];
  const coverIndices=new Map();
  try {
    const stored=PM_ENV.development?null:localStorage.getItem(storageKey);
    if(stored!==null){const values=JSON.parse(stored);if(Array.isArray(values))courses=values.map(normalize).filter(Boolean);}
    else if(!PM_ENV.development) {
      const legacy=normalize(JSON.parse(localStorage.getItem('pinmap-course-v2')));
      if(legacy){courses=[legacy];localStorage.setItem(storageKey,JSON.stringify(courses));}
    }
  } catch {}
  let courseOwner=null,courseSaving=false;
  window.PinmapCourses={restore(records,owner){
    courses=PinmapUserState.decodeCourses(records,items);
    if(courseOwner!==owner){currentStopId=null;coverIndices.clear();courseOwner=owner;draft=null;course={id:newId(),title:'새 코스',date:today,days:[[]]};editing=false;pickerOpen=false;}
  }};
  // Editing saves a recoverable draft; only the Save button updates the saved list.
  const save=()=>{draft=clone(course);if(PM_ENV.development)return true;try{localStorage.setItem(draftKey,JSON.stringify(draft));return true}catch{toast('임시 저장 공간을 확인해 주세요.');return false}};
  const openCourse=value=>{editMode=false;selectedStops=new Set();currentStopId=null;coverIndices.clear();freshCourse=false;courseOrigin=page==='map'?'map':'courses';course=clone(value);pickerOpen=false;editing=false;save();go('course')};
  // 2026-11-10 지도에서 고른 핀이 있으면 그 장소로 코스를 시작하고, 새 코스는 이름 정하기부터 시작해요.
  window.startNewCourse=(ids=[])=>{const first=(Array.isArray(ids)?ids:[]).map(id=>typeof id==='string'?id:PinmapPlaces.legacyKey(items,id)).filter(id=>eligible().some(item=>item.id===id)).map((id,i)=>({id,time:`${String(9+i*2).padStart(2,'0')}:00`}));openCourse({id:newId(),title:'새 코스',date:today,days:[first]});freshCourse=true;if(typeof requestAnimationFrame==='function')requestAnimationFrame(()=>{const t=typeof document!=='undefined'&&document.querySelector('[data-course-field="title"]');if(t&&freshCourse){t.readOnly=false;t.focus();t.select();}});};
  const eligible=()=>[...new Map(items.flatMap(item=>[...PinmapPlaces.forExtracted(item),...PinmapPlaces.forItem(item)]).map(place=>[place.id,place])).values()];
  const aiCandidates=(categoryIds=[],limit=true)=>{
    const places=eligible().filter(place=>Number.isFinite(place.lat)&&Number.isFinite(place.lng)).filter(place=>/^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(place.sourceBackendId||'')).filter(place=>!categoryIds.length||categoryIds.includes(PinmapCategories.of(place.sourceItem||place).id));
    if(!limit||places.length<=20)return places;
    const located=(typeof settings!=='undefined'&&settings.places||[]).map(name=>settings.placeDetails?.[name])
      .find(value=>Number.isFinite(value?.lat)&&Number.isFinite(value?.lng));
    const anchor=located?[located.lat,located.lng]:places.reduce((best,place)=>{
      const nearby=places.filter(other=>kmBetween([place.lat,place.lng],[other.lat,other.lng])<=10).length;
      return nearby>best.count?{count:nearby,point:[place.lat,place.lng]}:best;
    },{count:0,point:[places[0].lat,places[0].lng]}).point;
    const ordered=places.sort((a,b)=>kmBetween(anchor,[a.lat,a.lng])-kmBetween(anchor,[b.lat,b.lng]));
    const seeds=categoryIds.map(id=>ordered.find(place=>PinmapCategories.of(place.sourceItem||place).id===id)).filter(Boolean);
    return [...new Map([...seeds,...ordered].map(place=>[place.id,place])).values()].slice(0,20);
  };
  const dayStops=()=>course.days[0];
  const findPlace=id=>eligible().find(item=>item.id===id);
  window.PinmapCourses.list=()=>courses.map(saved=>({
    id:saved.id,title:saved.title,date:saved.date,
    places:saved.days.flat().map(stop=>findPlace(stop.id)).filter(Boolean)
  }));
  window.PinmapCourses.open=id=>{const saved=courses.find(value=>value.id===id);if(saved)openCourse(saved);};
  // 장소 사진이 '사진 없음' 자리표시이면 게시물 대표 사진을 써요
  const thumbnail=item=>{const own=item.photo&&item.photo!==PM_ENV.placeholderImage?item.photo:'';return own||(typeof libPhoto==='function'?libPhoto(item.sourceItem):'')||PM_ENV.placeholderImage;};
  const coverPhotos=place=>{
    const post=place.sourceItem,lead=post&&((typeof libPhoto==='function'?libPhoto(post):'')||post.photo);
    // The gallery already contains the cover at its own size/encoding.
    const gallery=(Array.isArray(post?.photos)?post.photos:[]).filter(src=>typeof src==='string'&&/^(https?:|data:image\/)/.test(src));
    const unique=[...new Set(gallery.length?gallery:[lead||thumbnail(place)])];
    return unique.length?unique.slice(0,3):[thumbnail(place)];
  };
  const placeCoverPhotos=place=>{
    const own=place.photo&&place.photo!==PM_ENV.placeholderImage?place.photo:'';
    const gallery=coverPhotos(place);
    if(!own||own===place.sourceItem?.photo)return gallery;
    return gallery.length===1?[own]:[...new Set([own,...gallery])].slice(0,3);
  };
  function coverPanel(photos,label){
    const visible=photos.slice(0,3);
    return `<span class="cx-photo-panel${visible.length===1?' is-single':' is-multiple'}"><img class="cx-photo-backdrop" src="${esc(visible[0])}" alt="" aria-hidden="true" draggable="false"><span class="cx-photo-strip" style="--cover-count:${visible.length}">${visible.map((src,i)=>`<span class="cx-photo-tile"><img class="cx-stop-photo" src="${esc(src)}" alt="${esc(label)}${visible.length>1?` ${i+1}`:''}" draggable="false"></span>`).join('')}</span></span>`;
  }
  const coverMarkup=place=>{
    const photos=placeCoverPhotos(place),index=(coverIndices.get(place.id)||0)%photos.length;
    return `<button type="button" class="cx-cover" data-course-photo-next="${esc(place.id)}" aria-label="${esc(place.title)} 게시물 상세 보기, 사진 ${index+1} / ${photos.length}">${coverPanel([photos[index]],`${place.title} 사진`)}<span class="cx-cover-dots" aria-hidden="true">${photos.map((_,i)=>`<i class="${i===index?'is-active':''}"></i>`).join('')}</span></button>`;
  };
  function changeCover(button,delta=1){
    const place=findPlace(button.dataset.coursePhotoNext);if(!place)return;
    const photos=placeCoverPhotos(place),index=((coverIndices.get(place.id)||0)+delta+photos.length)%photos.length;
    coverIndices.set(place.id,index);
    button.querySelector('.cx-photo-panel').outerHTML=coverPanel([photos[index]],`${place.title} 사진`);
    button.querySelectorAll('.cx-cover-dots i').forEach((dot,i)=>dot.classList.toggle('is-active',i===index));
    button.setAttribute('aria-label',`${place.title} 게시물 상세 보기, 사진 ${index+1} / ${photos.length}`);
  }
  function selectCurrentStop(id){
    const rows=[...document.querySelectorAll('.cx-timeline .course-row')],index=rows.findIndex(row=>row.dataset.courseId===id);
    if(index<0)return;currentStopId=id;
    rows.forEach((row,i)=>{row.classList.toggle('is-current',i===index);row.classList.toggle('is-past',i<index);const button=row.querySelector('[data-course-current]');if(i===index)button.setAttribute('aria-current','step');else button.removeAttribute('aria-current');});
    syncTimelineProgress(true);
    updateCourseRouteProgress();
  }
  function courseRouteGray(progress){
    const value=Math.round(180+(77-180)*Math.max(0,Math.min(1,progress)));
    return '#'+value.toString(16).padStart(2,'0').repeat(3);
  }
  function courseRouteGradient(segment,start,end){
    const node=segment.layer.getElement?.(),svg=node?.ownerSVGElement;
    if(!svg||!courseMap?.latLngToLayerPoint||segment.path?.length<2)return '#4d4d4d';
    if(!segment.gradient||segment.gradient.ownerSVGElement!==svg){
      const ns='http://www.w3.org/2000/svg';
      let defs=svg.querySelector('defs');
      if(!defs){defs=document.createElementNS(ns,'defs');svg.insertBefore(defs,svg.firstChild);}
      const gradient=document.createElementNS(ns,'linearGradient');
      gradient.id='course-route-'+crypto.randomUUID();gradient.setAttribute('gradientUnits','userSpaceOnUse');
      for(const offset of ['0%','100%']){const stop=document.createElementNS(ns,'stop');stop.setAttribute('offset',offset);gradient.append(stop);}
      defs.append(gradient);segment.gradient=gradient;
    }
    const gradient=segment.gradient,first=courseMap.latLngToLayerPoint(segment.path[0]),last=courseMap.latLngToLayerPoint(segment.path.at(-1));
    gradient.setAttribute('x1',first.x);gradient.setAttribute('y1',first.y);
    gradient.setAttribute('x2',first.x===last.x&&first.y===last.y?last.x+1:last.x);gradient.setAttribute('y2',last.y);
    gradient.children[0].setAttribute('stop-color',courseRouteGray(start));
    gradient.children[1].setAttribute('stop-color',courseRouteGray(end));
    return 'url(#'+gradient.id+')';
  }
  function updateCourseRouteProgress(){
    const ids=dayStops().map(stop=>stop.id),selected=ids.indexOf(currentStopId);
    const active=segment=>{const end=ids.indexOf(segment.endId);return selected>=0&&end>0&&end<=selected;};
    const total=courseRouteSegments.filter(active).reduce((sum,segment)=>sum+(segment.length||1),0);
    let passed=0;
    courseRouteSegments.forEach(segment=>{
      const on=active(segment),length=segment.length||1;
      const color=on?courseRouteGradient(segment,passed/total,(passed+length)/total):'#737373';
      segment.layer.setStyle({color,weight:on?4.5:2.5,opacity:1});
      if(on)passed+=length;
    });
  }
  function syncTimelineProgress(animate=false){
    const timeline=document.querySelector('.cx-timeline');if(!timeline)return;
    const buttons=[...timeline.querySelectorAll('[data-course-current]')];if(!buttons.length)return;
    const top=timeline.getBoundingClientRect().top;
    const centers=buttons.map(button=>{const rect=button.getBoundingClientRect();return rect.top+rect.height/2-top;});
    const selected=Math.max(0,buttons.findIndex(button=>button.dataset.courseCurrent===currentStopId));
    // 2026-12-06 선은 1번 동그라미 가운데에서 시작해요(그 위로 선이 삐져나오지 않게).
    const start=centers[0],length=Math.max(0,centers.at(-1)-start);
    timeline.classList.toggle('is-progress-ready',animate);
    timeline.style.setProperty('--timeline-start',`${start}px`);
    timeline.style.setProperty('--timeline-length',`${length}px`);
    timeline.style.setProperty('--timeline-progress',length?String((centers[selected]-start)/length):'0');
  }
  const coursePhotoMotions=new WeakMap();
  function coursePhotoPages(button){
    const place=findPlace(button.dataset.coursePhotoNext);if(!place)return null;
    const photos=placeCoverPhotos(place);
    return {index:coverIndices.get(place.id)||0,photos:photos.map(photo=>[photo]),labels:photos.map(()=>`${place.title} 사진`)};
  }
  function prepareCoursePhoto(button){
    const existing=coursePhotoMotions.get(button);if(existing)return existing;
    const pages=coursePhotoPages(button),current=button.querySelector('.cx-photo-panel');
    if(!current||!pages||pages.photos.length<2)return null;
    const width=button.clientWidth;if(!width)return null;
    const panels=[{node:current,offset:0}];
    for(const offset of [-1,1]){
      const index=(pages.index+offset+pages.photos.length)%pages.photos.length;
      button.insertAdjacentHTML('beforeend',coverPanel(pages.photos[index],pages.labels[index]));
      const node=button.lastElementChild;
      node.classList.add('cx-photo-preview');node.setAttribute('aria-hidden','true');
      panels.push({node,offset});
    }
    let frame=null,delta=0,finished=false;
    const motion={width,dx:0,settling:false,
      move(dx){
        motion.dx=Math.max(-width,Math.min(width,dx));
        panels.forEach(({node,offset})=>{node.style.transform=`translate3d(${motion.dx+offset*width}px,0,0)`;});
      },
      finish(){
        if(finished)return;finished=true;
        if(frame!==null)cancelAnimationFrame(frame);
        panels.filter(panel=>panel.offset).forEach(({node})=>node.remove());
        current.style.transform='';coursePhotoMotions.delete(button);
        if(delta&&button.isConnected&&page==='course'){
          changeCover(button,delta);
        }
      },
      settle(step){
        if(motion.settling)return;motion.settling=true;delta=Math.sign(step);
        const from=motion.dx,to=-delta*width,distance=Math.abs(to-from);
        if(distance<.5||matchMedia('(prefers-reduced-motion: reduce)').matches){motion.finish();return;}
        // Match the home carousel's cubic ease-out and distance-based 520ms timing.
        const duration=520*Math.min(1,.55+distance/width*.45),start=performance.now();
        const tick=now=>{
          if(!button.isConnected||page!=='course'){delta=0;motion.finish();return;}
          const t=Math.min(1,(now-start)/duration),eased=1-Math.pow(1-t,3);
          motion.move(from+(to-from)*eased);
          if(t<1)frame=requestAnimationFrame(tick);else motion.finish();
        };
        frame=requestAnimationFrame(tick);
      }
    };
    coursePhotoMotions.set(button,motion);motion.move(0);return motion;
  }
  function slideCoursePhoto(button,delta=1){
    coursePhotoMotions.get(button)?.finish();
    prepareCoursePhoto(button)?.settle(delta);
  }
  let photoSwipe=null;
  document.addEventListener('pointerdown',event=>{
    const button=event.target.closest('[data-course-photo-next]');
    if(page!=='course'||!button||event.button!==0||event.isPrimary===false)return;
    coursePhotoMotions.get(button)?.finish();
    photoSwipe={button,id:event.pointerId,x:event.clientX,y:event.clientY,dragged:false,motion:null,hist:[[performance.now(),event.clientX]]};
  });
  document.addEventListener('pointermove',event=>{
    const swipe=photoSwipe;if(!swipe||swipe.id!==event.pointerId)return;
    const dx=event.clientX-swipe.x,dy=event.clientY-swipe.y;
    if(!swipe.dragged&&Math.abs(dy)>Math.max(8,Math.abs(dx))){photoSwipe=null;return;}
    if(!swipe.dragged&&Math.abs(dx)>8&&Math.abs(dx)>Math.abs(dy)){
      swipe.motion=prepareCoursePhoto(swipe.button);
      if(!swipe.motion){photoSwipe=null;return;}
      swipe.dragged=true;
      try{swipe.button.setPointerCapture(event.pointerId);}catch{}
    }
    if(swipe.dragged){
      swipe.motion.move(dx);
      swipe.hist.push([performance.now(),event.clientX]);if(swipe.hist.length>6)swipe.hist.shift();
      if(event.cancelable)event.preventDefault();
    }
  },{passive:false});
  function endPhotoSwipe(event,cancelled=false){
    const swipe=photoSwipe;if(!swipe||swipe.id!==event.pointerId)return;
    photoSwipe=null;
    if(swipe.dragged){
      suppressClickUntil=Date.now()+350;
      const dx=event.clientX-swipe.x,[time,x]=swipe.hist[0];
      const velocity=(event.clientX-x)/Math.max(1,performance.now()-time);
      const advance=!cancelled&&swipe.button.isConnected&&(Math.abs(dx)>swipe.motion.width*.18||Math.abs(velocity)>.35);
      swipe.motion.settle(advance?(Math.abs(velocity)>.35?velocity<0?1:-1:dx<0?1:-1):0);
    }
  }
  document.addEventListener('pointerup',event=>endPhotoSwipe(event));
  document.addEventListener('pointercancel',event=>endPhotoSwipe(event,true));
  document.addEventListener('lostpointercapture',event=>endPhotoSwipe(event,true));
  let photoWheel=null,photoWheelDistance=0,photoWheelLock=0;
  document.addEventListener('wheel',event=>{
    const button=event.target.closest('[data-course-photo-next]');
    if(page!=='course'||!button||Math.abs(event.deltaX)<=Math.abs(event.deltaY))return;
    if(event.cancelable)event.preventDefault();
    const now=performance.now();if(now<photoWheelLock)return;
    if(photoWheel!==button){photoWheel=button;photoWheelDistance=0;}
    photoWheelDistance+=event.deltaX;
    if(Math.abs(photoWheelDistance)>40){slideCoursePhoto(button,photoWheelDistance>0?1:-1);photoWheelDistance=0;photoWheelLock=now+450;}
  },{passive:false});
  const stopTime=()=>{const last=dayStops().at(-1)?.time||'08:30';const [h,m]=last.split(':').map(Number);const total=Math.min(h*60+m+90,23*60+45);return `${String(Math.floor(total/60)).padStart(2,'0')}:${String(total%60).padStart(2,'0')}`};
  const coordinates=item=>item.lat!=null&&item.lng!=null?[item.lat,item.lng]:undefined;
  const mapPlace=place=>({lat:place.lat,lng:place.lng,
    countryCode:place.sourceItem?.mapLocations?.[place.locationIndex]?.country_code
      ||place.sourceItem?.mapLocations?.[place.locationIndex]?.countryCode||'',
    coordinateSource:place.sourceItem?.mapLocations?.[place.locationIndex]?.coordinate_source
      ||place.sourceItem?.mapLocations?.[place.locationIndex]?.provider||''});
  const sameMapRegion=entries=>{
    const region=entries.map(({place})=>mapPlace(place)).map(window.PinmapMapProviders.placeProvider).find(Boolean);
    return entries.filter(({place})=>region&&window.PinmapMapProviders.placeProvider(mapPlace(place))===region);
  };
  /* 2026-11-24 코스 목록 카드 · 사진 경로 지도 · 순서 타임라인 */
  const cssVar=name=>(typeof getComputedStyle==='function'&&getComputedStyle(document.documentElement).getPropertyValue(name).trim())||'#333333';
  const categoryOf=place=>{const label=place.category||'';const c=typeof PinmapCategories!=='undefined'&&PinmapCategories.all.find(x=>x.label===label||(x.aliases||[]).includes(label));return {id:c?.id||'other',label:c?.label||label||'장소'};};
  const chip=place=>{const c=categoryOf(place);return `<span class="course-chip"><i class="course-chip-icon" style="--chip-icon:url('img/category/${esc(c.id)}-inactive.svg?v=20261127d')" aria-hidden="true"></i><span class="pm-truncate">${esc(c.label)}</span></span>`;};
  const chips=(places,max=2)=>{const seen=new Map();places.forEach(place=>{const c=categoryOf(place);if(!seen.has(c.label))seen.set(c.label,place)});const list=[...seen.values()];return list.slice(0,max).map(chip).join('')+(list.length>max?`<span class="course-chip course-chip-more">+${list.length-max}</span>`:'');};
  const walkingLegCache=new Map();
  async function walkingLeg(start,end){
    const key=JSON.stringify([start,end]);
    if(!walkingLegCache.has(key)){
      const task=fetch('/api/walking-route',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'walking_route',start,end})})
        .then(async response=>{if(!response.ok)throw Error('walking_route_unavailable');return response.json()})
        .then(result=>{if(!Array.isArray(result.path)||result.path.length<2||!Number.isFinite(result.meters))throw Error('walking_route_invalid');return result});
      walkingLegCache.set(key,task);
      task.catch(()=>walkingLegCache.delete(key));
    }
    return walkingLegCache.get(key);
  }
  async function drawWalkingRoute(map,points,style,id,isCurrent,onLeg){
    if(points.length<2||typeof fetch!=='function')return;
    const results=await Promise.allSettled(points.slice(1).map((point,index)=>walkingLeg(points[index],point)));
    if(!isCurrent())return;
    const legs=results.filter(result=>result.status==='fulfilled').map(result=>result.value);
    const path=legs.flatMap(leg=>leg.path);
    results.forEach((result,index)=>{
      if(result.status!=='fulfilled')return;
      const layer=L.polyline(result.value.path,{...style,interactive:false}).addTo(map);
      onLeg?.(layer,index,result.value.path);
    });
    if(path.length)map.fitBounds(path,{padding:style.padding||[44,44],maxZoom:16});
    return legs.map(leg=>leg.path);
  }
  // Choose cover positions in screen space, away from route segments and every stop dot.
  function coursePhotoLayout(points,routes,width,height,size=48){
    const boxes=[],half=size/2,pad=8;
    const contains=(box,p,margin=0)=>p.x>=box.x-margin&&p.x<=box.x+size+margin&&p.y>=box.y-margin&&p.y<=box.y+size+margin;
    const hits=(a,b,box)=>{
      let near=0,far=1;
      for(const axis of ['x','y']){
        const delta=b[axis]-a[axis],min=box[axis]-5,max=box[axis]+size+5;
        if(Math.abs(delta)<.001){if(a[axis]<min||a[axis]>max)return false;continue;}
        const t1=(min-a[axis])/delta,t2=(max-a[axis])/delta;
        near=Math.max(near,Math.min(t1,t2));far=Math.min(far,Math.max(t1,t2));
        if(near>far)return false;
      }
      return true;
    };
    return points.map((point,index)=>{
      if(point.x<0||point.x>width||point.y<0||point.y>height)return {x:point.x-half,y:point.y-half};
      const candidates=[];
      for(const gap of [12,24,36])for(let turn=0;turn<8;turn++){
        const angle=(turn+(index%2?0:4))*Math.PI/4,distance=half+gap;
        const box={x:Math.max(pad,Math.min(width-size-pad,point.x+Math.cos(angle)*distance-half)),y:Math.max(pad,Math.min(height-size-pad,point.y+Math.sin(angle)*distance-half))};
        const overlaps=boxes.filter(other=>box.x<other.x+size+8&&box.x+size+8>other.x&&box.y<other.y+size+8&&box.y+size+8>other.y).length;
        const coveredDots=points.filter(p=>contains(box,p,8)).length;
        const coveredLines=routes.reduce((count,path)=>count+path.slice(1).filter((p,i)=>hits(path[i],p,box)).length,0);
        const travel=Math.hypot(box.x+half-point.x,box.y+half-point.y);
        candidates.push({...box,score:coveredDots*1000000+overlaps*100000+coveredLines*10000+travel});
      }
      candidates.sort((a,b)=>a.score-b.score);
      const best=candidates[0];boxes.push(best);return {x:best.x,y:best.y};
    });
  }
  // 지도 화면의 장소 핀과 같은 원형 사진 핀 + 순서 번호
  // 사진은 잘리지 않게 원 안에 전부 보이고(contain), 남는 자리는 같은 사진을 흐리게 채워요 (지도 화면 핀과 같은 방식)
  const photoPin=(place,index,size)=>{const src=esc(thumbnail(place));return `<span class="course-photo-pin is-${size}"><span class="course-photo-pin-img"><img class="course-photo-pin-front" src="${src}" alt=""></span></span>`;};
  const previewPhoto=place=>`<span class="course-preview-photo"><img src="${esc(thumbnail(place))}" alt=""></span>`;
  function previewPhotoAnchor(map,point,index){
    const size=map.getSize(),pixel=map.latLngToContainerPoint(point),photo=28,gap=9;
    const above=pixel.y-photo-gap,below=pixel.y+gap;
    const top=index%2===0?(below+photo<=size.y-4?below:above):(above>=4?above:below);
    const left=Math.max(4,Math.min(size.x-photo-4,pixel.x-photo/2));
    return [pixel.x-left,pixel.y-top];
  }
  const openStopMap=place=>{
    const name=String(place?.title||'').trim();if(!name)return;
    window.open(`https://map.naver.com/p/search/${encodeURIComponent(name)}`,'_blank','noopener,noreferrer');
  };
  const openStopContent=(place,trigger)=>{
    if(!place)return;
    window.pmDetailPlace=null;
    openDetail(place.sourceId,trigger);
  };
  pageName.course='코스 만들기';
  pageName.courses='저장한 코스';
  pages.courses=function(){
    const groups=PinmapMapCourseList.group(window.PinmapCourses.list());
    return `<section class="coursepage course-list-page lm-drawn-map">
      <header class="cx-head"><button class="cx-back" data-page="my" aria-label="마이페이지로 돌아가기">${icon('back')}</button><h1>저장한 코스</h1><button type="button" class="course-ai-entry" data-course-ai-open>${dtAiSparkIcon()}<span>AI 코스 추천</span></button></header>
      <div class="cx-body">
        <div class="lm-drawn-course-list">${PinmapMapCourseList.section('앞으로 갈 코스',groups.upcoming,'예정된 코스가 없어요.',esc,{source:'saved'})}<button type="button" class="pm-course-add" data-course-new aria-label="코스 추가하기">${icon('plus')}</button>${PinmapMapCourseList.section('지난 코스',groups.past,'지난 코스가 없어요.',esc,{source:'saved'})}</div>
      </div></section>`;
  };
  // 2026-12-06 편집 모드: 왼쪽 번호가 빈 선택 원으로 바뀌고, 오른쪽에 순서 바꾸기 손잡이(≡), 아래 '전체 선택·N곳 삭제'
  let selectedStops=new Set(),editMode=false;
  pages.course=function(){
    const stops=dayStops().map(stop=>({...stop,place:findPlace(stop.id)})).filter(stop=>stop.place);
    const places=stops.map(stop=>stop.place);
    const currentIndex=Math.max(0,stops.findIndex(stop=>stop.id===currentStopId));
    selectedStops=new Set([...selectedStops].filter(id=>stops.some(stop=>stop.id===id)));
    if(!stops.length)editMode=false;
    return `<section class="coursepage cx-detail ${editing?'is-editing':''}${editMode?' is-edit-mode':''}">
      <header class="cx-head"><button class="cx-back" data-page="${courseOrigin}" aria-label="${courseOrigin==='map'?'지도로 돌아가기':'저장한 코스로 돌아가기'}">${icon('back')}</button>
        <h1><input class="cx-title" data-course-field="title" aria-label="코스 이름, 눌러서 수정" title="눌러서 이름 수정" maxlength="50" value="${esc(course.title)}" readonly></h1>
        </header>
      <div class="cx-body">
        <div class="cx-map course-map-wrap course-map-pattern"><div id="course-map" aria-label="코스 장소와 이동 순서 지도"></div></div>
        ${course.aiReason?`<p class="course-ai-note">${esc(course.aiReason)}</p>`:''}
        ${stops.length?`<div class="cx-section-head"><h2>코스 순서</h2><button type="button" class="cx-edit-toggle${editMode?' is-on':''}" data-course-editmode aria-pressed="${editMode}">${icon('reorder')}<span>${editMode?'완료':'편집'}</span></button></div>
        <ol class="course-timeline cx-timeline">${stops.map((stop,index)=>`<li class="course-row${index===currentIndex?' is-current':index<currentIndex?' is-past':''}${selectedStops.has(stop.id)?' is-selected':''}" data-course-id="${esc(stop.id)}"><button type="button" class="cx-select" data-course-select="${esc(stop.id)}" aria-pressed="${selectedStops.has(stop.id)}" aria-label="${esc(stop.place.title)} 선택" tabindex="${editMode?0:-1}">${icon('check')}</button><button type="button" class="cx-step-control" data-course-current="${esc(stop.id)}" aria-label="${index+1}번째 ${esc(stop.place.title)}, 현재 순서로 선택" ${index===currentIndex?'aria-current="step"':''}><span class="cx-num">${index+1}</span></button><article class="course-card cx-stop" tabindex="0" data-course-stop="${esc(stop.id)}" aria-label="${index+1}번째, ${esc(stop.place.title)}. 눌러서 게시물 상세 보기, 왼쪽 손잡이로 순서 변경"><button class="course-drag-handle cx-grip" data-course-drag aria-label="${esc(stop.place.title)} 순서 변경" title="끌어서 순서 변경, 방향키 위/아래로 이동">${icon('drag')}</button><span class="cx-stop-copy"><span class="cx-chips cx-chips-top">${chip(stop.place)}</span><b>${esc(stop.place.title)}</b><a class="cx-stop-address" data-course-address="${esc(stop.id)}" href="https://map.naver.com/p/search/${encodeURIComponent(stop.place.title)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(stop.place.title)} 네이버 지도 검색">${esc(stop.place.address?.trim()||'네이버 지도 검색')}</a></span>${coverMarkup(stop.place)}</article></li>`).join('')}</ol>
        `:'<div class="course-empty">코스가 비어 있어요.<br>저장한 장소를 추가해 보세요.</div>'}
        ${editMode&&stops.length?`<div class="cx-actions cx-edit-actions"><button type="button" class="cx-action-ghost" data-course-select-all>${stops.length&&selectedStops.size===stops.length?'전체 선택 해제':'전체 선택'}</button><button type="button" class="cx-action-danger" data-course-remove-selected ${selectedStops.size?'':'disabled'}>${selectedStops.size?`${selectedStops.size}곳 삭제`:'삭제'}</button></div>`:`<div class="cx-actions"><button type="button" class="cx-action-edit" data-course-picker aria-haspopup="dialog" aria-label="장소 추가하기">${icon('plus')}</button><button type="button" class="cx-action-save course-save" data-course-save><span>코스 저장하기</span><span class="cx-action-symbol" aria-hidden="true"><svg class="cx-direction" viewBox="0 0 24 24"><path d="M12 2 22 12 12 22 2 12Z"/><path d="M8 15v-4h7m-3-3 3 3-3 3"/></svg></span></button></div>`}
      </div>
    </section>`;
  };
  // 2026-11-10 '장소 추가하기'는 화면 안에 목록을 펼치지 않고 아래 시트로 열어요. 여러 곳을 연달아 추가할 수 있어요.
  // 2026-11-10 코스 만드는 순서: 이름 정하기 → 장소 고르기 → 순서 확인 → 저장
  function courseSteps(count){
    const saved=courses.find(value=>value.id===course.id);
    const done=[course.title.trim()&&course.title!=='새 코스',count>0,count>1,!!saved&&JSON.stringify(saved)===JSON.stringify(course)];
    const current=done.findIndex(v=>!v);
    return `<ol class="course-steps" aria-label="코스 만드는 순서">${['이름 정하기','장소 고르기','순서 확인','저장'].map((label,i)=>`<li class="${done[i]?'done':''} ${i===current?'now':''}" ${i===current?'aria-current="step"':''}><span>${done[i]?icon('check'):i+1}</span>${label}</li>`).join('')}</ol>`;
  }
  // 장소 추가 시트의 거리 기준: 지금 고른 위치(마이 '위치 편집'의 첫 위치)에서 직선거리
  const RANGES=[['all','전체',Infinity],['walk1','도보 1km',1],['walk3','도보 3km',3],['car10','차량 10km',10]];
  const refPoint=()=>{const name=typeof myPlaces==='function'?myPlaces()[0]:'';const d=typeof settings!=='undefined'&&settings.placeDetails?.[name];if(Number.isFinite(d?.lat)&&Number.isFinite(d?.lng))return {name,point:[d.lat,d.lng]};return {name:name||'성수동',point:({청파동:[37.5485,126.9673]})[name]||[37.5445,127.043]};};
  const kmBetween=(a,b)=>{const r=Math.PI/180,dLat=(b[0]-a[0])*r,dLng=(b[1]-a[1])*r,h=Math.sin(dLat/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin(dLng/2)**2;return 12742*Math.asin(Math.sqrt(h));};
  function pickerBody(){
    const ref=refPoint(),limit=(RANGES.find(r=>r[0]===pickRange)||RANGES[0])[2];
    const available=eligible().filter(item=>!dayStops().some(stop=>stop.id===item.id)).filter(item=>{if(limit===Infinity)return true;const p=coordinates(item);return p&&kmBetween(ref.point,p)<=limit;});
    return `<div class="course-range" role="group" aria-label="거리 기준">${RANGES.map(([key,label])=>`<button type="button" data-course-range="${key}" aria-pressed="${pickRange===key}">${label}</button>`).join('')}</div><p class="hint course-picker-hint">${pickRange==='all'?'저장한 장소 중에서 골라 주세요.':`${esc(ref.name)}에서 ${esc((RANGES.find(r=>r[0]===pickRange)||RANGES[0])[1])} 안에 있는 장소예요.`} 추가한 순서대로 코스가 이어져요.</p><div class="course-picker">${available.length?available.map(item=>`<div class="course-option"><img src="${esc(thumbnail(item))}" alt=""><div><b>${esc(item.title)}</b><small>${esc([item.category||item.type,item.address].filter(Boolean).join(', '))}</small></div><button type="button" data-course-add="${esc(item.id)}" aria-label="${esc(item.title)} 코스에 추가">추가</button></div>`).join(''):(pickRange==='all'?'<p class="course-picker-empty">추가할 수 있는 장소를 모두 담았어요.</p>':'<p class="course-picker-empty">이 거리 안에 저장한 장소가 없어요.<br>거리 기준을 넓혀 보세요.</p>')}</div>`;
  }
  function openPicker(){
    if(typeof modal!=='function')return;
    modal('장소 추가',pickerBody());
    const sheet=document.querySelector('#sheet');if(!sheet)return;
    sheet.classList.add('course-picker-sheet');
    sheet.addEventListener('close',()=>sheet.classList.remove('course-picker-sheet'),{once:true});
  }
  function openAiDialog(){
    const candidates=aiCandidates([],false);
    if(candidates.length<3){toast('위치가 확인된 저장 장소가 3곳 이상 필요해요.');return;}
    const options=[3,4,5].filter(count=>count<=candidates.length);
    modal('AI 코스 추천',`<form class="course-ai-form" data-course-ai-form>
      <p>저장한 장소 ${candidates.length}곳에서 선택한 조건에 맞춰 추천해요. 추천에는 AI 분석 1회를 사용해요.</p>
      <fieldset class="course-ai-times"><legend>만남 시간대</legend><label>시작 시간<input type="time" name="start_time" value="12:00" required></label><label>종료 시간<input type="time" name="end_time" value="18:00" required></label></fieldset>
      <fieldset class="course-ai-categories"><legend>원하는 카테고리 <small>여러 개 선택 가능</small></legend>${PinmapCategories.all.filter(category=>candidates.some(place=>PinmapCategories.of(place.sourceItem||place).id===category.id)).map(category=>`<label><input type="checkbox" name="categories" value="${esc(category.id)}"><span>${esc(category.label)}</span></label>`).join('')}</fieldset>
      <label>원하는 분위기 <small>선택</small><input name="theme" maxlength="80" placeholder="예: 조용한 카페와 전시" autocomplete="off"></label>
      <label>방문할 장소 수<select name="count">${options.map(count=>`<option value="${count}" ${count===Math.min(4,candidates.length)?'selected':''}>${count}곳</option>`).join('')}</select></label>
      <p class="course-ai-note">방문 시간은 선택한 시간대 안의 제안이에요. 영업시간과 이동시간은 방문 전에 확인해 주세요.</p>
      <button type="submit" class="course-ai-submit">코스 추천받기</button>
      <p class="course-ai-error" role="alert" hidden></p>
    </form>`);
    document.querySelector('#sheet')?.addEventListener('close',()=>aiController?.abort(),{once:true});
    document.querySelector('[data-course-ai-form] input')?.focus();
  }
  async function recommendAi(form){
    if(aiRecommending)return;
    const categories=[...form.querySelectorAll('[name="categories"]:checked')].map(input=>input.value);
    const candidates=aiCandidates(categories),count=Number(form.elements.count.value);
    const start=form.elements.start_time.value,end=form.elements.end_time.value;
    const minutes=value=>/^([01]\d|2[0-3]):[0-5]\d$/.test(value)?Number(value.slice(0,2))*60+Number(value.slice(3)):NaN;
    const button=form.querySelector('[type="submit"]'),error=form.querySelector('.course-ai-error');
    const fail=message=>{error.textContent=message;error.hidden=false;};
    if(!categories.length){fail('원하는 카테고리를 하나 이상 선택해 주세요.');return;}
    if(categories.length>count){fail('선택한 카테고리 수 이상으로 방문할 장소 수를 정해 주세요.');return;}
    if(!Number.isFinite(minutes(start))||!Number.isFinite(minutes(end))||minutes(end)-minutes(start)<count*30){fail('종료 시간은 시작 시간보다 늦게, 장소당 최소 30분 이상으로 선택해 주세요.');return;}
    if(![3,4,5].includes(count)||candidates.length<count){fail(`선택한 카테고리에 위치가 확인된 장소가 ${candidates.length}곳 있어요. 카테고리를 추가하거나 방문 장소 수를 줄여 주세요.`);return;}
    aiRecommending=true;aiController=new AbortController();button.disabled=true;button.textContent='추천 코스 만드는 중…';error.hidden=true;
    try{
      if(!await window.PinmapAiConsent.request())throw Error('AI 분석에 동의하지 않아 추천하지 않았어요. 코스 직접 만들기는 그대로 쓸 수 있어요.');
      aiController.signal.throwIfAborted();
      const client=await PinmapAuth.ready();
      const {data}=await client.auth.getSession();
      if(!data?.session?.access_token)throw Error('다시 로그인해 주세요.');
      const response=await fetch('/api/course-recommend',{method:'POST',headers:{'Content-Type':'application/json',
        Authorization:`Bearer ${data.session.access_token}`},body:JSON.stringify({action:'course_recommend',place_ids:candidates.map(place=>place.id),
          count,theme:form.elements.theme.value.trim(),categories,start_time:start,end_time:end}),cache:'no-store',signal:aiController.signal});
      const result=await response.json();
      if(aiController.signal.aborted||page!=='courses'||!document.querySelector('#sheet')?.open)return;
      if(result.error==='ai_consent_required')window.PinmapAiConsent.reset();
      if(!response.ok)throw Error(result.error==='ai_consent_required'?'AI 분석 동의가 필요해요. 다시 누르면 동의 화면을 보여드려요.':response.status===402?'AI 분석 이용 가능 횟수를 확인해 주세요.':
        response.status===401?'다시 로그인해 주세요.':response.status===400?'선택 조건에 맞는 장소가 부족하거나 시간대가 올바르지 않아요. 조건을 다시 확인해 주세요.':'코스를 추천하지 못했어요. 잠시 후 다시 시도해 주세요.');
      const ids=result.place_ids;
      if(!Array.isArray(ids)||ids.length!==count||new Set(ids).size!==count||ids.some(id=>!candidates.some(place=>place.id===id)))
        throw Error('추천 결과를 확인하지 못했어요. 다시 시도해 주세요.');
      if(!Array.isArray(result.stop_times)||result.stop_times.length!==count||result.stop_times.some((time,index)=>!Number.isFinite(minutes(time))||minutes(time)<minutes(start)||minutes(time)>=minutes(end)||(index>0&&minutes(time)<=minutes(result.stop_times[index-1]))))throw Error('추천 시간 정보를 확인하지 못했어요. 다시 시도해 주세요.');
      document.querySelector('#sheet')?.close();
      openCourse({id:newId(),title:result.title||'추천 코스',date:today,
        days:[ids.map((id,index)=>({id,time:result.stop_times[index]}))],
        aiReason:result.reason||''});
    }catch(cause){if(cause.name!=='AbortError'){error.textContent=cause.message||'코스를 추천하지 못했어요.';error.hidden=false;}}
    finally{aiRecommending=false;aiController=null;if(button.isConnected){button.disabled=false;button.textContent='코스 추천받기';}}
  }
  document.addEventListener('submit',event=>{const form=event.target.closest('[data-course-ai-form]');if(form){event.preventDefault();recommendAi(form);}});
  window.unmountCourseThumbnails=()=>{thumbnailMaps.splice(0).forEach(map=>map.remove())};
  window.mountCourseThumbnails=()=>{
    window.unmountCourseThumbnails();
    if(!window.L)return;
    document.querySelectorAll('[data-course-map]').forEach(element=>{
      const drawn=element.classList.contains('lm-drawn-course-map');
      const saved=courses.find(value=>value.id===element.dataset.courseMap);if(!saved)return;
      const stops=sameMapRegion(saved.days.flat().map((stop,index)=>({place:findPlace(stop.id),index})).filter(({place})=>place));
      const points=stops.map(({place,index})=>({point:coordinates(place),place,index})).filter(stop=>stop.point);
      if(!points.length)return;
      const map=L.map(element,{zoomControl:false,scrollWheelZoom:false,doubleClickZoom:false,touchZoom:false,boxZoom:false,dragging:false,keyboard:false,zoomAnimation:false,fadeAnimation:false}).setView(points[0].point,15);
      thumbnailMaps.push(map);
      if(points.length>1){
        map.fitBounds(points.map(stop=>stop.point),{padding:[26,26],maxZoom:16});
        drawWalkingRoute(map,points.map(stop=>stop.point),{color:drawn?'#282828':cssVar('--color-on-surface'),weight:drawn?2.5:2,opacity:drawn?1:.8,lineJoin:'round',padding:[26,26]},saved.id,()=>thumbnailMaps.includes(map));
      }
      points.forEach(({point})=>L.circleMarker(point,{radius:drawn?4:2.5,weight:0,fillColor:drawn?'#282828':cssVar('--color-on-surface'),fillOpacity:1,interactive:false}).addTo(map));
      points.forEach(({point,place,index})=>L.marker(point,{interactive:false,keyboard:false,icon:L.divIcon(drawn?{
        className:'course-preview-marker',html:previewPhoto(place),iconSize:[28,28],iconAnchor:previewPhotoAnchor(map,point,index)
      }:{className:'course-photo-marker',html:photoPin(place,index,'sm'),iconSize:[28,28],iconAnchor:[14,14]})}).addTo(map));
      window.attachPinmapBasemap(map);
      map.attributionControl.remove();
    });
  };
  window.unmountCourseMap=()=>{courseRouteSegments=[];courseTimelineObserver?.disconnect();courseTimelineObserver=null;if(courseMap){courseMap.remove();courseMap=null}};
  window.mountCourseMap=()=>{
    window.unmountCourseMap();
    syncTimelineProgress();
    const timeline=document.querySelector('.cx-timeline');
    if(timeline&&typeof ResizeObserver!=='undefined'){courseTimelineObserver=new ResizeObserver(()=>syncTimelineProgress());courseTimelineObserver.observe(timeline);}
    if(!window.L||!document.getElementById('course-map'))return;
    courseMap=L.map('course-map',{zoomControl:false,attributionControl:false,scrollWheelZoom:false,zoomAnimation:false,dragging:true,keyboard:false}).setView([37.5665,126.978],14);
    const map=courseMap;
    L.control.zoom({position:'bottomleft',zoomInTitle:'지도 확대',zoomOutTitle:'지도 축소',zoomInText:icon('plus'),zoomOutText:'<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>'}).addTo(courseMap);
    const points=[],ink='#737373';
    const stops=sameMapRegion(dayStops().map((stop,index)=>({place:findPlace(stop.id),index})).filter(({place})=>place));
    stops.forEach(({place,index})=>{const point=coordinates(place);if(!point)return;points.push({point,place,index})});
    // 사진 핀 아래로 이동 경로(방문 순서대로 잇는 선)와 장소 점을 그려요
    const photoIcon=(place,index,anchor=[24,24])=>L.divIcon({className:'course-photo-marker is-clickable',html:photoPin(place,index,'md'),iconSize:[48,48],iconAnchor:anchor});
    const pointPane=map.createPane('course-points');pointPane.style.zIndex='450';pointPane.style.pointerEvents='none';
    points.forEach(({point})=>L.circleMarker(point,{pane:'course-points',radius:8,weight:0,fillColor:'#000000',fillOpacity:.15,interactive:false,className:'course-point-halo'}).addTo(map));
    points.forEach(({point})=>L.circleMarker(point,{pane:'course-points',radius:4,weight:1.5,color:'#000000',fillColor:'#ffffff',fillOpacity:1,interactive:false,className:'course-point'}).addTo(map));
    const photos=points.map(({point,place,index})=>L.marker(point,{keyboard:true,title:`${index+1}. ${place.title} 게시물 상세 보기`,alt:`${index+1}번째 ${place.title}`,riseOnHover:true,icon:photoIcon(place,index)}).on('click',event=>openStopContent(place,event.originalEvent?.target)).addTo(map));
    function positionPhotos(){
      if(courseMap!==map)return;
      const size=map.getSize(),pixels=points.map(p=>map.latLngToContainerPoint(p.point));
      const layout=coursePhotoLayout(pixels,[pixels],size.x,size.y);
      photos.forEach((marker,i)=>{
        marker.setIcon(photoIcon(points[i].place,points[i].index,[pixels[i].x-layout[i].x,pixels[i].y-layout[i].y]));
      });
    }
    map.on('resize',()=>{positionPhotos();updateCourseRouteProgress();});
    map.on('zoomend viewreset',updateCourseRouteProgress);
    if(points.length>1)drawWalkingRoute(map,points.map(p=>p.point),{color:ink,weight:2.5,opacity:1,lineJoin:'round',lineCap:'round',className:'course-route-segment',padding:[56,56]},course.id,()=>courseMap===map,(layer,index,path)=>{const length=path.slice(1).reduce((sum,point,i)=>sum+kmBetween(path[i],point),0);courseRouteSegments.push({layer,endId:points[index+1].place.id,path,length});updateCourseRouteProgress();});
    if(points.length>1)courseMap.fitBounds(points.map(p=>p.point),{padding:[56,56],maxZoom:16});
    else if(points.length===1)courseMap.setView(points[0].point,15);
    window.attachPinmapBasemap(courseMap);
    positionPhotos();
    requestAnimationFrame(()=>courseMap?.invalidateSize());
  };
  const renderInPlace=()=>{const y=window.scrollY;render();window.scrollTo(0,y);requestAnimationFrame(()=>window.scrollTo(0,y))};
  const refresh=()=>{save();renderInPlace()};
  let gesture=null,holdTimer=null,dragFrame=null,suppressClickUntil=0;
  const enterEdit=()=>{
    editing=true;
    document.querySelector('.coursepage')?.classList.add('is-editing');
  };
  function dragTick(){
    if(!gesture?.active)return;
    const g=gesture;
    if(!g.row.isConnected){endGesture(true);return;}
    g.ghost.style.top=`${g.y-g.offset}px`;
    const edge=85, height=window.innerHeight;
    const speed=g.y<edge?-Math.ceil((edge-g.y)/7):g.y>height-edge?Math.ceil((g.y-height+edge)/7):0;
    if(speed)window.scrollBy(0,speed);
    placeRow(g);
    dragFrame=requestAnimationFrame(dragTick);
  }
  function placeRow(g){
    const rows=[...g.row.parentNode.querySelectorAll('.course-row')].filter(row=>row!==g.row);
    const next=rows.find(row=>{const rect=row.getBoundingClientRect();return g.y<rect.top+rect.height/2});
    if(g.row.nextElementSibling===(next||null))return;
    const move=()=>g.row.parentNode.insertBefore(g.row,next||null);
    window.PinmapFx?window.PinmapFx.flipRows(rows,move):move();
  }
  function activateDrag(){
    if(!gesture||!gesture.row.isConnected)return;
    enterEdit();
    const g=gesture,rect=g.row.getBoundingClientRect();
    g.active=true;g.offset=g.y-rect.top;
    // 끌고 다니는 카드는 코스 목록과 같은 틀(ol.cx-timeline) 안에 넣어 원래 카드와 똑같은 크기·모양을 유지해요
    const clone=g.row.cloneNode(true);clone.removeAttribute('data-course-id');
    g.ghost=document.createElement('ol');g.ghost.className=`${g.row.parentNode.className} course-drag-ghost`;g.ghost.setAttribute('aria-hidden','true');g.ghost.append(clone);
    Object.assign(g.ghost.style,{left:`${rect.left}px`,top:`${rect.top}px`,width:`${rect.width}px`});
    (document.querySelector('.coursepage')||document.body).append(g.ghost);g.row.classList.add('course-drag-placeholder');
    document.body.classList.add('course-dragging');dragTick();
  }
  function startGesture(target,x,y,id){
    const handle=target.closest('[data-course-drag]');
    if(page!=='course'||(!handle&&target.closest('button,input,a,select')))return;
    const row=target.closest('.course-row');if(!row||(!handle&&!target.closest('.course-card')))return;
    endGesture(true);
    gesture={row,x,y,startX:x,startY:y,id,active:false};
    if(editing||handle)activateDrag();else holdTimer=setTimeout(activateDrag,450);
  }
  function moveGesture(x,y,event){
    if(!gesture)return;
    if(!gesture.active&&Math.hypot(x-gesture.startX,y-gesture.startY)>10){endGesture(true);return;}
    gesture.x=x;gesture.y=y;
    if(gesture.active&&event.cancelable)event.preventDefault();
  }
  function endGesture(cancelled=false){
    clearTimeout(holdTimer);cancelAnimationFrame(dragFrame);
    const g=gesture;gesture=null;if(!g)return;
    g.ghost?.remove();g.row.classList.remove('course-drag-placeholder');document.body.classList.remove('course-dragging');
    if(!g.active)return;
    editing=false;
    suppressClickUntil=Date.now()+350;
    if(!cancelled&&g.row.isConnected){
      placeRow(g);
      const ids=[...g.row.parentNode.querySelectorAll('[data-course-id]')].map(row=>row.dataset.courseId);
      const original=dayStops();course.days[0]=[...ids.map(id=>original.find(stop=>stop.id===id)).filter(Boolean),...original.filter(stop=>!ids.includes(stop.id))];
      save();
    }
    if(page==='course')renderInPlace();
  }
  document.addEventListener('pointerdown',event=>{if(event.pointerType!=='touch'&&event.button===0){if(event.target.closest('[data-course-drag]')||(event.target.closest('.course-card')&&!event.target.closest('button,input,a,select')))event.preventDefault();startGesture(event.target,event.clientX,event.clientY,event.pointerId)}});
  document.addEventListener('pointermove',event=>{if(gesture?.id===event.pointerId)moveGesture(event.clientX,event.clientY,event)});
  document.addEventListener('pointerup',event=>{if(gesture?.id===event.pointerId){gesture.y=event.clientY;endGesture()}});
  document.addEventListener('pointercancel',()=>endGesture(true));
  document.addEventListener('touchstart',event=>{if(event.touches.length!==1){endGesture(true);return;}const t=event.touches[0];startGesture(event.target,t.clientX,t.clientY,'touch')},{passive:true});
  document.addEventListener('touchmove',event=>{if(gesture?.id==='touch'){const t=event.touches[0];moveGesture(t.clientX,t.clientY,event)}},{passive:false});
  document.addEventListener('touchend',()=>{if(gesture?.id==='touch')endGesture()});
  document.addEventListener('touchcancel',()=>endGesture(true));
  window.addEventListener('blur',()=>endGesture(true));
  document.addEventListener('contextmenu',event=>{if(event.target.closest('.course-card,[data-course-drag]'))event.preventDefault()});
  document.addEventListener('click',event=>{if(Date.now()<suppressClickUntil){event.preventDefault();event.stopImmediatePropagation()}},true);
  document.addEventListener('keydown',event=>{
    const cover=event.target.closest('[data-course-photo-next]');if(cover&&['ArrowLeft','ArrowRight'].includes(event.key)){event.preventDefault();slideCoursePhoto(cover,event.key==='ArrowLeft'?-1:1);return;}
    const card=event.target.closest('.course-card,[data-course-drag]');if(!card||event.target!==card)return;
    const handle=card.hasAttribute('data-course-drag');
    if(event.key==='Enter'||event.key===' '){event.preventDefault();if(!handle)openStopContent(findPlace(card.dataset.courseStop),card);return;}
    if((editing||handle)&&['ArrowUp','ArrowDown'].includes(event.key)){
      event.preventDefault();const id=card.closest('[data-course-id]').dataset.courseId,list=dayStops(),index=list.findIndex(stop=>stop.id===id),next=index+(event.key==='ArrowUp'?-1:1);
      editing=false;
      if(next>=0&&next<list.length){[list[index],list[next]]=[list[next],list[index]];refresh();[...document.querySelectorAll('[data-course-id]')].find(row=>row.dataset.courseId===id)?.querySelector(handle?'[data-course-drag]':'.course-card')?.focus()}
    }
    if(event.key==='Escape'){editing=false;render()}
  });
  function shareText(){
    const stops=dayStops().map(stop=>findPlace(stop.id)).filter(Boolean);
    return `${course.title}\n${course.date}\n\n`+stops.map((place,index)=>`${index+1}. ${place.title}\n${place.address||''}`).join('\n\n');
  }
  function shareFallback(text){
    const dialog=document.getElementById('sheet');
    dialog.innerHTML=`<section class="course-share-sheet"><h2>코스 공유</h2><p>코스 내용을 복사해서 친구에게 보내 보세요.</p><textarea aria-label="공유할 코스" readonly>${esc(text)}</textarea><div><button data-course-share-close>닫기</button><button data-course-share-copy>복사하기</button></div></section>`;
    dialog.showModal();
    dialog.querySelector('[data-course-share-close]').onclick=()=>dialog.close();
    dialog.querySelector('[data-course-share-copy]').onclick=async()=>{
      try{await navigator.clipboard.writeText(text);toast('코스를 복사했어요.');dialog.close();}
      catch{dialog.querySelector('textarea').select();toast('선택된 내용을 복사해 주세요.');}
    };
  }
  document.addEventListener('click',async event=>{
    if(page==='courses'&&event.target.closest('[data-course-ai-open]')){openAiDialog();return;}
    if(['map','courses'].includes(page)&&event.target.closest('[data-course-new]')){
      window.startNewCourse();return;
    }
    if(page==='courses'){
      const button=event.target.closest('[data-course-open]');const saved=button&&courses.find(value=>value.id===button.dataset.courseOpen);if(saved)openCourse(saved);
      return;
    }
    if(page!=='course')return;
    if(event.target.closest('[data-course-editmode]')){editMode=!editMode;selectedStops=new Set();renderInPlace();return;}
    if(editMode){
      if(event.target.closest('[data-course-select-all]')){const ids=dayStops().map(stop=>stop.id).filter(id=>findPlace(id));selectedStops=selectedStops.size===ids.length?new Set():new Set(ids);renderInPlace();return;}
      if(event.target.closest('[data-course-remove-selected]')){
        const n=selectedStops.size;if(!n)return;
        course.days[0]=dayStops().filter(stop=>!selectedStops.has(stop.id));selectedStops=new Set();
        if(!dayStops().length)editMode=false;
        refresh();toast(`장소 ${n}곳을 코스에서 삭제했어요.`);return;
      }
      if(event.target.closest('[data-course-drag]'))return;
      const pick=event.target.closest('[data-course-select],[data-course-current],[data-course-stop],[data-course-photo-next],[data-course-address]');
      if(pick){event.preventDefault?.();const id=pick.dataset.courseSelect||pick.closest?.('[data-course-id]')?.dataset.courseId;if(id){selectedStops.has(id)?selectedStops.delete(id):selectedStops.add(id);renderInPlace();}return;}
    }
    const cover=event.target.closest('[data-course-photo-next]');if(cover){openStopContent(findPlace(cover.dataset.coursePhotoNext),cover);return;}
    const address=event.target.closest('[data-course-address]');if(address){event.preventDefault();openStopMap(findPlace(address.dataset.courseAddress));return;}
    const current=event.target.closest('[data-course-current]');if(current){selectCurrentStop(current.dataset.courseCurrent);return;}
    const rangeBtn=event.target.closest('[data-course-range]');
    if(rangeBtn&&rangeBtn.dataset){pickRange=rangeBtn.dataset.courseRange;openPicker();return;}
    if(event.target.closest('[data-course-save]')){
      if(!course.days.flat().some(stop=>findPlace(stop.id))){toast('저장할 장소를 한 곳 이상 추가해 주세요.');return;}
      course.title=course.title.trim()||'새 코스';
      const updated=clone(course),next=courses.some(value=>value.id===course.id)?courses.map(value=>value.id===course.id?updated:value):[updated,...courses];
      if(courseSaving)return;
      courseSaving=true;
      const saveButton=event.target.closest('[data-course-save]');saveButton.disabled=true;
      try{
        if(PM_ENV.requiresAuth)await window.PinmapAccountState.saveCourses(next);
        else localStorage.setItem(storageKey,JSON.stringify(next));
      }catch(error){const msg=PM_ENV.requiresAuth?(error.message||'코스를 저장하지 못했어요. 다시 시도해 주세요.'):'코스를 저장하지 못했어요. 저장 공간을 확인해 주세요.';if(window.pmNotice)window.pmNotice({title:'코스를 저장하지 못했어요.',desc:PM_ENV.requiresAuth?(error.message&&!/코스를 저장하지 못했어요/.test(error.message)?error.message:'잠시 뒤 다시 시도해 주세요.'):'브라우저 저장 공간을 확인한 뒤 다시 시도해 주세요.',okLabel:'다시 시도',onOk:()=>{const b=document.querySelector('[data-course-save]');if(b)b.click();}});else toast(msg);return;}
      finally{courseSaving=false;if(saveButton.isConnected)saveButton.disabled=false;}
      courses=next;draft=null;
      if(!PM_ENV.requiresAuth)try{localStorage.removeItem(draftKey)}catch{}
      go('courses');toast('코스를 저장했어요.');return;
    }
    if(event.target.closest('[data-course-drag]'))return;
    if(event.target.closest('[data-course-edit-title],.cx-title[readonly]')){
      const title=document.querySelector('[data-course-field="title"]');
      if(title){title.readOnly=false;title.focus();title.select()}
      return;
    }
    if(event.target.closest('[data-course-share]')){
      const text=shareText();
      if(navigator.share){try{await navigator.share({title:course.title,text});}catch(error){if(error.name!=='AbortError')shareFallback(text);}}
      else shareFallback(text);
      return;
    }
    const button=event.target.closest('[data-course-picker],[data-course-add]');
    if(!button){const card=!editing&&event.target.closest('[data-course-stop]');if(card)openStopContent(findPlace(card.dataset.courseStop),card);return;}
    if(button.hasAttribute('data-course-picker')){openPicker();return}
    if(button.dataset.courseAdd){const id=button.dataset.courseAdd;if(findPlace(id)&&!dayStops().some(stop=>stop.id===id)){dayStops().push({id,time:stopTime()});refresh();const sheet=document.querySelector('#sheet');if(sheet?.open&&sheet.classList.contains('course-picker-sheet')){openPicker();sheet.querySelector('[data-course-add]')?.focus();toast?.('코스에 추가했어요.');}}return}

  });
  document.addEventListener('input',event=>{if(page==='course'&&event.target.dataset.courseField==='title'){course.title=event.target.value;save()}});
  document.addEventListener('focusout',event=>{if(page==='course'&&event.target.dataset.courseField==='title'){event.target.readOnly=true;freshCourse=false;if(!course.title.trim()){course.title='새 코스';event.target.value=course.title;}save();}});
  document.addEventListener('change',event=>{if(page!=='course')return;if(event.target.dataset.courseField==='date'){if(!validDate(event.target.value)){event.target.value=course.date;toast('출발일을 선택해 주세요.');return;}course.date=event.target.value;refresh()}else if(event.target.dataset.courseTime){const stop=dayStops().find(item=>item.id===event.target.dataset.courseTime);if(stop){stop.time=event.target.value;save()}}});
})();
