const ORIGIN='https://yunaduong2022-prog.github.io';
const number=v=>v==null||v===''?null:Number.isSafeInteger(Number(v))&&Number(v)>=0?Number(v):null;
const day=v=>{const d=new Date(v);if(!Number.isFinite(+d))throw Error('Ngày API không hợp lệ');return new Date(+d+7*3600000).toISOString().slice(0,10)};
const now=()=>day(Date.now());
const row=(id,date,title,url,views,likes,comments,shares)=>({id:String(id),date:day(date),title:String(title||'Bài đăng').slice(0,3000),url:url||'',views:number(views),likes:number(likes),comments:number(comments),shares:number(shares)});
// V2.3.4: manual redirect is supported on the existing Workers compatibility date.
// Never follow redirects or retry a one-use OAuth code. Never expose raw fetch errors.
class TransportFailure extends Error {constructor(code){super(code);this.code=code;}}
async function apiFetch(url,init={},readJson=true){
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),15000);
 try{
  let r;try{r=await fetch(String(url),{...init,redirect:'manual',signal:controller.signal})}catch(err){throw new TransportFailure(controller.signal.aborted||err?.name==='AbortError'||err?.name==='TimeoutError'?'TIMEOUT':err?.name==='TypeError'?'FETCH_TYPE':'NETWORK')}
  if(r.status>=300&&r.status<400||r.type==='opaqueredirect'){try{await r.body?.cancel()}catch{}throw new TransportFailure('REDIRECT')}
  if(!readJson){try{await r.body?.cancel()}catch{}return {r};}
  let d;try{d=await r.json()}catch(err){throw new TransportFailure(controller.signal.aborted||err?.name==='AbortError'||err?.name==='TimeoutError'?'TIMEOUT':'NON_JSON')}
  return {r,d};
 }finally{clearTimeout(timer)}
}
async function call(base,params={},token='',body){const u=new URL(base);for(const [k,v] of Object.entries(params))u.searchParams.set(k,String(v));const headers=token?{Authorization:'Bearer '+token}:{};if(body)headers['Content-Type']='application/json';const label=u.hostname==='www.googleapis.com'?'YouTube '+u.pathname.split('/').pop():'API nền tảng';let r,d;try{({r,d}=await apiFetch(u,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined}))}catch(err){throw Error(label+': '+(err instanceof TransportFailure?err.code:'NETWORK')+'; lỗi mạng hoặc phản hồi API không hợp lệ, kiểm tra kết nối API.')}if(!r.ok){const reason=d?.error?.errors?.[0]?.reason;const known=['keyInvalid','accessNotConfigured','quotaExceeded','dailyLimitExceeded','forbidden','playlistNotFound','channelNotFound','videoNotFound','badRequest','ipRefererBlocked'];throw Error(label+': HTTP '+r.status+(known.includes(reason)?' · '+reason:'')+'; kiểm tra quyền/token/hạn mức.')}if(d.error&&(!d.error.code||d.error.code!=='ok'))throw Error(label+': từ chối yêu cầu; kiểm tra quyền/token.');return d;}
function required(env,...keys){if(keys.some(k=>!env[k]))throw Error('Chưa cấu hình secret: '+keys.filter(k=>!env[k]).join(', '));}
const ID=/^[a-zA-Z0-9_-]+$/;function id(v){if(!ID.test(v||''))throw Error('ID tài khoản không hợp lệ');return v;}
export async function sync(provider,e){let posts=[],followers=null,complete=false;const asOf=now();let coverageStart='';
if(provider==='youtube'){required(e,'YOUTUBE_API_KEY');const get=(path,p)=>call('https://www.googleapis.com/youtube/v3/'+path,{...p,key:String(e.YOUTUBE_API_KEY).trim()});const ch=(await get('channels',{part:'contentDetails,statistics,snippet',forHandle:'minchungkhoan'})).items?.[0];if(!ch)throw Error('Không tìm thấy kênh YouTube');followers=ch.statistics?.hiddenSubscriberCount?null:number(ch.statistics?.subscriberCount);if(number(ch.statistics?.videoCount)===0)return {provider,asOf,followers,posts:[],complete:true,coverageStart:'2000-01-01'};const playlist=ch.contentDetails?.relatedPlaylists?.uploads;if(!playlist)throw Error('Không tìm thấy uploads playlist');const p=await get('playlistItems',{part:'contentDetails',playlistId:playlist,maxResults:50});if(!Array.isArray(p.items))throw Error('YouTube playlistItems: thiếu danh sách video');const ids=p.items.map(i=>i.contentDetails?.videoId).filter(Boolean);if(ids.length){const vs=await get('videos',{part:'snippet,statistics,status',id:ids.join(',')});posts=(vs.items||[]).filter(v=>v.status?.privacyStatus==='public').map(v=>row(v.id,v.snippet.publishedAt,v.snippet.title,'https://www.youtube.com/watch?v='+v.id,v.statistics?.viewCount,v.statistics?.likeCount,v.statistics?.commentCount));}complete=!p.nextPageToken&&posts.length===ids.length;}
else if(provider==='tiktok'){required(e,'TIKTOK_ACCESS_TOKEN');const t=e.TIKTOK_ACCESS_TOKEN;const p=await call('https://open.tiktokapis.com/v2/user/info/',{fields:'open_id,display_name'},t);if(!p.data?.user?.open_id)throw Error('Không xác nhận được người dùng TikTok');if(e.TIKTOK_OPEN_ID&&p.data.user.open_id!==e.TIKTOK_OPEN_ID)throw Error('Token không thuộc tài khoản đã cấu hình');try{followers=number((await call('https://open.tiktokapis.com/v2/user/info/',{fields:'follower_count'},t)).data?.user?.follower_count)}catch{}const monday=new Date(asOf+'T00:00:00Z');monday.setUTCDate(monday.getUTCDate()-(monday.getUTCDay()+6)%7);const start=monday.toISOString().slice(0,10);let cursor,seen=new Set();for(let i=0;i<15;i++){const d=(await call('https://open.tiktokapis.com/v2/video/list/',{fields:'id,create_time,title,video_description,share_url,view_count,like_count,comment_count,share_count'},t,{max_count:20,...(cursor===undefined?{}:{cursor})})).data;if(!d||!Array.isArray(d.videos))throw Error('Không có danh sách video hợp lệ');for(const v of d.videos){if(!v.id||!Number.isFinite(v.create_time)||v.create_time<=0)throw Error('Không có ngày hoặc ID video hợp lệ');if(!seen.has(v.id)){seen.add(v.id);posts.push(row(v.id,v.create_time*1000,v.title||v.video_description,v.share_url,v.view_count,v.like_count,v.comment_count,v.share_count))}}if(d.has_more===false){complete=true;break}if(d.has_more===true&&d.videos.length&&d.videos.every(v=>day(v.create_time*1000)<start)){return {provider,asOf,followers,posts,complete:true,coverageStart:start,openId:p.data.user.open_id}}if(!Number.isSafeInteger(d.cursor)||d.cursor===cursor)break;cursor=d.cursor;}return {provider,asOf,followers,posts,complete,coverageStart:complete?'2000-01-01':'',openId:p.data.user.open_id};}
else if(provider==='facebook'){try{return await pageAnalytics(e)}catch(err){if(/^FB_[A-Z_]+$/.test(err?.message||''))throw Error('API nền tảng: '+err.message+'; kiểm tra quyền hoặc Page Token.');throw err;}}
else if(provider==='instagram'||provider==='threads'){return await socialMetaAnalytics(provider,e);}
else throw Error('Kênh không hỗ trợ API trong bản này');
// Only certify the week when the entire returned public list is exhausted. No inference from missing pages.
if(complete)coverageStart='2000-01-01';return {provider,asOf,followers,posts,complete,coverageStart};}
// Read-only Instagram Unified Login / Threads API. Bound pagination and insights requests.
function insightValue(d,name){const v=d?.data?.find(x=>x.name===name);return number(v?.total_value?.value??v?.values?.at(-1)?.value);}
function metaUsername(v){const u=String(v||'').trim().replace(/^@/,'').toLowerCase();if(!/^[a-z0-9._]{1,30}$/.test(u))throw Error('Sai tên tài khoản đã cấu hình');return u;}
export async function socialMetaAnalytics(provider,e){
 const ig=provider==='instagram';if(!ig&&provider!=='threads')throw Error('Kênh không hỗ trợ');
 required(e,...(ig?['INSTAGRAM_USER_ID','INSTAGRAM_ACCESS_TOKEN','INSTAGRAM_USERNAME']:['THREADS_ACCESS_TOKEN','THREADS_USERNAME']));
 const token=String(ig?e.INSTAGRAM_ACCESS_TOKEN:e.THREADS_ACCESS_TOKEN).trim(),expected=metaUsername(ig?e.INSTAGRAM_USERNAME:e.THREADS_USERNAME),root=ig?'https://graph.facebook.com/v27.0':'https://graph.threads.net/v1.0';
 const get=(path,params={})=>call(root+path,params,token);
 const profile=await get(ig?'/'+id(String(e.INSTAGRAM_USER_ID)):'/me',{fields:ig?'id,username,name,followers_count,follows_count,media_count':'id,username'});
 if(!profile.id||metaUsername(profile.username)!==expected||ig&&String(profile.id)!==String(e.INSTAGRAM_USER_ID))throw Error('Sai tài khoản '+provider);
 const accountId=id(String(profile.id)),posts=[],seen=new Set(),cursors=new Set();let after,complete=false,followers=number(profile.followers_count);
 let reachDaily=null;
 if(ig){try{const d=await get('/'+accountId+'/insights',{metric:'reach',period:'day'});const v=d?.data?.find(x=>x.name==='reach')?.values;const latest=Array.isArray(v)?v.filter(x=>typeof x.end_time==='string'&&Number.isFinite(Date.parse(x.end_time))).sort((a,b)=>Date.parse(b.end_time)-Date.parse(a.end_time))[0]:null;if(latest&&number(latest.value)!==null)reachDaily={value:number(latest.value),endTime:new Date(latest.end_time).toISOString()};}catch{}}
 if(!ig){try{followers=insightValue(await get('/me/threads_insights',{metric:'followers_count'}),'followers_count')}catch{}}
 for(let i=0;i<8;i++){
  const d=await get(ig?'/'+id(String(e.INSTAGRAM_USER_ID))+'/media':'/me/threads',{fields:ig?'id,caption,media_type,timestamp,permalink,like_count,comments_count':'id,text,timestamp,permalink',limit:50,...(after?{after}:{})});
  if(!Array.isArray(d.data))throw Error('Không có danh sách bài hợp lệ');
  for(const v of d.data){if(!v.id||!v.timestamp)throw Error('Không có ngày hoặc ID bài hợp lệ');const key=id(String(v.id));if(seen.has(key))continue;seen.add(key);const post=row(key,v.timestamp,ig?v.caption:v.text,v.permalink,null,v.like_count,v.comments_count,null);if(ig){post.mediaType=String(v.media_type||'');post.reach=null;}posts.push(post);}
  if(!d.paging?.next){complete=true;break}after=d.paging?.cursors?.after;if(!after||cursors.has(after))break;cursors.add(after);
 }
 // Insights for the 15 latest posts; older posts remain available for KPI with unknown metrics.
 posts.sort((a,b)=>b.date.localeCompare(a.date));let insightCount=0;
 for(const p of posts.slice(0,15)){
  try{const d=await get('/'+id(p.id)+'/insights',{metric:ig?'views,shares,reach':'views,likes,replies,shares'});p.views=insightValue(d,'views');p.shares=insightValue(d,'shares');if(ig)p.reach=insightValue(d,'reach');if(!ig){p.likes=insightValue(d,'likes');p.comments=insightValue(d,'replies');}if(p.views!==null)insightCount++;}catch{
   // Unsupported metric combinations must not erase basic post data. Try views alone.
   try{const d=await get('/'+id(p.id)+'/insights',{metric:'views'});p.views=insightValue(d,'views');if(p.views!==null)insightCount++;}catch{}
   if(ig){for(const metric of ['shares','reach']){try{p[metric]=insightValue(await get('/'+id(p.id)+'/insights',{metric}),metric);}catch{}}}
  }
 }
 return {provider,asOf:now(),syncedAt:new Date().toISOString(),followers,posts,complete,coverageStart:complete?'2000-01-01':'',openId:accountId,username:expected,insightCount,...(ig?{reachDaily}:{})};
}
const hex=/^[a-f0-9]{64}$/i;
async function auth(a,b){if(!hex.test(a||'')||!hex.test(b||''))return false;const enc=new TextEncoder(),[x,y]=await Promise.all([a,b].map(v=>crypto.subtle.digest('SHA-256',enc.encode(v))));let diff=0;const xx=new Uint8Array(x),yy=new Uint8Array(y);for(let i=0;i<xx.length;i++)diff|=xx[i]^yy[i];return diff===0;}
const legacyWorker={async fetch(req,e){const origin=req.headers.get('Origin'),headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin','X-Content-Type-Options':'nosniff'};if(origin===ORIGIN)headers['Access-Control-Allow-Origin']=ORIGIN;const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers});if(origin!==ORIGIN)return reply(403,{error:'Origin không được phép'});if(new URL(req.url).pathname!=='/api/social')return reply(404,{error:'Không tìm thấy API'});if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type'}});if(req.method!=='POST')return reply(405,{error:'Chỉ POST'});if(!await auth((req.headers.get('Authorization')||'').replace(/^Bearer /,''),e.WORKSPACE_TOKEN))return reply(401,{error:'Mã truy cập không hợp lệ'});if(!e.SOCIAL_RATE_LIMITER)return reply(503,{error:'Chưa cấu hình rate limit'});try{if(!(await e.SOCIAL_RATE_LIMITER.limit({key:'social'})).success)return reply(429,{error:'Quá giới hạn đồng bộ'});if(!req.body)return reply(400,{error:'Thiếu yêu cầu'});const reader=req.body.getReader();let n=0,chunks=[];while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>4096){await reader.cancel();return reply(413,{error:'Yêu cầu quá lớn'})}chunks.push(value)}const body=JSON.parse(await new Blob(chunks).text());if(!['youtube','tiktok','facebook','instagram','threads'].includes(body.provider))return reply(400,{error:'Kênh chưa hỗ trợ'});return reply(200,await sync(body.provider,e))}catch(err){return reply(502,{error:err instanceof Error&&/^(Chưa cấu hình|API nền tảng|YouTube |Không |Sai |Token |ID )/.test(err.message)?err.message:'Không đọc được dữ liệu nền tảng. Kiểm tra cấu hình.'})}}};

