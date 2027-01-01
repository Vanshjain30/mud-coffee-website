const crypto=require('crypto');
const seed=require('./seed');
const URL_=(process.env.SUPABASE_URL||'').replace(/\/$/,'');
const KEY=process.env.SUPABASE_SERVICE_ROLE_KEY||'';
const ANON_KEY=process.env.SUPABASE_ANON_KEY||'';
const configured=()=>Boolean(URL_&&KEY);
// Real email OTP needs the anon key too (kept server-side in Vercel env,
// never sent to the browser). Without it the site uses labelled demo OTP.
const emailOtpConfigured=()=>Boolean(URL_&&ANON_KEY);
async function sb(path,opts={}){
  const r=await fetch(`${URL_}/rest/v1/${path}`,{...opts,headers:{apikey:KEY,Authorization:`Bearer ${KEY}`,'Content-Type':'application/json',Prefer:'return=representation',...(opts.headers||{})}});
  const text=await r.text(); let data; try{data=text?JSON.parse(text):null}catch{data=text}
  if(!r.ok) throw new Error(`Supabase ${r.status}: ${typeof data==='string'?data:JSON.stringify(data)}`);
  return data;
}
const sha=s=>crypto.createHash('sha256').update(String(s)).digest('hex');
function sign(payload){
  const secret=process.env.ADMIN_SESSION_SECRET||'change-me-in-vercel';
  const body=Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig=crypto.createHmac('sha256',secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}
function verify(token){
  if(!token||!token.includes('.'))return null;
  const [body,sig]=token.split('.');
  const secret=process.env.ADMIN_SESSION_SECRET||'change-me-in-vercel';
  const expected=crypto.createHmac('sha256',secret).update(body).digest('base64url');
  if(sig.length!==expected.length||!crypto.timingSafeEqual(Buffer.from(sig),Buffer.from(expected)))return null;
  try{const p=JSON.parse(Buffer.from(body,'base64url').toString()); return p.exp>Date.now()?p:null}catch{return null}
}
function requireAdmin(req,res){
  const token=(req.headers.authorization||'').replace(/^Bearer\s+/i,'');
  if(!verify(token)){res.status(401).json({error:'Admin login required'});return false}
  return true;
}
function body(req){return typeof req.body==='string'?JSON.parse(req.body||'{}'):(req.body||{})}
module.exports={sb,configured,emailOtpConfigured,seed,sha,sign,verify,requireAdmin,body,SUPABASE_URL:URL_,SERVICE_KEY:KEY,ANON_KEY};
