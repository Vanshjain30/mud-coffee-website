const {sha,sign,body}=require('../lib/db');
// Simple in-memory lockout per warm serverless instance (best-effort).
const attempts=new Map();
module.exports=async(req,res)=>{
  if(req.method!=='POST')return res.status(405).json({error:'POST only'});
  const ip=req.headers['x-forwarded-for']||'unknown';
  const now=Date.now(); const rec=attempts.get(ip)||{n:0,until:0};
  if(rec.until>now)return res.status(429).json({error:'Too many tries. Wait 5 minutes.'});
  const {password}=body(req);
  const expected=(process.env.ADMIN_PASSWORD_HASH||'').toLowerCase();
  if(!expected)return res.status(503).json({error:'Set ADMIN_PASSWORD_HASH in Vercel env vars (see README).'});
  if(sha(password||'')!==expected){
    rec.n++; if(rec.n>=5){rec.until=now+5*60*1000;rec.n=0} attempts.set(ip,rec);
    return res.status(401).json({error:'Wrong password. Please try again.'});
  }
  attempts.delete(ip);
  res.json({token:sign({role:'admin',exp:now+30*24*3600*1000})});
};
