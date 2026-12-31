function pinmapAccountGallery(value){
 return [...new Set((Array.isArray(value)?value:[]).slice(0,20).filter(image=>typeof image==='string'&&image.length<=125000&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image)))];
}
// The authenticated app uses the account API as its content source.
function pinmapAccountItem(record, id) {
  if (!record || typeof record !== 'object') throw Error('저장된 콘텐츠 형식이 올바르지 않습니다.');
  const text = (value, limit = 300) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
  const url = text(record.source_url, 2048);
  const capture = /^pinmap:\/\/capture\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(url);
  if (!capture && !/^https:\/\/(?:www\.)?instagram\.com\/(?:p|reel|tv)\/[A-Za-z0-9_-]+\/?(?:\?.*)?$/.test(url)) {
    throw Error('저장된 게시물 주소가 올바르지 않습니다.');
  }
  const places = Array.isArray(record.places) ? record.places.filter(x => x && typeof x === 'object') : [];
  const events = Array.isArray(record.events) ? record.events.filter(x => x && typeof x === 'object') : [];
  const located = value => Number.isFinite(value?.coordinates?.lat) && Number.isFinite(value?.coordinates?.lng)
    && Math.abs(value.coordinates.lat) <= 90 && Math.abs(value.coordinates.lng) <= 180;
  const mapLocations = (Array.isArray(record.map_locations) ? record.map_locations : [])
    .filter(located).map(x => ({...x, review_required:!!(x.review_required ?? x.needs_review)}));
  const extractionPlaces = places.map(place => {
    const hasCoordinates = located(place);
    const reason = hasCoordinates ? '' : ({
      not_found:'지도에서 같은 이름의 장소를 찾지 못했어요.',
      ambiguous:'동명이점이 있어 위치를 확정하지 못했어요.',
      lookup_failed:'지도 검색에 실패했어요.'
    }[place?.map_lookup?.status] || (place?.address ? '지도에 표시할 정확한 위치 정보가 없어요.' : '게시물에서 장소 주소를 찾지 못했어요.'));
    const image=text(place.image_data_url, 125000);
    return {name:text(place.name, 120) || '이름 확인 필요', address:text(place.address),
      hasCoordinates, reason, needsReview:!!place.needs_review,
      image_data_url:/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image)?image:''};
  });
  const kind = ['place','event','mixed','unknown'].includes(record.content_kind)
    ? record.content_kind : events.length && places.length ? 'mixed' : events.length ? 'event' : places.length ? 'place' : 'unknown';
  const hasEvents = events.length > 0 || kind === 'event' || kind === 'mixed';
  const classification = record.classification;
  const purchaseProducts=(Array.isArray(classification?.products)?classification.products:[]).slice(0,20).map(product=>({
    name:text(product?.name,80),price:text(product?.price,40),
    url:/^https?:\/\//i.test(text(product?.url,250))?text(product.url,250):''
  })).filter(product=>product.name||product.price);
  const categoryLabels = Object.fromEntries(PinmapCategories.all.flatMap(c=>[c.id,...c.aliases].map(id=>[id,c.label])));
  const keywords = classification?.source === 'gemini_keywords' && classification.status === 'classified' &&
    classification.category === 'keyword' && /^gemini-[A-Za-z0-9.-]+$/.test(classification.model || '')
    ? [...new Set((Array.isArray(classification.keywords)?classification.keywords:[])
      .filter(word=>typeof word==='string').map(word=>word.normalize('NFKC').trim().replace(/\s+/g,' '))
      .filter(word=>word.length>=2&&word.length<=24&&/^[\p{L}\p{N}_ ·-]+$/u.test(word)&&
        !['기타','일반','생활정보','콘텐츠','미분류','전체','전체저장'].includes(word.replace(/\s/g,''))))].slice(0,4) : [];
  const decisionModelValid = (classification?.source === 'gemini_decisions' && classification.model === 'gemini-decision-1')
    || (classification?.source === 'openai_decisions' && /^gpt-[A-Za-z0-9.-]{1,50}$/.test(classification.model || ''));
  const fixedClassified = decisionModelValid && classification.status === 'classified'
    && Number.isFinite(classification.confidence)
    && classification.confidence >= .8 && classification.confidence <= 1
    && Object.hasOwn(categoryLabels, classification.category);
  const classified = fixedClassified || keywords.length > 0;
  const aiCategory = fixedClassified ? classification.category : null;
  const type = hasEvents ? '전시/팝업' : fixedClassified ? PinmapCategories.presentation(aiCategory) : places.length ? '맛집/카페' : '기타';
  const first = mapLocations[0];
  const eventName = text(events[0]?.title, 120);
  const title = text(record.ai_title, 120) || eventName || text(places[0]?.name, 120) || (capture ? '저장한 캡처' : 'Instagram 게시물');
  const rawCover = text(record.cover_data_url, 700000);
  const cover = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(rawCover) ? rawCover : '';
  const photos = pinmapAccountGallery(record.gallery_images);
  const savedAt = typeof record.created_at === 'string' && Number.isFinite(Date.parse(record.created_at))
    ? record.created_at : null;
  const notes = [...(Array.isArray(record.extraction_notes) ? record.extraction_notes : []),
    ...(Array.isArray(record.media_warnings) ? record.media_warnings : [])]
    .map(x => typeof x === 'string' ? x : typeof x?.message === 'string' ? x.message : '')
    .filter(x => x.trim()).map(x => x.trim().slice(0, 300));
  return {id, backendId:record.id, title, type,
    category:fixedClassified ? categoryLabels[aiCategory] : (PinmapCategories.get(keywords[0]) || PinmapCategories.get(hasEvents?'exhibition':'other')).label,
    keywords,
    contentKind:kind, status:text(record.status, 80),
    accessStatus:text(record.access_status || (['age_restricted','age_restriction'].includes(record.status)?record.status:''),80),
    analysisFailureCode:text(record.failure_code || record.error_code,80),
    source:capture ? '캡처' : 'Instagram', savedAt, desc:text(record.ai_summary, 500), summaryTitle:text(record.ai_summary_title, 80),
    searchSummary:text(record.ai_summary, 800), aiSummary:!!text(record.ai_summary),
    art:hasEvents ? 'exhibit' : places.length ? 'cafe' : ({travel:'sea',shopping:'bag',recipe:'food'}[aiCategory] || 'missing'), photo:cover || photos[0] || '', photos,
    url, memo:'', collection:'', aiClassified:classified,
    purchaseProducts,
    authorUsername:text(record.author_username, 80), authorProfilePhoto:text(record.author_profile_data_url, 700000),
    extractionPlaces, extractedPlaceCount:extractionPlaces.length, events, extractionNotes:notes,
    mapLocations, address:text(first?.address), lat:first?.coordinates.lat, lng:first?.coordinates.lng,
    mapKind:hasEvents ? 'event' : 'eat', pending:places.length > 0 && !first};
}