const CALLBACK='https://min-workspace-social-v23.yuna-duong2022.workers.dev/api/tiktok/callback';
const SITE=ORIGIN+'/ke-hoach-noi-dung/';
const scopes='user.info.basic,user.info.stats,video.list';
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const OAUTH_ERRORS=new Set(['invalid_request','invalid_client','invalid_grant','unauthorized_client','unsupported_grant_type','invalid_scope','access_denied','server_error','temporarily_unavailable']);
class OAuthFailure extends Error {constructor(code){super(code);this.code=code;}}
const failure=(code,status=502)=>json({error:'TikTok OAuth: '+code,diagnostic:code},status);
const callbackCodes=new Set(['STATE_INVALID','CONSENT_DENIED','SCOPE_MISSING','ACCOUNT_MISMATCH','TOKEN_NETWORK','TOKEN_TIMEOUT','TOKEN_FETCH_TYPE','TOKEN_REDIRECT','TOKEN_NON_JSON','TOKEN_RESPONSE_INVALID','TOKEN_REJECTED','VAULT_FAILURE','WORKER_FAILURE',...Array.from(OAUTH_ERRORS,x=>'TOKEN_'+x)]);
async function tokenRequest(e,params){
 required(e,'TIKTOK_CLIENT_KEY','TIKTOK_CLIENT_SECRET');
 const form=new URLSearchParams({client_key:String(e.TIKTOK_CLIENT_KEY).trim(),client_secret:String(e.TIKTOK_CLIENT_SECRET).trim(),...params});
 let r,d;try{({r,d}=await apiFetch('https://open.tiktokapis.com/v2/oauth/token/',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:form.toString()}))}catch(err){throw new OAuthFailure('TOKEN_'+(err instanceof TransportFailure?err.code:'NETWORK'))}
 if(!r.ok||d?.error)throw new OAuthFailure(OAUTH_ERRORS.has(d?.error)?'TOKEN_'+d.error:'TOKEN_REJECTED');
 if(!d?.access_token||!d.refresh_token||!d.open_id||!Number.isFinite(d.expires_in)||d.expires_in<=0||typeof d.scope!=='string')throw new OAuthFailure('TOKEN_RESPONSE_INVALID');
 return {access:d.access_token,refresh:d.refresh_token,openId:d.open_id,expires:Date.now()+d.expires_in*1000,scope:d.scope.split(',').map(x=>x.trim()).join(',')};
}
export class TikTokVault {
 constructor(ctx,env){this.storage=ctx.storage;this.env=env;this.queue=Promise.resolve()}
 fetch(req){const task=this.queue.then(()=>this.handle(req));this.queue=task.catch(()=>{});return task.catch(err=>failure(err instanceof OAuthFailure?err.code:'VAULT_FAILURE'))}
 async handle(req){const e=this.env,u=new URL(req.url),path=u.pathname;
 if(path==='/start'){required(e,'TIKTOK_CLIENT_KEY','TIKTOK_CLIENT_SECRET');const state=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');await this.storage.put('pending',{state,expires:Date.now()+600000});const url=new URL('https://www.tiktok.com/v2/auth/authorize/');url.search=new URLSearchParams({client_key:String(e.TIKTOK_CLIENT_KEY).trim(),scope:scopes,response_type:'code',redirect_uri:CALLBACK,state}).toString();return json({url:url.href});}
 if(path==='/callback'){const p=await this.storage.get('pending');if(!p||p.expires<Date.now()||!await auth(u.searchParams.get('state'),p.state))return failure('STATE_INVALID',400);await this.storage.delete('pending');if(u.searchParams.has('error')||!u.searchParams.get('code'))return failure('CONSENT_DENIED',400);const t=await tokenRequest(e,{grant_type:'authorization_code',code:u.searchParams.get('code'),redirect_uri:CALLBACK});if(!scopes.split(',').every(x=>t.scope.split(',').includes(x)))return failure('SCOPE_MISSING',403);const existing=await this.storage.get('token');if((e.TIKTOK_OPEN_ID&&e.TIKTOK_OPEN_ID!==t.openId)||(existing&&existing.openId!==t.openId))return failure('ACCOUNT_MISMATCH',403);await this.storage.put('token',t);return json({connected:true});}
 if(path==='/disconnect'){const t=await this.storage.get('token');if(t){const {r}=await apiFetch('https://open.tiktokapis.com/v2/oauth/revoke/',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_key:String(e.TIKTOK_CLIENT_KEY).trim(),client_secret:String(e.TIKTOK_CLIENT_SECRET).trim(),token:t.access}).toString()},false);if(!r.ok)return json({error:'Không thu hồi được quyền TikTok. Thử lại hoặc gỡ quyền trong TikTok.'},502);}await this.storage.delete('token');await this.storage.delete('pending');return json({disconnected:true});}
 if(path==='/sync'){let t=await this.storage.get('token');if(!t)return json({error:'Chưa kết nối TikTok. Nhấn Kết nối TikTok.'},409);if(t.expires<Date.now()+120000){const next=await tokenRequest(e,{grant_type:'refresh_token',refresh_token:t.refresh});if(next.openId!==t.openId)throw Error('Sai tài khoản');t=next;await this.storage.put('token',t);}return json(await sync('tiktok',{...e,TIKTOK_ACCESS_TOKEN:t.access,TIKTOK_OPEN_ID:t.openId}));}return json({error:'Not found'},404);
 }}
