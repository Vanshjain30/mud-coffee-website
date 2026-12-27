const {configured,body,requireAdmin,SUPABASE_URL,SERVICE_KEY}=require('../lib/db');
module.exports=async(req,res)=>{
  if(req.method!=='POST')return res.status(405).json({error:'POST only'});
  if(!requireAdmin(req,res))return;
  if(!configured())return res.status(503).json({error:'Connect Supabase first.'});
  const {filename}=body(req);
  if(!filename)return res.status(400).json({error:'filename required'});
  const safe=filename.replace(/[^a-zA-Z0-9._-]/g,'_');
  const path=`${Date.now()}-${safe}`;
  const r=await fetch(`${SUPABASE_URL}/storage/v1/object/upload/sign/menu-media/${path}`,{method:'POST',headers:{apikey:SERVICE_KEY,Authorization:`Bearer ${SERVICE_KEY}`,'Content-Type':'application/json'},body:JSON.stringify({})});
  if(!r.ok)return res.status(500).json({error:await r.text()});
  const d=await r.json();
  res.json({uploadUrl:`${SUPABASE_URL}/storage/v1${d.url}`,publicUrl:`${SUPABASE_URL}/storage/v1/object/public/menu-media/${path}`});
};