async function pinmapReadAccountPages(requestPage, onItem = () => {}) {
  const records = [];
  // The first response contains one post so it can appear before the rest.
  let offset = 0, width = 1, pageCount = 0, limit = 1;
  while (pageCount < 100) {
    const offsets = Array.from({length:Math.min(width, 100 - pageCount)}, (_, index) => offset + index * limit);
    const pages = await Promise.all(offsets.map(pageOffset => requestPage(pageOffset, limit)));
    for (let index = 0; index < pages.length; index++) {
      const result = pages[index];
      const pageOffset = offsets[index];
      if (!Array.isArray(result.items) || result.items.length > limit)
        throw Error('저장 목록 응답 형식이 올바르지 않습니다.');
      if (result.next_offset != null &&
          (result.items.length !== limit || result.next_offset !== pageOffset + limit))
        throw Error('저장 목록 페이지를 이어 읽지 못했어요.');
      for (const item of result.items) {
        records.push(item);
        await onItem(item, records.length - 1);
      }
      pageCount++;
      if (result.next_offset == null) return records;
    }
    offset = offsets[offsets.length - 1] + limit;
    width = Math.min(width * 2, 4);
    limit = 2;
  }
  throw Error('저장 목록이 너무 많아 모두 불러오지 못했어요.');
}

async function pinmapAccountFetch(url, options, isCurrent, fetcher=fetch){
  const attempts=options.method==='GET'?2:1;
  for(let attempt=0;attempt<attempts;attempt++){
    options.signal?.throwIfAborted();
    if(!isCurrent())throw Error('계정이 변경됐어요. 다시 로그인한 뒤 시도해 주세요.');
    let response;
    try{response=await fetcher(url,options);}
    catch(error){if(attempt+1===attempts||options.signal?.aborted)throw error;continue;}
    if(attempt+1<attempts&&[502,503,504].includes(response.status)){
      await response.body?.cancel?.();continue;
    }
    return response;
  }
}

function pinmapExpandAccountMedia(payload) {
  if (!Array.isArray(payload?.media)) return payload; // Compatible with the old API.
  const media = payload.media;
  if (media.length > 256 || media.some(image => typeof image !== 'string' || image.length > 700000 ||
      !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image)))
    throw Error('저장된 사진 응답 형식이 올바르지 않습니다.');
  function visit(value) {
    if (value && typeof value === 'object' && !Array.isArray(value) &&
        Object.keys(value).length === 1 && Object.hasOwn(value, '$pinmapMedia')) {
      const index = value.$pinmapMedia;
      if (!Number.isSafeInteger(index) || index < 0 || index >= media.length)
        throw Error('저장된 사진을 이어 읽지 못했어요.');
      return media[index];
    }
    if (Array.isArray(value)) return value.map(visit);
    if (value && typeof value === 'object')
      return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, visit(entry)]));
    return value;
  }
  const {media:ignored, ...body} = payload;
  return visit(body);
}

async function pinmapRecordVersion(owner, record) {
  const bytes = new TextEncoder().encode(owner+'\0'+JSON.stringify(record));
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)).slice(0,16);
  return btoa(String.fromCharCode(...hash)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}

async function pinmapAccountRecordReuse(owner, saved = []) {
  const records = new Map(), pending = new Map();
  for (const entry of saved.slice(0,256)) {
    if (entry?.owner !== owner || entry.record?.user_id !== owner ||
        entry.record?.id !== entry.id || !/^[A-Za-z0-9_-]{22}$/.test(entry.version || '')) continue;
    try {
      if (await pinmapRecordVersion(owner, entry.record) === entry.version)
        records.set(entry.version, entry.record);
    } catch { /* Unsupported browser crypto simply disables reuse. */ }
  }
  // A stable snapshot gives HTTP caches the same URL on unchanged visits.
  const known = [...records.keys()].sort().join(',');
  return {known, pending,
    async expand(payload) {
      if (!Array.isArray(payload?.versions)) return payload; // Old server compatibility.
      if (!Array.isArray(payload.items) || payload.versions.length !== payload.items.length ||
          payload.versions.some(version => !/^[A-Za-z0-9_-]{22}$/.test(version)))
        throw Error('저장 목록 재사용 응답 형식이 올바르지 않습니다.');
      const expanded = [];
      for (let index=0; index<payload.items.length; index++) {
        let record=payload.items[index];
        const version=payload.versions[index];
        if (record && Object.hasOwn(record,'$pinmapRecord')) {
          if (Object.keys(record).length !== 1 || record.$pinmapRecord !== version || !records.has(version))
            throw Error('저장 목록의 재사용 사진을 찾지 못했어요. 다시 시도해 주세요.');
          record=records.get(version);
        } else {
          if (!record || record.user_id !== owner || typeof record.id !== 'string')
            throw Error('저장 목록의 계정을 확인하지 못했어요.');
          try {
            if (await pinmapRecordVersion(owner,record) === version) {
              records.set(version,record);
              pending.set(record.id,{key:owner+':'+record.id,owner,id:record.id,version,record,
                savedAt:Date.now(),bytes:JSON.stringify(record).length*2});
            }
          } catch { /* Show the authenticated response even when caching is unavailable. */ }
        }
        expanded.push(record);
      }
      return {...payload,items:expanded};
    }
  };
}

const pinmapDeletedRecordOwners = new Set();
async function pinmapPurgeAccountRecordCache(owner, storage=globalThis.indexedDB) {
  if (typeof owner !== 'string' || !owner || owner.length > 100) return false;
  // Stop an already-open list loader from writing this account's photos back.
  pinmapDeletedRecordOwners.add(owner);
  if (!storage) return true;
  let db;
  try {
    db = await new Promise((resolve,reject) => {
      const opening=storage.open('pinmap-private-records-v1',1);
      opening.onupgradeneeded=()=>opening.result.createObjectStore('records',{keyPath:'key'});
      opening.onsuccess=()=>resolve(opening.result);
      opening.onerror=()=>reject(opening.error);opening.onblocked=()=>reject(Error('cache_blocked'));
    });
    await new Promise((resolve,reject) => {
      const transaction=db.transaction('records','readwrite'),store=transaction.objectStore('records');
      const request=store.getAll();
      request.onsuccess=()=>{for(const entry of request.result)if(entry?.owner===owner&&typeof entry.key==='string')store.delete(entry.key);};
      request.onerror=()=>reject(request.error);
      transaction.oncomplete=resolve;transaction.onerror=()=>reject(transaction.error);transaction.onabort=()=>reject(transaction.error);
    });
    return true;
  } catch { return false; }
  finally { db?.close(); }
}