const FB_ROOT='https://graph.facebook.com/v27.0';
// V2.3.7 Page read-only. Page token stays in Worker secrets.
export async function pageAnalytics(e){
 required(e,'META_PAGE_ID','META_PAGE_TOKEN');
 const page=String(e.META_PAGE_ID);if(!/^\d+$/.test(page))throw Error('ID tài khoản không hợp lệ');
 const t=e.META_PAGE_TOKEN,asOf=now(),posts=[],seen=new Set();
 const profile=await fbGet('/'+page,{fields:'id,name,followers_count'},t);
 if(String(profile.id)!==page)throw Error('Sai tài khoản Facebook Page');
 const owner=await fbGet('/me',{fields:'id'},t);if(String(owner.id)!==page)throw Error('Token không thuộc Facebook Page đã cấu hình');
 async function list(path,fields,limit=50){const rows=[],cursors=new Set();let after;for(let i=0;i<10;i++){
  const d=await fbGet(path,{fields,limit,...(after?{after}:{})},t);if(!Array.isArray(d.data))throw Error('Không có danh sách Facebook Page hợp lệ');rows.push(...d.data);
  if(!d.paging?.next)return {rows,complete:true};after=d.paging?.cursors?.after;if(typeof after!=='string'||!after||cursors.has(after))break;cursors.add(after);
 }return {rows,complete:false};}
 const feed=await list('/'+page+'/published_posts','id,message,created_time,permalink_url,reactions.limit(0).summary(true),comments.limit(0).summary(true),shares,attachments{media_type,target}');
 let videos={rows:[],complete:false};try{videos=await list('/'+page+'/videos','id,permalink_url,views');}catch{/* optional: unavailable views stay null */}
 function link(v){try{const u=new URL(v,'https://www.facebook.com');if(typeof v!=='string'||!v||u.protocol!=='https:'||!['facebook.com','www.facebook.com','m.facebook.com'].includes(u.hostname)||u.username||u.password)return '';return 'https://www.facebook.com'+u.pathname.replace(/\/$/,'')+u.search;}catch{return '';}}
 const byId=new Map(videos.rows.filter(v=>v.id).map(v=>[String(v.id),v])),byLink=new Map(videos.rows.filter(v=>link(v.permalink_url)).map(v=>[link(v.permalink_url),v]));
 for(const v of feed.rows){if(!v.id||!v.created_time)throw Error('Không có ngày hoặc ID bài đăng hợp lệ');if(seen.has(String(v.id)))continue;seen.add(String(v.id));const url=link(v.permalink_url),attachments=Array.isArray(v.attachments?.data)?v.attachments.data:[];const matches=attachments.filter(a=>a.media_type==='video'&&a.target?.id).map(a=>byId.get(String(a.target.id))).filter(Boolean);const video=matches.length===1?matches[0]:byLink.get(url);posts.push(row(v.id,v.created_time,v.message,url,video?.views,v.reactions?.summary?.total_count,v.comments?.summary?.total_count,v.shares?.count));}
 // Published posts are the canonical count; unmatched videos are not added or counted twice.
 const monday=new Date(asOf+'T00:00:00Z');monday.setUTCDate(monday.getUTCDate()-(monday.getUTCDay()+6)%7);const start=posts.reduce((a,p)=>p.date<a?p.date:a,monday.toISOString().slice(0,10));return {provider:'facebook',openId:page,asOf,followers:number(profile.followers_count),posts,complete:feed.complete,coverageStart:feed.complete?start:'',videoCoverage:videos.complete};
}
const FB_CALLBACK='https://min-workspace-social-v23.yuna-duong2022.workers.dev/api/facebook-personal/callback';
const FB_SCOPE=['public_profile','user_videos'];
async function fbGet(path,params={},token=''){
 const u=new URL(FB_ROOT+path);for(const [k,v] of Object.entries(params))u.searchParams.set(k,String(v));
 let r,d;try{({r,d}=await apiFetch(u,{headers:token?{Authorization:'Bearer '+token}:{}}))}catch{throw Error('FB_NETWORK')}
 if(!r.ok||d?.error)throw Error(d?.error?.code===190?'FB_RECONNECT':'FB_API_REJECTED');return d;
}
export async function fbReels(token,expected){
 const profile=await fbGet('/me',{fields:'id,name'},token);if(!profile.id||profile.id!==expected)throw Error('FB_ACCOUNT_MISMATCH');
 const asOf=now(),posts=[],seen=new Set(),cursors=new Set();let after,complete=false;
 for(let i=0;i<10;i++){
  const d=await fbGet('/me/videos',{type:'uploaded',fields:'id,description,created_time,permalink_url,views,likes.limit(0).summary(true),comments.limit(0).summary(true)',limit:25,...(after?{after}:{})},token);
  if(!Array.isArray(d.data))throw Error('FB_INVALID_DATA');
  for(const v of d.data){if(!v.id||!v.created_time||typeof v.permalink_url!=='string'||!v.permalink_url)throw Error('FB_INVALID_DATA');let u;try{u=new URL(v.permalink_url,'https://www.facebook.com')}catch{throw Error('FB_INVALID_DATA')}
   if(u.protocol!=='https:'||!['www.facebook.com','facebook.com','m.facebook.com'].includes(u.hostname)||u.username||u.password)throw Error('FB_INVALID_DATA');
   if(!/^\/reel\/\d+\/?$/.test(u.pathname))continue; if(seen.has(String(v.id)))continue;seen.add(String(v.id));posts.push(row(v.id,v.created_time,v.description,'https://www.facebook.com'+u.pathname,v.views,v.likes?.summary?.total_count,v.comments?.summary?.total_count,null));}
  if(!d.paging?.next){complete=true;break}after=d.paging?.cursors?.after;if(!after||cursors.has(after))break;cursors.add(after);
 }
 return {provider:'facebook-personal',asOf,followers:null,posts,complete,coverageStart:complete?'2000-01-01':'',openId:profile.id};
}
// SOCIAL_KPI_FIX_V261
export async function fbPersonalAnalytics(token,expected){
 const reels=await fbReels(token,expected);let granted=false;
 try{const p=await fbGet('/me/permissions',{},token);granted=p.data?.some(x=>x.permission==='user_posts'&&x.status==='granted')===true}catch{}
 const fallback={...reels,complete:false,coverageStart:'',coverageKind:'reels',syncedAt:new Date().toISOString()};if(!granted)return fallback;
 try{
  const posts=[],seen=new Set(),cursors=new Set();let after,complete=false,unknownAuthor=false;
  for(let i=0;i<10;i++){
   const d=await fbGet('/me/posts',{fields:'id,from,message,created_time,permalink_url,attachments{media_type,target}',limit:50,...(after?{after}:{})},token);
   if(!Array.isArray(d.data))throw Error('FB_INVALID_DATA');
   for(const v of d.data){if(!v.from?.id){unknownAuthor=true;continue}if(String(v.from.id)!==String(expected))continue;if(!v.id||!v.created_time)throw Error('FB_INVALID_DATA');if(seen.has(String(v.id)))continue;seen.add(String(v.id));
    const links=Array.isArray(v.attachments?.data)?v.attachments.data:[];const videoIds=new Set(links.filter(a=>a.target?.id).map(a=>String(a.target.id)));const normalized=x=>{try{const u=new URL(x,'https://www.facebook.com');if(u.protocol!=='https:'||!['www.facebook.com','facebook.com','m.facebook.com'].includes(u.hostname)||u.username||u.password)return '';return 'https://www.facebook.com'+u.pathname.replace(/\/$/,'')+u.search}catch{return ''}};const url=v.permalink_url?normalized(v.permalink_url):'';const match=reels.posts.find(r=>videoIds.has(r.id)||url&&normalized(r.url)===url);const p=row(match?.id||v.id,v.created_time,v.message||match?.title,url||match?.url,match?.views,match?.likes,match?.comments,null);if(match)p.reelId=match.id;if(!posts.some(q=>q.id===p.id))posts.push(p);
   }
   if(!d.paging?.next){complete=true;break}after=d.paging?.cursors?.after;if(!after||cursors.has(after))break;cursors.add(after);
  }
  // Canonical feed only: don't add unmatched Reels, which could duplicate feed posts. Keep partial coverage if unmatched.
  const unmatched=reels.posts.some(r=>!posts.some(p=>p.reelId===r.id));
  if(!posts.length&&unmatched)return {...fallback,feedUnavailable:true};
  const covered=complete&&!unknownAuthor&&!unmatched;return {...reels,posts,complete:covered,coverageStart:covered?'2000-01-01':'',coverageKind:'posts',syncedAt:new Date().toISOString()};
 }catch{return {...fallback,feedUnavailable:true}}
}
export class FacebookVault {
 constructor(ctx,env){this.storage=ctx.storage;this.env=env;this.queue=Promise.resolve()}
 fetch(req){const task=this.queue.then(()=>this.handle(req));this.queue=task.catch(()=>{});return task.catch(err=>json({error:/^FB_[A-Z_]+$/.test(err?.message)?err.message:'FB_WORKER_FAILURE'},502))}
 async handle(req){const e=this.env,u=new URL(req.url),p=u.pathname;
 if(p==='/start'||p==='/start-posts'){required(e,'FB_APP_ID','FB_APP_SECRET','FB_USER_ID');const state=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');await this.storage.put('pending',{state,expires:Date.now()+600000});const url=new URL('https://www.facebook.com/v27.0/dialog/oauth');url.search=new URLSearchParams({client_id:e.FB_APP_ID,redirect_uri:FB_CALLBACK,state,response_type:'code',scope:(p==='/start-posts'?[...FB_SCOPE,'user_posts']:FB_SCOPE).join(',')}).toString();return json({url:url.href});}
 if(p==='/callback'){const pending=await this.storage.get('pending');if(!pending||pending.expires<Date.now()||!await auth(u.searchParams.get('state'),pending.state))return json({error:'FB_STATE_INVALID'},400);await this.storage.delete('pending');if(!u.searchParams.get('code')||u.searchParams.has('error'))return json({error:'FB_CONSENT_DENIED'},400);required(e,'FB_APP_ID','FB_APP_SECRET','FB_USER_ID');const credentials={client_id:e.FB_APP_ID,client_secret:e.FB_APP_SECRET};const short=await fbGet('/oauth/access_token',{...credentials,redirect_uri:FB_CALLBACK,code:u.searchParams.get('code')});if(!short.access_token)throw Error('FB_TOKEN_INVALID');const long=await fbGet('/oauth/access_token',{...credentials,grant_type:'fb_exchange_token',fb_exchange_token:short.access_token});if(!long.access_token||!Number.isFinite(long.expires_in)||long.expires_in<=0)throw Error('FB_TOKEN_INVALID');const profile=await fbGet('/me',{fields:'id'},long.access_token);if(profile.id!==e.FB_USER_ID)throw Error('FB_ACCOUNT_MISMATCH');const perms=await fbGet('/me/permissions',{},long.access_token);if(!FB_SCOPE.every(x=>perms.data?.some(y=>y.permission===x&&y.status==='granted')))throw Error('FB_SCOPE_MISSING');await this.storage.put('token',{access:long.access_token,expires:Date.now()+long.expires_in*1000});return json({connected:true});}
 if(p==='/sync'){const t=await this.storage.get('token');if(!t||t.expires<=Date.now())return json({error:'FB_RECONNECT'},409);return json(await fbPersonalAnalytics(t.access,e.FB_USER_ID));}
 if(p==='/disconnect'){await this.storage.delete('token');await this.storage.delete('pending');return json({disconnected:true});}return json({error:'FB_NOT_FOUND'},404);
 }}

const existingWorker={async fetch(req,e){const u=new URL(req.url),path=u.pathname,origin=req.headers.get('Origin');const headers={'Access-Control-Allow-Origin':ORIGIN,'Vary':'Origin','Cache-Control':'no-store','Content-Type':'application/json','X-Content-Type-Options':'nosniff'};const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers});const vault=()=>e.TIKTOK_VAULT.get(e.TIKTOK_VAULT.idFromName('workspace-owner'));
 if(path.startsWith('/api/facebook-personal/')){
 const action=path.split('/').pop(),fb=()=>e.FACEBOOK_VAULT.get(e.FACEBOOK_VAULT.idFromName('workspace-owner'));
 if(action==='callback'&&req.method==='GET'){let status=502,code='FB_WORKER_FAILURE';try{const r=await fb().fetch('https://internal/callback'+u.search);status=r.status;const d=await r.json();code=/^FB_[A-Z_]+$/.test(d.error||'')?d.error:'FB_WORKER_FAILURE'}catch{}return new Response(status===200?'Facebook connected. Return to MIN Workspace and click Sync.':'Facebook connection failed: '+code,{status,headers:{'Content-Type':'text/plain','Cache-Control':'no-store','Referrer-Policy':'no-referrer'}})}
 if(origin!==ORIGIN)return reply(403,{error:'Origin không được phép'});if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type'}});if(req.method!=='POST')return reply(405,{error:'Chỉ POST'});if(!await auth((req.headers.get('Authorization')||'').replace(/^Bearer /,''),e.WORKSPACE_TOKEN))return reply(401,{error:'Mã truy cập không hợp lệ'});if(!['start','start-posts','sync','disconnect'].includes(action))return reply(404,{error:'Không tìm thấy API'});if(!e.FACEBOOK_VAULT||!e.SOCIAL_RATE_LIMITER)return reply(503,{error:'Chưa cấu hình Facebook Worker'});try{if(!(await e.SOCIAL_RATE_LIMITER.limit({key:'facebook-personal'})).success)return reply(429,{error:'Quá giới hạn yêu cầu'});const r=await fb().fetch('https://internal/'+action,{method:'POST'});return reply(r.status,await r.json())}catch{return reply(502,{error:'FB_WORKER_FAILURE'})}
 }
 if(path==='/api/tiktok/callback'&&req.method==='GET'){
 const safeHeaders={'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
 const finish=(status,code)=>new Response(status===200?'TikTok connected. Return to MIN Workspace and click Sync.':'TikTok connection failed. Diagnostic V2.3.4: '+code+'. Return to MIN Workspace and reconnect.',{status,headers:safeHeaders});
 if(!e.TIKTOK_VAULT)return finish(503,'WORKER_FAILURE');
 try{const r=await vault().fetch('https://internal/callback'+u.search);if(r.ok)return finish(200,'OK');const d=await r.json();return finish(r.status,callbackCodes.has(d.diagnostic)?d.diagnostic:'VAULT_FAILURE')}catch{return finish(502,'WORKER_FAILURE')}
 }

 if(!['/api/tiktok/start','/api/tiktok/disconnect','/api/tiktok/sync'].includes(path))return legacyWorker.fetch(req,e);
 if(origin!==ORIGIN)return reply(403,{error:'Origin không được phép'});if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type'}});if(req.method!=='POST')return reply(405,{error:'Chỉ POST'});if(!await auth((req.headers.get('Authorization')||'').replace(/^Bearer /,''),e.WORKSPACE_TOKEN))return reply(401,{error:'Mã truy cập không hợp lệ'});if(!e.TIKTOK_VAULT||!e.SOCIAL_RATE_LIMITER)return reply(503,{error:'Chưa cấu hình TikTok Worker'});try{if(!(await e.SOCIAL_RATE_LIMITER.limit({key:'tiktok'})).success)return reply(429,{error:'Quá giới hạn yêu cầu'});const r=await vault().fetch('https://internal/'+path.split('/').pop(),{method:'POST'});return reply(r.status,await r.json())}catch{return reply(502,{error:'TikTok Worker: không đọc được dữ liệu'})}
 }};

