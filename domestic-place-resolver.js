// Recheck older domestic Google-only locations against Naver's own local search.
// Never reuse a Google Places coordinate on a Naver map.
(() => {
  const states = new WeakMap();
  const jobs = [];
  let active = 0;
  const isDomestic = location => window.PinmapMapProviders?.isKoreanCoordinate({
    ...location?.coordinates, countryCode:location?.country_code||location?.countryCode
  });
  async function resolveOne({item,index,location,name,attempt=0}) {
    let status='unavailable';
    try {
      const {data,error}=await client.auth.getSession();
      if(error||!data?.session?.access_token)throw Error('signed_out');
      const response=await fetch('/api/naver-place',{
        method:'POST',cache:'no-store',headers:{Authorization:`Bearer ${data.session.access_token}`,'Content-Type':'application/json'},
        body:JSON.stringify({action:'replace_saved_google_location',content_id:item.backendId,location_index:index}),signal:AbortSignal.timeout(45000)
      });
      if(!response.ok)throw Error('lookup_unavailable');
      const result=await response.json();
      status=result.status;
      if(status==='matched'&&Number.isFinite(result.lat)&&Number.isFinite(result.lng)&&isDomestic({coordinates:{lat:result.lat,lng:result.lng}})
        &&item.mapLocations?.[index]===location&&/^google_places$/i.test(location.coordinate_source||location.provider||'')){
        location.coordinates={lat:result.lat,lng:result.lng};
        location.address=result.address;
        location.coordinate_source='naver_local_search';
        location.provider='naver_local_search';
      } else if(status==='matched') status='unavailable';
      else if(result.cleared&&item.mapLocations?.[index]===location){
        location.coordinates=null;
        delete location.address;
        location.coordinate_source='naver_unresolved';
        location.provider='naver_unresolved';
        for(const key of Object.keys(location))if(/^google(?:_|[A-Z])|^place_id$/i.test(key))delete location[key];
      }
    } catch { status='unavailable'; }
    if(status==='conflict'&&attempt===0){jobs.push({item,index,location,name,attempt:1});return;}
    states.set(location,status);
    window.dispatchEvent(new CustomEvent('pinmap:domestic-place-resolved',{detail:{itemId:item.id,index,status}}));
  }
  function drain() {
    while(active<1&&jobs.length){
      active++;
      resolveOne(jobs.shift()).finally(()=>{active--;drain();});
    }
  }
  function resolve(records) {
    if(!Array.isArray(records)||typeof client==='undefined')return;
    for(const item of records)for(const [index,location] of (item.mapLocations||[]).entries()){
      const name=String(location?.name||item.title||'').trim();
      if(!location||states.has(location)||!/^google_places$/i.test(location.coordinate_source||location.provider||'')||!isDomestic(location)||!name)continue;
      states.set(location,'pending');jobs.push({item,index,location,name});
    }
    drain();
  }
  window.PinmapDomesticPlaces={resolve,status:location=>states.get(location)};
  window.addEventListener('pinmap:account-content-partial',()=>resolve(items));
  window.addEventListener('pinmap:account-loaded',()=>resolve(items));
})();
