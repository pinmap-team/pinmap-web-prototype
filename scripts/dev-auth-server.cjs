// No build or dependencies. Node 20.12+ supports --env-file=.env.local.
const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const backend=process.env.PINMAP_DEV_BACKEND_ORIGIN||'https://pinmap-backend.vercel.app';
const localNaverOrigin=process.env.PINMAP_LOCAL_NAVER_ORIGIN;
const localNaverToken=process.env.PINMAP_EXTRACTOR_TOKEN;
const apiMethods=new Map([['/api/auth/config','GET'],['/api/billing/config','GET'],['/api/billing/account','GET'],['/api/map-config','GET'],['/api/auth/test-login','POST'],['/api/content-save','GET'],['/api/content-gallery','POST'],['/api/content-photo','GET'],['/api/naver-place','POST'],['/api/walking-route','POST'],['/api/course-recommend','POST']]);
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.geojson':'application/geo+json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2'};
const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(apiMethods.has(url.pathname)){
    if(req.method!==apiMethods.get(url.pathname)){res.writeHead(405);res.end();return;}
    try{
      const headers={};
      if(req.headers.authorization)headers.Authorization=req.headers.authorization;
      if(req.headers['if-none-match'])headers['If-None-Match']=req.headers['if-none-match'];
      if(req.method==='POST')headers['Content-Type']='application/json';
      // Forward only the supported test mode, never client credentials.
      let testBody={};
      if(req.method==='POST'){let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>16384)throw new Error('body too large');}const input=JSON.parse(raw||'{}');const validPoint=point=>Array.isArray(point)&&point.length===2&&Number.isFinite(point[0])&&Number.isFinite(point[1])&&point[0]>=33&&point[0]<=39.5&&point[1]>=124&&point[1]<=132;if(url.pathname==='/api/content-gallery'&&Object.keys(input).length===1&&/^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(input.content_id||''))testBody={content_id:input.content_id};else if(url.pathname==='/api/naver-place'&&input.action==='replace_saved_google_location'&&/^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(input.content_id||'')&&Number.isInteger(input.location_index)&&input.location_index>=0&&input.location_index<40&&Object.keys(input).every(key=>['action','content_id','location_index'].includes(key)))testBody={action:input.action,content_id:input.content_id,location_index:input.location_index};else if(url.pathname==='/api/naver-place'&&typeof input.name==='string'&&input.name.length<=100&&(!input.area_hint||typeof input.area_hint==='string'&&input.area_hint.length<=100)&&Object.keys(input).every(key=>['name','area_hint'].includes(key)))testBody={name:input.name,area_hint:input.area_hint||''};else if(url.pathname==='/api/walking-route'&&input.action==='walking_route'&&validPoint(input.start)&&validPoint(input.end)&&Object.keys(input).length===3)testBody={action:'walking_route',start:input.start,end:input.end};else if(url.pathname==='/api/course-recommend'&&input.action==='course_recommend'&&Array.isArray(input.place_ids)&&input.place_ids.length>=3&&input.place_ids.length<=20&&new Set(input.place_ids).size===input.place_ids.length&&input.place_ids.every(id=>typeof id==='string'&&/^place:[a-f\d-]{36}:\d{1,2}$/i.test(id))&&Number.isInteger(input.count)&&input.count>=3&&input.count<=5&&input.count<=input.place_ids.length&&typeof input.theme==='string'&&input.theme.length<=80&&Object.keys(input).every(key=>['action','place_ids','count','theme','categories','start_time','end_time'].includes(key))&&Array.isArray(input.categories)&&input.categories.length>0&&input.categories.length<=input.count&&input.categories.every(id=>typeof id==='string'&&id.length<=30)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(input.start_time)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(input.end_time))testBody={action:'course_recommend',place_ids:input.place_ids,count:input.count,theme:input.theme,categories:input.categories,start_time:input.start_time,end_time:input.end_time};else if(input.mode==='new'&&Object.keys(input).length===1)testBody={mode:'new'};else if(Object.keys(input).length)throw new Error('unsupported test input');}
      if(url.pathname==='/api/naver-place'&&localNaverOrigin&&localNaverToken&&testBody.action!=='replace_saved_google_location'){
        if(!/^Bearer \S+$/.test(headers.Authorization||'')){res.writeHead(401,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify({error:'authentication_required'}));return;}
        const origin=new URL(localNaverOrigin);
        if(origin.protocol!=='http:'||!['127.0.0.1','localhost'].includes(origin.hostname)||origin.username||origin.password)throw new Error('invalid local Naver origin');
        const response=await fetch(new URL('/resolve-places',origin),{method:'POST',headers:{Authorization:`Bearer ${localNaverToken}`,'Content-Type':'application/json'},body:JSON.stringify({places:[testBody]}),signal:AbortSignal.timeout(25000)});
        if(!response.ok)throw new Error('Naver lookup failed');
        const lookup=(await response.json())?.places?.[0]?.map_lookup;
        const clean=value=>String(value||'').replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim();
        const comparable=value=>clean(value).normalize('NFKC').toLocaleLowerCase('ko').replace(/[^\p{L}\p{N}]/gu,'');
        const matches=(lookup?.provider==='naver_local_search'&&Array.isArray(lookup.candidates)?lookup.candidates:[])
          .filter(item=>comparable(item.name)===comparable(testBody.name)&&(!testBody.area_hint||comparable(item.address).includes(comparable(testBody.area_hint))))
          .map(item=>({name:clean(item.name),address:clean(item.address),lat:Number(item.coordinates?.lat),lng:Number(item.coordinates?.lng)}))
          .filter(item=>item.address&&item.lat>=33&&item.lat<=39&&item.lng>=124&&item.lng<=132);
        const unique=[...new Map(matches.map(item=>[`${item.lat},${item.lng}`,item])).values()];
        const body=unique.length===1?{status:'matched',...unique[0],source:'naver_local_search'}:{status:unique.length?'ambiguous':'not_found'};
        res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(body));return;
      }
      const backendPath=['/api/walking-route','/api/course-recommend'].includes(url.pathname)?'/api/map-config':url.pathname;
      const response=await fetch(backend+backendPath+url.search,{method:req.method,headers,...(req.method==='POST'?{body:JSON.stringify(testBody)}:{}),signal:AbortSignal.timeout(url.pathname==='/api/course-recommend'?70000:35000)});
      const responseHeaders={'Content-Type':response.headers.get('Content-Type')||'application/json; charset=utf-8',
        'Cache-Control':response.headers.get('Cache-Control')||'no-store'};
      for(const name of ['ETag','Vary','CDN-Cache-Control','Vercel-CDN-Cache-Control']){
        const value=response.headers.get(name);if(value)responseHeaders[name]=value;
      }
      res.writeHead(response.status,responseHeaders);
      res.end(Buffer.from(await response.arrayBuffer()));
    }catch{res.writeHead(502,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify({error:'서버 연결을 확인해 주세요.'}));}
    return;
  }
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return;}
  try{
    let pathname=decodeURIComponent(url.pathname);
    if(pathname.split('/').some(segment=>segment.startsWith('.'))||(pathname.startsWith('/api/')||pathname.startsWith('/archive/')))throw new Error();
    const file=await fs.realpath(path.join(root,pathname==='/'?'index.html':pathname));
    if(!file.startsWith(root+path.sep))throw new Error();
    const body=await fs.readFile(file);
    res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
    res.end(req.method==='HEAD'?undefined:body);
  }catch{res.writeHead(404,{'Content-Type':'text/plain'});res.end('Not found');}
});
server.listen(Number(process.env.PINMAP_DEV_PORT)||8095,'127.0.0.1',()=>console.log('Pinmap preview: http://127.0.0.1:'+server.address().port));