async function pinmapOpenRecordCache(owner, storage=globalThis.indexedDB) {
  let db;
  const read = request => new Promise((resolve,reject) => {
    request.onsuccess=()=>resolve(request.result); request.onerror=()=>reject(request.error);
  });
  let saved=[];
  try {
    if (storage) {
      const opening=storage.open('pinmap-private-records-v1',1);
      opening.onupgradeneeded=()=>opening.result.createObjectStore('records',{keyPath:'key'});
      db=await read(opening);
      saved=await read(db.transaction('records').objectStore('records').getAll());
    }
  } catch { db?.close(); db=null; }
  const now=Date.now(), retained=saved.filter(entry=>entry && typeof entry==='object' &&
    typeof entry.key==='string' && entry.savedAt>now-7*86400000);
  const reuse=await pinmapAccountRecordReuse(owner,retained.filter(entry=>entry.owner===owner));
  return {...reuse, async save() {
    if (!db) return;
    if (pinmapDeletedRecordOwners.has(owner)) {db.close();db=null;return;}
    try {
      // Bound persistent storage across all accounts to 256 rows / 100 MiB.
      const next=new Map(retained.map(entry=>[entry.key,entry]));
      for (const entry of reuse.pending.values()) next.set(entry.key,entry);
      const keep=new Map();let bytes=0;
      for(const entry of [...next.values()].sort((a,b)=>b.savedAt-a.savedAt)) {
        if(keep.size>=256 || !Number.isFinite(entry.bytes) || bytes+entry.bytes>100*1024*1024)continue;
        bytes+=entry.bytes;keep.set(entry.key,entry);
      }
      await new Promise((resolve,reject)=>{
        const transaction=db.transaction('records','readwrite'),store=transaction.objectStore('records');
        for(const entry of saved)if(entry?.key && !keep.has(entry.key))store.delete(entry.key);
        for(const entry of reuse.pending.values())if(keep.has(entry.key))store.put(entry);
        transaction.oncomplete=resolve;transaction.onerror=()=>reject(transaction.error);
        transaction.onabort=()=>reject(transaction.error);
      });
    } catch { /* Quota/private browsing failures never block saved content. */ }
    finally { db.close(); db=null; }
  }, close(){db?.close();db=null;} };
}

