const {configured,body,requireAdmin,SUPABASE_URL,SERVICE_KEY}=require('../lib/db');
module.exports=async(req,res)=>{
  if(req.method!=='POST')return res.status(405).json({error:'POST only'});
  if(!requireAdmin(req,res))return;
  if(!configured())return res.status(503).json({error:'Connect Supabase first (see README).'});
  const {filename,contentType,dataBase64}=body(req);
  if(!filename||!dataBase64)return res.status(400).json({error:'filename and dataBase64 required'});
  const buf=Buffer.from(dataBase64,'base64');
  if(buf.length>8*1024*1024)return res.status(413).json({error:'File too large (max 8 MB). Compress GLB/photos first.'});
  const safe=filename.replace(/[^a-zA-Z0-9._-]/g,'_');
  const path=`${Date.now()}-${safe}`;
  const r=await fetch(`${SUPABASE_URL}/storage/v1/object/menu-media/${path}`,{method:'POST',headers:{apikey:SERVICE_KEY,Authorization:`Bearer ${SERVICE_KEY}`,'Content-Type':contentType||'application/octet-stream','x-upsert':'true'},body:buf});
  if(!r.ok)return res.status(500).json({error:await r.text()});
  res.json({url:`${SUPABASE_URL}/storage/v1/object/public/menu-media/${path}`});
};
