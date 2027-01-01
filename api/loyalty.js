const {sb,configured,body}=require('../lib/db');
const L=require('../lib/loyalty');
// POST {phone} -> loyalty status. Phone is the loyalty key; identity is
// verified by email OTP at order time (/api/email-otp).
// If the loyalty table is not created yet, returns {available:false} so the
// frontend falls back to on-device demo storage until the owner runs the SQL.
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'});
  const phone=L.normalizePhone(body(req).phone);
  if(!phone)return res.status(400).json({error:'Enter a valid 10-digit phone number'});
  const today=L.istDate();
  if(!configured())return res.json({available:false,demo:true,phone});
  try{
    const rows=await sb(`loyalty_customers?phone=eq.${phone}&select=*`);
    let state=rows[0]||L.freshState(phone,today);
    const settingsRows=await sb('settings?id=eq.1&select=*').catch(()=>[]);
    const st=settingsRows[0]||{};
    return res.json({available:true,...L.statusOf(state,today),
      free_dish_id:st.loyalty_free_dish_id||null,cap:Number(st.loyalty_cap||L.RULES.cap)});
  }catch(e){
    // Table/columns not created yet -> graceful demo fallback on the phone.
    return res.json({available:false,phone,needs_sql:true});
  }
};