// V2.4.1: authenticated cloud snapshots. No platform credentials stored in D1.
const CLOUD_PROVIDERS=['tiktok','facebook-personal','facebook','threads','instagram','youtube'];
const CLOUD_CRON='0,2,4,6,8,10,15,17,19,21,23,25 0,5,14 * * *';
function cloudLink(value){try{const u=new URL(value);if(u.protocol!=='https:')return '';for(const k of [...u.searchParams.keys()])if(/token|secret|password|auth|code|key/i.test(k))u.searchParams.delete(k);return u.href.slice(0,2000)}catch{return ''}}
function cloudSnapshot(d,p){if(d?.provider!==p||!Array.isArray(d.posts)||!/^\d{4}-\d{2}-\d{2}$/.test(d.asOf))throw Error('INVALID_SNAPSHOT');const posts=d.posts.map(x=>({id:String(x.id).slice(0,128),date:String(x.date),title:String(x.title||'').slice(0,3000),url:cloudLink(x.url),views:number(x.views),likes:number(x.likes),comments:number(x.comments),shares:number(x.shares),...(p==='instagram'?{reach:number(x.reach),mediaType:String(x.mediaType||'').slice(0,40)}:{})}));return {provider:p,asOf:d.asOf,followers:number(d.followers),posts,complete:d.complete===true,coverageStart:String(d.coverageStart||''),...(d.syncedAt?{syncedAt:String(d.syncedAt)}:{}),...(p==='facebook-personal'?{coverageKind:d.coverageKind==='posts'?'posts':'reels'}:{}),...(d.openId?{openId:String(d.openId)}:{}),...(d.username?{username:String(d.username)}:{}),...(p==='instagram'?{reachDaily:d.reachDaily&&number(d.reachDaily.value)!==null&&Number.isFinite(Date.parse(d.reachDaily.endTime))?{value:number(d.reachDaily.value),endTime:new Date(d.reachDaily.endTime).toISOString()}:null}:{})};}
async function cloudSave(e,p,d,stamp,source){const clean=cloudSnapshot(d,p),payload=JSON.stringify(clean);if(new TextEncoder().encode(payload).length>1500000)throw Error('SNAPSHOT_TOO_LARGE');await e.SOCIAL_DB.prepare('INSERT OR IGNORE INTO social_snapshots(provider,stamp,source,followers,payload) VALUES(?,?,?,?,?)').bind(p,stamp,source,clean.followers,payload).run();}
async function cloudStatus(e,p,stamp,ok){await e.SOCIAL_DB.prepare('INSERT INTO social_status(provider,stamp,ok) VALUES(?,?,?) ON CONFLICT(provider) DO UPDATE SET stamp=excluded.stamp,ok=excluded.ok WHERE excluded.stamp>=social_status.stamp').bind(p,stamp,ok?1:0).run()}
async function cloudReadProvider(p,e){if(p==='tiktok'||p==='facebook-personal'){const ns=p==='tiktok'?e.TIKTOK_VAULT:e.FACEBOOK_VAULT;if(!ns)throw Error('VAULT_MISSING');const r=await ns.get(ns.idFromName('workspace-owner')).fetch('https://internal/sync',{method:'POST'});if(!r.ok)throw Error('VAULT_SYNC_FAILED');return r.json()}return sync(p,e)}
export async function scheduledSocial(event,e){
 if(event.cron!==CLOUD_CRON||!e.SOCIAL_DB)throw Error('CLOUD_CONFIG_MISSING');
 const dt=new Date(event.scheduledTime),minute=dt.getUTCMinutes(),retry=minute>=15,index=(retry?minute-15:minute)/2,p=CLOUD_PROVIDERS[index];
 if(!p||![0,5,14].includes(dt.getUTCHours()))throw Error('CLOUD_SCHEDULE_INVALID');
 const stamp=dt.toISOString(),slot=new Date(Date.UTC(dt.getUTCFullYear(),dt.getUTCMonth(),dt.getUTCDate(),dt.getUTCHours())).toISOString();
 if(retry){const last=await e.SOCIAL_DB.prepare('SELECT stamp,ok FROM social_status WHERE provider=?').bind(p).first();if(last?.ok===1&&last.stamp>=slot)return;}
 try{const d=await cloudReadProvider(p,e);await cloudSave(e,p,d,stamp,'scheduled');await cloudStatus(e,p,stamp,true)}catch{await cloudStatus(e,p,stamp,false);throw Error('CLOUD_SYNC_FAILED_'+p.toUpperCase().replace(/-/g,'_'))}
 finally{if(p==='youtube'&&!retry){await e.SOCIAL_DB.prepare('DELETE FROM social_snapshots WHERE stamp < ?').bind(new Date(Date.now()-90*86400000).toISOString()).run()}}
}
async function cloudApi(req,e){const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin','X-Content-Type-Options':'nosniff','Access-Control-Allow-Origin':ORIGIN};const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers});if(req.headers.get('Origin')!==ORIGIN)return reply(403,{error:'Origin không được phép'});if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type'}});if(req.method!=='POST')return reply(405,{error:'Chỉ POST'});if(!await auth((req.headers.get('Authorization')||'').replace(/^Bearer /,''),e.WORKSPACE_TOKEN))return reply(401,{error:'Mã truy cập không hợp lệ'});if(!e.SOCIAL_DB)return reply(503,{error:'Chưa cấu hình D1'});try{const snapshots=[];for(const p of CLOUD_PROVIDERS){const row=await e.SOCIAL_DB.prepare('SELECT stamp,payload FROM social_snapshots WHERE provider=? ORDER BY stamp DESC LIMIT 1').bind(p).first();const status=await e.SOCIAL_DB.prepare('SELECT stamp,ok FROM social_status WHERE provider=?').bind(p).first();const history=(await e.SOCIAL_DB.prepare('SELECT stamp,followers FROM social_snapshots WHERE provider=? ORDER BY stamp DESC LIMIT 90').bind(p).all()).results;snapshots.push({provider:p,stamp:row?.stamp||null,data:row?JSON.parse(row.payload):null,status:status||null,history:history||[]})}return reply(200,{snapshots})}catch{return reply(503,{error:'Không đọc được dữ liệu cloud'})}}
export default {async scheduled(event,e,ctx){await scheduledSocial(event,e)},async fetch(req,e,ctx){const path=new URL(req.url).pathname;if(path==='/api/social/cloud')return cloudApi(req,e);const stamp=new Date().toISOString();const r=await existingWorker.fetch(req,e);if(r.ok&&req.method==='POST'&&['/api/social','/api/tiktok/sync','/api/facebook-personal/sync'].includes(path)){let d;try{d=await r.clone().json()}catch{return r}if(!CLOUD_PROVIDERS.includes(d.provider))return r;d.syncedAt=stamp;if(e.SOCIAL_DB){const task=(async()=>{try{await cloudSave(e,d.provider,d,stamp,'manual');await cloudStatus(e,d.provider,stamp,true)}catch{}})();if(ctx?.waitUntil)ctx.waitUntil(task);else await task;}const headers=new Headers(r.headers);headers.delete('content-length');return new Response(JSON.stringify(d),{status:r.status,headers});}return r}};
