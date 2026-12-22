const ORIGIN='https://yunaduong2022-prog.github.io';
const MAX_BODY=350000, MAX_PROMPT=75000, MAX_OUTPUT=4500;
const hex=/^[a-f0-9]{64}$/i;
const enc=new TextEncoder();
async function matches(a,b){
  if(typeof a!=='string'||typeof b!=='string'||!hex.test(a)||!hex.test(b))return false;
  const [x,y]=await Promise.all([a,b].map(v=>crypto.subtle.digest('SHA-256',enc.encode(v))));
  const xx=new Uint8Array(x), yy=new Uint8Array(y);let diff=0;for(let i=0;i<xx.length;i++)diff|=xx[i]^yy[i];return diff===0;
}
async function readBody(req){
 const size=req.headers.get('Content-Length');if(size&&(!/^\d+$/.test(size)||Number(size)>MAX_BODY))throw new Error('too_large');
 if(!req.body)throw new Error('invalid');const reader=req.body.getReader();let total=0;const chunks=[];while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX_BODY){await reader.cancel();throw new Error('too_large')}chunks.push(value)}
 const bytes=new Uint8Array(total);let n=0;for(const c of chunks){bytes.set(c,n);n+=c.length}return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
export default {async fetch(req,env){
 const origin=req.headers.get('Origin');const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Origin'};
 if(origin===ORIGIN)headers['Access-Control-Allow-Origin']=ORIGIN;
 const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers});
 const path=new URL(req.url).pathname;
 if(origin!==ORIGIN)return reply(403,{error:'Origin không được phép.'});
 if(!['/api/check','/api/ai'].includes(path))return reply(404,{error:'Không tìm thấy API.'});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Max-Age':'600'}});
 if(req.method!=='POST')return reply(405,{error:'Chỉ hỗ trợ POST.'});
 if(!env.OPENAI_API_KEY||!hex.test(env.WORKSPACE_TOKEN||'')||!env.AI_RATE_LIMITER||!env.OPENAI_MODEL)return reply(503,{error:'Worker chưa được cấu hình đầy đủ.'});
 const auth=req.headers.get('Authorization')||'';
 if(!auth.startsWith('Bearer ')||!(await matches(auth.slice(7),env.WORKSPACE_TOKEN)))return reply(401,{error:'Mã truy cập Workspace không hợp lệ.'});
 if(path==='/api/check')return reply(200,{ok:true,model:env.OPENAI_MODEL});
 if((req.headers.get('Content-Type')||'').split(';')[0].trim().toLowerCase()!=='application/json')return reply(415,{error:'Chỉ nhận JSON.'});
 let body;try{body=await readBody(req)}catch(e){return reply(e.message==='too_large'?413:400,{error:'Yêu cầu quá lớn hoặc JSON không hợp lệ.'})}
 if(!body||typeof body.prompt!=='string'||!body.prompt.trim()||body.prompt.length>MAX_PROMPT)return reply(400,{error:'Prompt không hợp lệ hoặc quá dài.'});
 try{const limit=await env.AI_RATE_LIMITER.limit({key:'workspace-ai'});if(!limit.success)return reply(429,{error:'Đã đạt giới hạn yêu cầu. Thử lại sau một phút.'})}catch{return reply(503,{error:'Bộ giới hạn yêu cầu chưa sẵn sàng.'})}
 try{
 const r=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:'Bearer '+env.OPENAI_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({model:env.OPENAI_MODEL,input:body.prompt,store:false,max_output_tokens:MAX_OUTPUT}),redirect:'error',signal:AbortSignal.timeout(110000)});
 if(!r.ok){const messages={401:'API key OpenAI không hợp lệ.',403:'API key không có quyền với model.',404:'Model chưa khả dụng. Kiểm tra OPENAI_MODEL.',429:'OpenAI hết hạn mức hoặc giới hạn tốc độ.'};return reply(502,{error:messages[r.status]||'OpenAI trả lỗi HTTP '+r.status+'.'})}
 const data=await r.json();if(data.status!=='completed')return reply(502,{error:'AI chưa hoàn tất phản hồi. Hãy thử yêu cầu ngắn hơn.'});
 const text=(data.output||[]).filter(x=>x.type==='message').flatMap(x=>x.content||[]).filter(x=>x.type==='output_text'&&typeof x.text==='string').map(x=>x.text).join('\n').trim();
 if(!text||text.length>50000)return reply(502,{error:'AI không trả văn bản hợp lệ.'});return reply(200,{text});
 }catch{return reply(502,{error:'Không kết nối được OpenAI hoặc yêu cầu quá thời gian.'})}
}};