if (PM_ENV.requiresAuth) (() => {
  let client, currentUserId = null, loadVersion = 0, nextLocalId = 9000000000000;
  window.PinmapAccountLoaded = false;
  window.PinmapAccountLoadError = false;
  const localIds = new Map();
  let folderState=PinmapFolders.normalize(null),folderSaving=false;
  let favoriteState=PinmapFavorites.normalize(null),favoriteWrite=Promise.resolve();
  let manualPins=[],editState=PinmapAccountMapData.normalizeEdits(null),contentSaving=false;
  let memoState=Object.create(null),memoSaving=false;
  function normalizeMemos(value){
    const result=Object.create(null);
    if(value && typeof value==='object' && !Array.isArray(value)){
      for(const [id,memo] of Object.entries(value).slice(0,100))
        if(id.length<=200 && typeof memo==='string')result[id]=memo.slice(0,300);
    }
    return result;
  }
  function applyMemos(value){
    memoState=normalizeMemos(value);
    for(const item of items)item.memo=memoState[String(item.backendId)]??item.manualMemo??'';
  }
  function applyMapData(metadata){
    manualPins=PinmapAccountMapData.normalizePins(metadata?.pinmap_manual_pins);
    editState=PinmapAccountMapData.normalizeEdits(metadata?.pinmap_content_edits);
  }
  const accountItem = record => {
    const item=pinmapAccountItem(record,localId(record));
    PinmapAccountMapData.applyEdit(item,editState[String(item.backendId)]);
    item.collection=folderState.assignments[String(item.backendId)]||'';
    item.favorite=favoriteState.includes(String(item.backendId));
    item.placeFavorites=favoriteState.filter(id=>id.startsWith(`place:${item.backendId}:`));
    item.memo=memoState[String(item.backendId)]||'';
    return item;
  };
  const manualItems = () => manualPins.map(pin => {
    const item=PinmapAccountMapData.manualItem(pin,localId({id:'manual:'+pin.id}));
    item.collection=folderState.assignments[String(item.backendId)]||'';
    item.favorite=favoriteState.includes(String(item.backendId));
    item.placeFavorites=favoriteState.filter(id=>id.startsWith(`place:${item.backendId}:`));
    item.memo=memoState[String(item.backendId)]??item.manualMemo;
    return item;
  });
  let profileSaving=false;
  function applyProfile(value){
    const profile=value && typeof value==='object' ? value : {};
    settings.nickname=typeof profile.nickname==='string' ? profile.nickname.slice(0,12) : '';
    settings.avatar=typeof profile.avatar==='string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]{1,60000}$/.test(profile.avatar) ? profile.avatar : '';
  }
  window.PinmapAccountProfile={save:async change=>{
    if(profileSaving)throw Error('프로필을 저장 중이에요. 잠시 기다려 주세요.');
    profileSaving=true;
    const expected=currentUserId;
    try{
      const {data,error}=await client.auth.getUser();
      if(error||!expected||data?.user?.id!==expected||currentUserId!==expected)throw Error('로그인 계정을 다시 확인해 주세요.');
      const current=data.user.user_metadata?.pinmap_profile||{};
      const profile={nickname:'',avatar:'',...current,...change};
      if(typeof profile.nickname!=='string'||profile.nickname.trim().length>12)throw Error('닉네임은 12자 이내로 입력해 주세요.');
      if(profile.avatar && !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]{1,60000}$/.test(profile.avatar))throw Error('사진이 너무 커요. 다른 사진을 선택해 주세요.');
      const result=await client.auth.updateUser({data:{pinmap_profile:profile}});
      if(result.error)throw result.error;
      if(currentUserId!==expected)throw Error('계정이 변경됐어요.');
      applyProfile(profile);
      render();
    }finally{profileSaving=false;}
  }};
  function applyFavorites(value){
    favoriteState=PinmapFavorites.normalize(value);
    const selected=new Set(favoriteState);
    for(const [id,favorite] of PinmapFavorites.pendingChanges()){
      if(favorite)selected.add(id);else selected.delete(id);
    }
    for(const item of items){item.favorite=selected.has(String(item.backendId));item.placeFavorites=[...selected].filter(id=>id.startsWith(`place:${item.backendId}:`));}
  }
  const queueFavorite=operation=>{
    const next=favoriteWrite.catch(()=>{}).then(operation);
    favoriteWrite=next;
    return next;
  };
  PinmapFavorites.connect((item,favorite)=>{
    const expected=currentUserId;
    return queueFavorite(async()=>{
      if(!window.PinmapAccountLoaded||window.PinmapAccountLoadError)throw Error('저장 목록을 불러온 뒤 즐겨찾기해 주세요.');
      const {data,error}=await client.auth.getUser();
      if(error||!expected||data?.user?.id!==expected||currentUserId!==expected)throw Error('로그인 계정을 다시 확인해 주세요.');
      const current=PinmapFavorites.normalize(data.user.user_metadata?.pinmap_favorites);
      const value=PinmapFavorites.change(current,item.placeId||item.backendId,favorite);
      const result=await client.auth.updateUser({data:{pinmap_favorites:value}});
      if(result.error)throw result.error;
      if(currentUserId!==expected)throw Error('계정이 변경됐어요.');
      loadVersion++;
      applyFavorites(value);
    });
  });
  PinmapFavorites.connectMany(chosen=>{
    const expected=currentUserId;
    return queueFavorite(async()=>{
      if(!window.PinmapAccountLoaded||window.PinmapAccountLoadError)throw Error('저장 목록을 불러온 뒤 즐겨찾기를 변경해 주세요.');
      const {data,error}=await client.auth.getUser();
      if(error||!expected||data?.user?.id!==expected||currentUserId!==expected)throw Error('로그인 계정을 다시 확인해 주세요.');
      const removed=new Set(chosen.map(item=>String(item.placeId||item.backendId)));
      const value=PinmapFavorites.normalize(data.user.user_metadata?.pinmap_favorites).filter(id=>!removed.has(id));
      const result=await client.auth.updateUser({data:{pinmap_favorites:value}});
      if(result.error)throw result.error;
      if(currentUserId!==expected)throw Error('계정이 변경됐어요.');
      loadVersion++;
      applyFavorites(value);
    });
  });
  function applyFolders(value){
    for(const name of cfCustom()){
      const index=COLLECTIONS.findIndex(entry=>entry[0]===name);
      if(index>=0)COLLECTIONS.splice(index,1);
    }
    folderState=PinmapFolders.normalize(value);
    settings.customFolders=[...folderState.names];cfSyncCollections();
    for(const item of items)item.collection=folderState.assignments[String(item.backendId)]||'';
  }
  // Only non-sensitive folder preferences use user metadata. Never use this
  // client-editable field for authorization or copy other users' organization.
  async function saveFolder(operation){
    if(!window.PinmapAccountLoaded||window.PinmapAccountLoadError)throw Error('저장 목록을 불러온 뒤 폴더를 정리해 주세요.');
    if(folderSaving)throw Error('폴더를 저장 중이에요. 잠시 기다려 주세요.');
    folderSaving=true;
    const expected=currentUserId;
    try{
      const {data,error}=await client.auth.getUser();
      if(error||!expected||data?.user?.id!==expected||currentUserId!==expected)throw Error('로그인 계정을 다시 확인해 주세요.');
      const value=PinmapFolders.change(data.user.user_metadata?.pinmap_collections,operation,items);
      const result=await client.auth.updateUser({data:{pinmap_collections:value}});
      if(result.error)throw result.error;
      if(currentUserId!==expected)throw Error('계정이 변경됐어요.');
      loadVersion++; // Do not let an older list response undo new folder metadata.
      applyFolders(value);
    }finally{folderSaving=false;}
  }
  const localId = record => {
    const key = String(record.id || record.source_url || '');
    if (!localIds.has(key)) localIds.set(key, nextLocalId++);
    return localIds.get(key);
  };
  let pendingView = false;
  function refreshVisibleContent() {
    if (typeof page === 'undefined') { render(); return; }
    if(page==='map'&&!detailId){
      if(!window.PinmapAccountLoaded&&typeof window.dispatchEvent==='function'&&typeof Event==='function')
        window.dispatchEvent(new Event('pinmap:account-content-partial'));
      return;
    }
    if (detailId || !['home','library','favorites'].includes(page) || document.querySelector?.('dialog[open]')) {
      pendingView = true; return;
    }
    if (document.activeElement?.matches?.('input,textarea,select,[contenteditable]')) {
      pendingView = true; return;
    }
    pendingView = false;
    render();
  }
  document.addEventListener('focusout', () => {
    if (pendingView) setTimeout(refreshVisibleContent, 0);
  });
  document.addEventListener('close', () => {
    if (pendingView) setTimeout(refreshVisibleContent, 0);
  }, true);
  const message = (status, response) => {
    if (response?.error === 'capture_analysis_failed') return '캡처 분석을 완료하지 못했어요. 잠시 후 다시 시도해 주세요.';
    if (status === 413) return '이미지가 너무 커요. 더 작은 캡처를 선택해 주세요.';
    if (status === 402 && response?.error === 'monthly_analysis_limit') return '이번 결제 주기의 분석 300개를 모두 사용했어요. 다음 갱신일에 다시 이용할 수 있어요.';
    if (status === 402 && response?.error === 'free_monthly_analysis_limit') return '이번 달 무료 분석 50회를 모두 사용했어요. 다음 달에 다시 이용할 수 있어요.';
    if (status === 402) return window.PinmapNative?.platform === 'ios' ? '이용권이 활성 상태가 아니에요. 마이의 이용권 정보에서 확인해 주세요.' : '이용권이 활성 상태가 아니에요. 마이의 요금제 및 결제에서 확인해 주세요.';
    if (status === 401) return '로그인 상태가 만료됐어요. 다시 로그인해 주세요.';
    if (response?.error === 'ai_consent_required') return 'AI 분석 동의가 필요해요. 다시 시도하면 동의 화면을 보여드려요.';
    if (status === 403) return '이 계정의 저장 목록에 접근할 수 없어요.';
    if (status === 409 && response?.error === 'saved_content_limit') return '저장할 수 있는 콘텐츠 100개에 도달했어요. 기존 콘텐츠를 정리한 뒤 다시 시도해 주세요.';
    if (status === 429 && response?.error === 'daily_extraction_limit') return '오늘의 게시물 분석 횟수를 모두 사용했어요. 내일 다시 시도해 주세요.';
    if (status === 429) return '요청이 많아요. 잠시 후 다시 시도해 주세요.';
    if (status === 503) return '저장 서버가 아직 준비되지 않았어요. 잠시 후 다시 시도해 주세요.';
    if (status === 400) return 'Instagram 게시물 또는 릴스 링크를 확인해 주세요.';
    return typeof response?.error === 'string' && response.error.length < 150
      ? response.error : '저장 서버에 연결하지 못했어요. 다시 시도해 주세요.';
  };
  async function accountRequest(method, body, query = '', expectedUserId = currentUserId,
    accessToken = null, signal = null, onProgress = null, endpoint = '/api/content-save', reuse = null) {
    if (!client) throw Error('로그인 연결을 확인하고 있어요.');
    signal?.throwIfAborted();
    if (!accessToken) {
      const {data, error} = await client.auth.getSession();
      if (error || !data?.session?.access_token) throw Error('로그인 상태가 만료됐어요. 다시 로그인해 주세요.');
      accessToken = data.session.access_token;
    }
    signal?.throwIfAborted();
    if (!expectedUserId || currentUserId !== expectedUserId)
      throw Error('계정이 변경됐어요. 다시 로그인한 뒤 시도해 주세요.');
    const response = await pinmapAccountFetch(endpoint + query, {
      method, headers:{'Authorization':'Bearer ' + accessToken,
        ...(body ? {'Content-Type':'application/json'} : {}),
        ...(onProgress ? {'Accept':'application/x-ndjson'} : {})},
      ...(body ? {body:JSON.stringify(body)} : {}), cache:method==='GET'?'no-cache':'no-store', ...(signal ? {signal} : {})
    },()=>currentUserId===expectedUserId);
    let result;
    if (response.ok && onProgress && response.headers?.get?.('Content-Type')?.includes('application/x-ndjson')) {
      try { result = await window.PinmapContentProgress.read(response,onProgress,signal); }
      catch (error) {
        if (error.status) throw Error(message(error.status,{error:error.code}));
        throw error;
      }
    } else result = await response.json().catch(() => ({}));
    signal?.throwIfAborted();
    if (!response.ok) {
      if (result?.error === 'ai_consent_required') window.PinmapAiConsent?.reset();
      throw Error(message(response.status, result));
    }
    if(method === 'GET' && endpoint === '/api/content-save') {
      const expanded=pinmapExpandAccountMedia(result);
      return reuse ? reuse.expand(expanded) : expanded;
    }
    return result;
  }
  const galleryAttempts = new Map();
  window.PinmapEnsurePostGallery = async item => {
    if(!currentUserId||!item?.backendId||item.photos?.length||!/^https:\/\/(?:www\.)?instagram\.com\/p\//.test(item.url||''))return;
    const owner=currentUserId,key=owner+':'+item.backendId;
    if(galleryAttempts.has(key))return;
    galleryAttempts.set(key,true);item.galleryLoading=true;
    if(detailId===item.id)render();
    try{
      const result=await accountRequest('POST',{content_id:item.backendId},'',owner,null,AbortSignal.timeout(200000),null,'/api/content-gallery');
      if(currentUserId!==owner)return;
      const target=items.find(x=>x.backendId===item.backendId);
      if(!target)return;
      const photos=pinmapAccountGallery(result.gallery_images);
      if(photos.length)target.photos=photos;
    }catch{/* Retain the existing cover and retry on the next app session. */}
    finally{
      item.galleryLoading=false;
      if(currentUserId===owner){
        const target=items.find(x=>x.backendId===item.backendId);if(target)target.galleryLoading=false;
        if(target&&detailId===target.id)render();
      }
    }
  };
  function clearAccount() {
    loadVersion++;
    currentUserId = null;
    window.dispatchEvent(new Event('pinmap:account-cleared'));
    window.PinmapSaveProgress?.clear();
    window.PinmapAccountLoaded = false;
    window.PinmapAccountLoadError = false;
    items = [];
    applyFolders(null);
    applyFavorites(null);
    applyMemos(null);
    applyMapData(null);
    applyProfile(null);
    detailId = null;
    render();
  }
  async function loadAccount() {
    if (!client) return;
    const version = ++loadVersion;
    const stateRevision=window.PinmapAccountState?.revision;
    window.PinmapAccountLoadError = false;
    let userId=currentUserId, reuse;
    try {
      const {data, error} = await PinmapAuth.verifiedUser(client);
      if(version!==loadVersion)return;
      if(error)throw error;
      if(!data?.user?.id){clearAccount();return;}
      userId=data.user.id;
      const sameAccount = currentUserId === userId;
      if(currentUserId&&currentUserId!==userId){window.dispatchEvent(new Event('pinmap:account-cleared'));items=[];applyFolders(null);applyFavorites(null);applyMemos(null);applyMapData(null);applyProfile(null);detailId=null;}
      currentUserId=userId;
      window.PinmapAccountState?.hydrate(data.user,client,stateRevision);
      window.PinmapAiConsent?.hydrate(data.user);
      applyFolders(data.user.user_metadata?.pinmap_collections);
      applyFavorites(data.user.user_metadata?.pinmap_favorites);
      applyMemos(data.user.user_metadata?.pinmap_memos);
      applyMapData(data.user.user_metadata);
      applyProfile(data.user.user_metadata?.pinmap_profile);
      const showCachedItems = sameAccount && window.PinmapAccountLoaded && !window.PinmapAccountLoadError;
      if (!showCachedItems) {
        items=manualItems();
        refreshVisibleContent();
      }
      const {data:sessionData, error:sessionError} = await client.auth.getSession();
      if (sessionError || !sessionData?.session?.access_token)
        throw Error('로그인 상태가 만료됐어요. 다시 로그인해 주세요.');
      const accessToken = sessionData.session.access_token;
      reuse=await pinmapOpenRecordCache(userId);
      const staged = [];
      await pinmapReadAccountPages((offset, limit) =>
        accountRequest('GET', null, `?limit=${limit}&offset=${offset}&media=dedupe&sync=1${reuse.known?'&known='+encodeURIComponent(reuse.known):''}`,
          userId, accessToken, null, null, '/api/content-save', reuse), async record => {
        if (version !== loadVersion || currentUserId !== userId) throw Error('stale_load');
        const item = accountItem(record);
        staged.push(item);
        if (!showCachedItems) {
          items = [...staged, ...manualItems()];
          refreshVisibleContent();
        }
        // Give the browser a paint opportunity before adding the next post.
        if (typeof requestAnimationFrame === 'function') await new Promise(requestAnimationFrame);
      });
      if (version !== loadVersion || currentUserId !== userId) return;
      await reuse.save();
      if (version !== loadVersion || currentUserId !== userId) return;
      items = [...staged, ...manualItems()];
      window.PinmapAccountLoaded = true;
      window.PinmapAccountLoadError = false;
      window.PinmapAccountState?.resolveCourses();
      refreshVisibleContent();
      if (typeof CustomEvent === 'function' && typeof window.dispatchEvent === 'function')
        window.dispatchEvent(new CustomEvent('pinmap:account-loaded', {detail:{userId}}));
    } catch (error) {
      if (version === loadVersion && currentUserId === userId) {
        window.PinmapAccountLoaded = true;
        window.PinmapAccountLoadError = true;
        refreshVisibleContent();
        toast(error.message || '저장 목록을 불러오지 못했어요.');
      }
    } finally { reuse?.close(); }
  }
  window.PinmapCaptureSave = async (image, id) => {
    if (PinmapSaveProgress.isActive() || contentSaving || window.PinmapZipImport?.isRunning())
      throw Error('다른 저장 작업이 진행 중이에요.');
    await window.PinmapAiConsent.requireForSave();
    document.getElementById('sheet')?.close();
    const userId = currentUserId;
    let controller = new AbortController(), attempt, resumeVersion = 0;
    const run = async () => {
      contentSaving = true;
      try {
        let result;
        try { result = await accountRequest('POST', {capture_image:image,capture_id:id}, '', userId, null, controller.signal); }
        catch (error) {
          if (error.message === 'Instagram 게시물 또는 릴스 링크를 확인해 주세요.')
            throw Error('캡처 이미지 형식을 확인해 주세요.');
          throw error;
        }
        if (!result.item || typeof result.item !== 'object') throw Error('캡처 분석 결과를 확인하지 못했어요.');
        if (currentUserId !== userId) throw Error('계정이 변경됐어요. 다시 로그인해 주세요.');
        const wasLoading = !window.PinmapAccountLoaded;
        loadVersion++;
        const item = accountItem(result.item);
        items = [item, ...items.filter(x => x.url !== item.url)];
        PinmapSaveProgress.finish('', {category:item.category});
        document.getElementById('sheet')?.close();
        closeOnboarding();
        if (item.mapLocations.length && !item.events.length) { window.pmMapFocus = item.id; go('map'); }
        else { go('library'); openDetail(item.id); }
        toast(item.status === 'extracted' || item.status === 'needs_review'
          ? `캡처를 저장했어요. 장소 ${item.extractedPlaceCount}곳, 일정 ${item.events.length}건`
          : '캡처를 저장했지만 분석을 마치지 못했어요. 상세에서 확인해 주세요.');
        if (wasLoading) void loadAccount();
        return item;
      } catch (error) {
        if (controller.signal.aborted) return;
        PinmapSaveProgress.finish(error.message || '캡처를 저장하지 못했어요.');
        throw error;
      } finally { contentSaving = false; }
    };
    if (!PinmapSaveProgress.start('capture', {pause:() => { resumeVersion++; controller.abort(); }, resume:async () => {
      const version = resumeVersion;
      await attempt?.catch(() => {});
      if (version !== resumeVersion || !PinmapSaveProgress.isRunning()) return;
      controller = new AbortController();
      attempt = run();
      return attempt;
    }})) throw Error('다른 저장 작업이 진행 중이에요.');
    attempt = run();
    return attempt;
  };
  async function importZipLink(url, expectedUserId, signal = null, onProgress = null) {
    if (!expectedUserId || expectedUserId !== currentUserId) throw Error('로그인 계정이 변경됐어요.');
    if (PinmapSaveProgress.isActive() || contentSaving) throw Error('다른 저장 작업이 진행 중이에요.');
    // Also covers an import that resumes by itself after a reload.
    await window.PinmapAiConsent.requireForSave();
    signal?.throwIfAborted();
    if (expectedUserId !== currentUserId) throw Error('로그인 계정이 변경됐어요.');
    if (PinmapSaveProgress.isActive() || contentSaving) throw Error('다른 저장 작업이 진행 중이에요.');
    contentSaving = true;
    try {
      const result = await accountRequest('POST', {url,content_types:['place','event']}, '', expectedUserId, null, signal, onProgress);
      signal?.throwIfAborted();
      if (!result.item || typeof result.item !== 'object') throw Error('게시물 저장 결과를 확인하지 못했어요.');
      if (currentUserId !== expectedUserId) throw Error('로그인 계정이 변경됐어요.');
      loadVersion++;
      const item = accountItem(result.item);
      items = [item, ...items.filter(entry => entry.url !== item.url)];
      refreshVisibleContent();
      return item;
    } finally { contentSaving = false; }
  }
  actions.accountretry = () => loadAccount();
  actions.save = () => window.PinmapLinkProgress?.open('links');
  async function submitLinks(text) {
    if (PinmapSaveProgress.isActive() || contentSaving || window.PinmapZipImport?.isRunning())
      throw Error('다른 저장 작업이 진행 중이에요. 완료될 때까지 기다려 주세요.');
    const entered = String(text || '').trim().split(/\s+/).filter(Boolean);
    const urls = entered.map(value => window.PinmapZipParser?.canonical(value));
    if (!urls.length || urls.some(value => !value))
      throw Error('Instagram 게시물 또는 릴스 링크를 입력해 주세요.');
    await window.PinmapAiConsent.requireForSave();
    if (urls.length > 1) {
      if (!window.PinmapZipImport) throw Error('여러 링크 저장 기능을 불러오지 못했어요. 새로고침 후 다시 시도해 주세요.');
      await window.PinmapZipImport.start(urls, `링크 ${new Set(urls).size}개`);
      return;
    }
    document.getElementById('sheet')?.close();
    const userId = currentUserId;
    let controller = new AbortController(), attempt, resumeVersion = 0;
    const run = async () => {
      contentSaving = true;
      try {
        const activeController = controller;
        const result = await accountRequest('POST', {url:entered[0],content_types:['place','event']}, '',
          userId, null, activeController.signal, event => {
            if (controller === activeController && !activeController.signal.aborted)
              PinmapSaveProgress.progress(event);
          });
        if (!result.item || typeof result.item !== 'object') throw Error('저장 결과를 확인하지 못했어요.');
        if (currentUserId !== userId) { PinmapSaveProgress.clear(); return; }
        const wasLoading = !window.PinmapAccountLoaded;
        loadVersion++;
        const item = accountItem(result.item);
        items = [item, ...items.filter(x => x.url !== item.url)];
        void window.PinmapBilling?.refresh();
        PinmapSaveProgress.finish('', {category:item.contentKind === 'unknown' && item.status !== 'extracted' ? '' : item.category});
        closeOnboarding();
        if (item.mapLocations.length && !item.events.length) {window.pmMapFocus = item.id; go('map');}
        else {go('library'); openDetail(item.id);}
        toast(item.contentKind === 'unknown' && item.status !== 'extracted'
          ? '링크를 저장했어요. 분석은 완료하지 못했어요.'
          : item.contentKind === 'unknown'
          ? '저장했어요. AI 컨텐츠 요약: ' + item.category
          : `저장했어요. 장소 ${item.extractedPlaceCount}곳, 행사 ${item.events.length}건`);
        if (wasLoading) void loadAccount();
      } catch (error) {
        if (controller.signal.aborted) return;
        PinmapSaveProgress.finish(error.message || '저장하지 못했어요. 다시 시도해 주세요.');
        throw error;
      } finally { contentSaving = false; }
    };
    if (!PinmapSaveProgress.start('link', {pause:() => { resumeVersion++; controller.abort(); }, resume:async () => {
      const version = resumeVersion;
      await attempt?.catch(() => {});
      if (version !== resumeVersion || !PinmapSaveProgress.isRunning()) return;
      controller = new AbortController();
      attempt = run();
      return attempt;
    }})) throw Error('다른 저장 작업이 진행 중이에요.');
    attempt = run();
    return attempt;
  }
  window.PinmapSubmitLinks = submitLinks;
  document.addEventListener('submit', event => {
    if (event.target.id !== 'saveform') return;
    event.preventDefault(); event.stopImmediatePropagation();
    const form = event.target;
    void submitLinks(form.elements.namedItem('url').value).catch(error => {
      const node = form.querySelector('#saveerror');
      if (node) node.textContent = error.message;
      else toast(error.message);
    });
  }, true);
  async function verifiedMetadata(expected){
    const {data,error}=await client.auth.getUser();
    if(error||!expected||data?.user?.id!==expected||currentUserId!==expected)
      throw Error('로그인 계정을 다시 확인해 주세요.');
    return data.user.user_metadata||{};
  }
  async function removeManual(item,expected){
    const metadata=await verifiedMetadata(expected);
    const pins=PinmapAccountMapData.normalizePins(metadata.pinmap_manual_pins);
    if(!pins.some(pin=>pin.id===item.manualId))throw Error('저장된 핀을 찾지 못했어요.');
    const next=pins.filter(pin=>pin.id!==item.manualId);
    const key='manual:'+item.manualId;
    const folders=PinmapFolders.normalize(metadata.pinmap_collections);
    delete folders.assignments[key];
    const memos=normalizeMemos(metadata.pinmap_memos);
    delete memos[key];
    const favorites=PinmapFavorites.normalize(metadata.pinmap_favorites).filter(id=>id!==key&&!id.startsWith(`place:${key}:`));
    const result=await client.auth.updateUser({data:{pinmap_manual_pins:next,
      pinmap_collections:folders,pinmap_memos:memos,pinmap_favorites:favorites}});
    if(result.error)throw result.error;
    if(currentUserId!==expected)throw Error('계정이 변경됐어요.');
    manualPins=next;loadVersion++;applyFolders(folders);applyMemos(memos);applyFavorites(favorites);
  }
  window.PinmapContentPersistence={
    async savePin(item){
      if(!window.PinmapAccountLoaded||window.PinmapAccountLoadError)throw Error('저장 목록을 불러온 뒤 핀을 추가해 주세요.');
      if(contentSaving)throw Error('다른 저장 작업이 진행 중이에요. 잠시 기다려 주세요.');
      contentSaving=true;
      const expected=currentUserId;
      try{
        const metadata=await verifiedMetadata(expected);
        const pins=PinmapAccountMapData.normalizePins(metadata.pinmap_manual_pins);
        if(pins.length>=50)throw Error('직접 찍은 핀은 50개까지 저장할 수 있어요.');
        const id=crypto.randomUUID();
        const record={id,title:item.title,address:item.address,type:item.type,memo:item.memo,
          lat:item.lat,lng:item.lng,savedAt:item.savedAt};
        const next=PinmapAccountMapData.normalizePins([record,...pins]);
        if(next.length!==pins.length+1)throw Error('핀의 위치와 내용을 확인해 주세요.');
        const result=await client.auth.updateUser({data:{pinmap_manual_pins:next}});
        if(result.error)throw result.error;
        if(currentUserId!==expected)throw Error('계정이 변경됐어요.');
        manualPins=next;loadVersion++;
        item.backendId='manual:'+id;item.manualId=id;item.manualMemo=item.memo;
        item.mapLocations=[{name:item.title,address:item.address,coordinates:{lat:item.lat,lng:item.lng},review_required:false}];
        localIds.set(item.backendId,item.id);
        items.unshift(item);
      }finally{contentSaving=false;}
    },
    // 2026-12-05: 상세 메모 바에서 메모만 바로 저장해요.
    async saveMemo(item,memo){
      if(!window.PinmapAccountLoaded||window.PinmapAccountLoadError)throw Error('저장 목록을 불러온 뒤 메모를 남겨 주세요.');
      if(contentSaving)throw Error('다른 저장 작업이 진행 중이에요. 잠시 기다려 주세요.');
      contentSaving=true;
      const expected=currentUserId;
      try{
        const metadata=await verifiedMetadata(expected),id=String(item.backendId),text=String(memo||'').slice(0,300);
        const memos=normalizeMemos(metadata.pinmap_memos);
        if(text)memos[id]=text;else delete memos[id];
        const payload={pinmap_memos:memos};
        if(item.manualId){
          const pins=PinmapAccountMapData.normalizePins(metadata.pinmap_manual_pins);
          const index=pins.findIndex(pin=>pin.id===item.manualId);
          if(index>=0){pins[index]={...pins[index],memo:text};payload.pinmap_manual_pins=pins;}
        }
        const result=await client.auth.updateUser({data:payload});
        if(result.error)throw result.error;
        if(currentUserId!==expected)throw Error('계정이 변경됐어요.');
        loadVersion++;
        if(payload.pinmap_manual_pins)manualPins=payload.pinmap_manual_pins;
        item.memo=text;if(item.manualId)item.manualMemo=text;
        applyMemos(memos);
      }finally{contentSaving=false;}
    },
    // 2026-12-05: 고른 콘텐츠를 한 번에 직접 만든 폴더로 옮겨요(원래 폴더에서는 빠져요).
    async moveToFolder(ids,name){
      const keep=items.filter(x=>x.collection===name).map(x=>x.id);
      await saveFolder({type:'assign',name,ids:[...new Set([...keep,...ids])]});
    },
    async saveEdit(item,draft,{folder}){
      if(!window.PinmapAccountLoaded||window.PinmapAccountLoadError)throw Error('저장 목록을 불러온 뒤 수정해 주세요.');
      if(contentSaving)throw Error('다른 저장 작업이 진행 중이에요. 잠시 기다려 주세요.');
      contentSaving=true;
      const expected=currentUserId;
      try{
        const metadata=await verifiedMetadata(expected),id=String(item.backendId);
        const folders=PinmapFolders.normalize(metadata.pinmap_collections);
        if(folder==='new:'){
          const name=draft.collection;
          if(!name||name.length>20||folders.names.includes(name)||folders.names.length>=100)
            throw Error('새 폴더 이름을 확인해 주세요. 폴더는 20자 이내로 입력해 주세요.');
          folders.names.push(name);folders.assignments[id]=name;
        }else if(folder.startsWith('custom:')){
          const name=folder.slice(7);
          if(!folders.names.includes(name))throw Error('폴더를 찾지 못했어요. 목록을 새로고침해 주세요.');
          folders.assignments[id]=name;
        }else delete folders.assignments[id];
        const memos=normalizeMemos(metadata.pinmap_memos);
        if(draft.memo)memos[id]=draft.memo.slice(0,300);else delete memos[id];
        const payload={pinmap_collections:folders,pinmap_memos:memos};
        if(item.manualId){
          if(!PinmapAccountMapData.coords(draft.lat,draft.lng))
            throw Error('직접 찍은 핀의 지도 위치를 확인해 주세요.');
          const pins=PinmapAccountMapData.normalizePins(metadata.pinmap_manual_pins);
          const index=pins.findIndex(pin=>pin.id===item.manualId);
          if(index<0)throw Error('저장된 핀을 찾지 못했어요.');
          pins[index]={...pins[index],title:draft.title,address:draft.address,type:draft.type,
            memo:draft.memo,lat:draft.lat,lng:draft.lng};
          payload.pinmap_manual_pins=pins;
        }else{
          const edits=PinmapAccountMapData.normalizeEdits(metadata.pinmap_content_edits);
          edits[id]={title:draft.title,address:draft.address,type:draft.type,category:draft.category,
            ...(PinmapAccountMapData.coords(draft.lat,draft.lng)?{lat:draft.lat,lng:draft.lng}:{})};
          payload.pinmap_content_edits=edits;
        }
        const result=await client.auth.updateUser({data:payload});
        if(result.error)throw result.error;
        if(currentUserId!==expected)throw Error('계정이 변경됐어요.');
        loadVersion++;
        if(payload.pinmap_manual_pins)manualPins=payload.pinmap_manual_pins;
        if(payload.pinmap_content_edits)editState=payload.pinmap_content_edits;
        Object.assign(item,draft);
        if(item.manualId)item.manualMemo=draft.memo;
        applyFolders(folders);applyMemos(memos);
      }finally{contentSaving=false;}
    }
  };
  window.PinmapAccountContent = {
    userId:() => currentUserId,
    knownUrls:() => items.map(item => item.url).filter(url => typeof url === 'string'),
    importZipLink,
    remove:async item => {
    if (!item?.url&&!item?.manualId) throw Error('삭제할 콘텐츠를 확인하지 못했어요.');
    const userId = currentUserId;
    const wasLoading = !window.PinmapAccountLoaded;
    if (wasLoading) loadVersion++;
    try { if(item.manualId)await removeManual(item,userId);
      else await accountRequest('DELETE', {url:item.url}, '', userId); }
    catch (error) { if (wasLoading && currentUserId === userId) void loadAccount(); throw error; }
    if (currentUserId !== userId) return;
    items = items.filter(x => x.id !== item.id);
    if (detailId === item.id) detailId = null;
    document.getElementById('sheet')?.close();
    render();
    toast('계정의 저장 목록에서 삭제했어요.');
    if (wasLoading) void loadAccount();
  }, removeMany:async selected => {
    const userId = currentUserId, removed = [], failed = [];
    const wasLoading = !window.PinmapAccountLoaded;
    if (wasLoading) loadVersion++;
    for (const item of selected) {
      if (currentUserId !== userId) return;
      try { if(item.manualId)await removeManual(item,userId);
        else await accountRequest('DELETE', {url:item.url}, '', userId); removed.push(item.id); }
      catch { failed.push(item.id); }
    }
    if (currentUserId !== userId) return;
    const removedIds = new Set(removed);
    items = items.filter(item => !removedIds.has(item.id));
    cfSel = null;
    document.getElementById('sheet')?.close();
    render();
    if (failed.length && window.pmNotice) {
      const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
      const left = selected.filter(item => failed.includes(item.id));
      const names = left.slice(0, 3).map(item => `‘${esc(item.title || '제목 없는 저장')}’`).join(', ') + (left.length > 3 ? ` 외 ${left.length - 3}개` : '');
      window.pmNotice({title:`${failed.length}개는 삭제하지 못했어요.`, desc:`${removed.length ? `${removed.length}개를 삭제했어요.<br>` : ''}${names}${left.length > 1 ? '은' : '는'} 목록에 그대로 남아 있어요.`, okLabel:'확인', cancelLabel:''});
    } else toast(failed.length ? `${removed.length}개를 삭제했어요. ${failed.length}개는 삭제하지 못해 목록에 남겼어요.`
      : `콘텐츠 ${removed.length}개를 삭제했어요.`);
    if (wasLoading) void loadAccount();
  }, refresh:loadAccount};
  actions.cfdelfolderok=async()=>{
    const name=cfFolderToDelete;if(!name)return;
    const button=document.querySelector('[data-action="cfdelfolderok"]');
    try{await PinmapButton.run(button,async()=>{
      await saveFolder({type:'remove',name});cfFolderToDelete=null;
      document.getElementById('sheet').close();collection=null;filter='전체';query='';render();
      toast('폴더를 삭제했어요. 콘텐츠는 그대로 남아 있어요.');
    });}catch(error){toast(error.message||'폴더를 삭제하지 못했어요.');}
  };
  actions.newfolder=async()=>{
    if(cfCustom().length>=100){toast('폴더는 100개까지 만들 수 있어요.');return;}
    const name=cfDefaultFolderName(),button=document.querySelector('[data-action="newfolder"]');
    if(!name||!button)return;
    try{await PinmapButton.run(button,async()=>{
      await saveFolder({type:'create',name});cfRefreshFolderList();
      toast(`‘${name}’ 폴더를 만들었어요.`);
    },'폴더 만드는 중');}catch(error){toast(error.message||'폴더를 만들지 못했어요.');}
  };
  document.addEventListener('submit',async event=>{
    const form=event.target;if(!['cfnewform','cfrenameform','cfpickform'].includes(form.id))return;
    event.preventDefault();event.stopImmediatePropagation();
    if(form.id==='cfrenameform'){
      const oldName=form.dataset.oldName,name=String(new FormData(form).get('name')||'').trim().replace(/\s+/g,' ');
      const errorNode=form.querySelector('#cferr');
      if(!cfCustom().includes(oldName)){errorNode.textContent='폴더를 찾지 못했어요. 목록을 새로고침해 주세요.';return;}
      const error=cfFolderNameError(name,oldName);
      if(error){errorNode.textContent=error;form.querySelector('#cfname')?.focus();return;}
      if(name===oldName){document.getElementById('sheet').close();return;}
      const button=form.querySelector('[type="submit"]');
      try{await PinmapButton.run(button,async()=>{
        await saveFolder({type:'rename',name:oldName,nextName:name});
        cfRenamePreferences(oldName,name);await afterChange();
        document.getElementById('sheet').close();collection=name;render();
        toast(`폴더 이름을 ‘${name}’(으)로 바꿨어요.`);
      },'폴더 저장 중');}catch(error){errorNode.textContent=error.message||'폴더 이름을 바꾸지 못했어요.';}
      return;
    }
    const creating=form.id==='cfnewform',data=new FormData(form);
    const name=creating?String(data.get('name')||'').trim().replace(/\s+/g,' '):collection;
    if(creating){
      const error=cfFolderNameError(name);
      if(error){document.getElementById('cferr').textContent=error;return;}
    }
    const button=form.querySelector('[type="submit"]');
    try{await PinmapButton.run(button,async()=>{
      await saveFolder({type:creating?'create':'assign',name,ids:data.getAll('pick').map(Number)});
      document.getElementById('sheet').close();
      if(creating)cfRefreshFolderList();
      else{page='library';detailId=null;filter='전체';query='';collection=name;render();window.scrollTo(0,0);}
      toast(creating?'폴더를 만들었어요.':'폴더에 담은 콘텐츠를 저장했어요.');
    },'폴더 저장 중');}catch(error){
      const errorNode=form.querySelector('#cferr');
      if(errorNode)errorNode.textContent=error.message||'폴더를 저장하지 못했어요.';
      else toast(error.message||'폴더를 저장하지 못했어요.');
    }
  },true);
  actions.cfdelconfirm = () => {
    const selected = items.filter(item => cfSel?.has(item.id));
    if (!selected.length) return;
    const button = document.querySelector('[data-action="cfdelconfirm"]');
    if (button?.disabled) return;
    if (button) {button.disabled = true; button.textContent = '삭제 중…';}
    window.PinmapAccountContent.removeMany(selected).catch(error => {
      if (button) {button.disabled = false; button.textContent = `${selected.length}개 삭제`;}
      toast(error.message || '계정의 콘텐츠를 삭제하지 못했어요.');
    });
  };
  PinmapAuth.ready().then(sdk => {
    client = sdk;
    sdk.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {clearAccount(); return;}
      // A token refresh or a same-account SIGNED_IN event does not change saved posts.
      if (event === 'SIGNED_IN' && currentUserId !== session?.user?.id) setTimeout(loadAccount, 0);
      if (event === 'USER_UPDATED') setTimeout(loadAccount, 0);
    });
    loadAccount();
  }).catch(() => window.pmNotice ? window.pmNotice({title:'로그인 연결을 확인하지 못했어요.', desc:'네트워크 연결을 확인한 뒤 다시 시도해 주세요.', okLabel:'다시 시도', onOk:()=>location.reload()}) : toast('로그인 연결을 확인하지 못했어요.'));
})();
