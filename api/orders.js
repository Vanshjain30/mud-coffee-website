const {sb,configured,body,seed,verify,emailOtpConfigured}=require('../lib/db');
const L=require('../lib/loyalty');

async function loyaltySettings(){
  try{const r=await sb('settings?id=eq.1&select=*');const s=r[0]||{};
    return {free_dish_id:s.loyalty_free_dish_id||null,cap:Number(s.loyalty_cap||L.RULES.cap)};}
  catch{return {free_dish_id:null,cap:L.RULES.cap}}
}
function pickFreeDish(dishes,settings){
  if(settings.free_dish_id){const d=dishes.find(x=>x.id==settings.free_dish_id&&x.published&&!x.sold_out);if(d)return d}
  return dishes.find(d=>/pasta/i.test(d.category||'')&&d.published&&!d.sold_out)
      || dishes.find(d=>/mocktail/i.test(d.name||'')&&d.published&&!d.sold_out)
      || dishes.filter(d=>d.published&&!d.sold_out).sort((a,b)=>a.price-b.price)[0];
}

module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  if(req.method==='GET'){
    const token=(req.query&&req.query.token)||''; if(!token)return res.status(400).json({error:'token required'});
    if(!configured())return res.json({id:0,status:'pending',total:0,demo:true});
    const rows=await sb(`orders?tracking_token=eq.${encodeURIComponent(token)}&select=*,order_items(*)`);
    if(!rows.length)return res.status(404).json({error:'Order not found'});
    return res.json(rows[0]);
  }
  if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'});
  const {items,table_name,table_token,customer_name,customer_phone,customer_email,loyalty_redeem,order_type,pickup_time,payment_status,payment_method,otp_verified,verification_token}=body(req);
  if(!Array.isArray(items)||!items.length)return res.status(400).json({error:'Cart is empty'});
  const phone=L.normalizePhone(customer_phone);
  const email=L.normalizeEmail(customer_email);
  const name=String(customer_name||'').trim().slice(0,80);
  const redeem=['mid','free'].includes(loyalty_redeem)?loyalty_redeem:'';
  const isTakeaway=order_type==='takeaway';
  if(!name)return res.status(400).json({error:'Enter your name'});
  if(!phone)return res.status(400).json({error:'Enter a valid 10-digit mobile number'});
  if(!email)return res.status(400).json({error:'Enter a valid email address'});
  // Email OTP: when real Supabase email OTP is configured, require the signed
  // verification token issued by /api/email-otp after Supabase verified the
  // code (bound to this name+phone+email). Only in unconfigured demo mode is
  // the client flag accepted (labelled demo trust limitation in README).
  if(emailOtpConfigured()){
    const v=verify(verification_token||'');
    if(!v||v.kind!=='email_otp'||v.email!==email||v.phone!==phone||v.name!==name)
      return res.status(400).json({error:'Verify your email OTP to order'});
  }else if(otp_verified!==true){
    return res.status(400).json({error:'Verify your email OTP to order'});
  }
  if(!isTakeaway&&!String(table_name||'').trim())return res.status(400).json({error:'Select your table first'});
  if(isTakeaway&&payment_status!=='paid_demo')return res.status(400).json({error:'Takeaway is online payment only'});
  if(isTakeaway){
    const pt=pickup_time?new Date(pickup_time).getTime():NaN;
    if(!Number.isFinite(pt)||pt<Date.now()-10*60000||pt>Date.now()+24*3600000)
      return res.status(400).json({error:'Choose a valid pickup time'});
  }
  const freeLines=items.filter(i=>i.loyalty_free).length;
  if(freeLines>1)return res.status(400).json({error:'Only one free dish per order'});
  if(freeLines&&redeem!=='free')return res.status(400).json({error:'Free dish needs the loyalty free-dish reward'});
  if(redeem==='free'&&!freeLines)return res.status(400).json({error:'Add your free dish to the cart first'});
  let pickupCode=isTakeaway?'MC-'+Math.floor(1000+Math.random()*9000):'';
  const today=L.istDate();
  // When loyalty cannot be server-verified (demo mode / migration not run),
  // only seeded demo numbers may redeem, so a forged request cannot take a
  // free dish or discount from a live café before the SQL is run.
  const fallbackRedeemError=()=>{
    if(!redeem)return '';
    const ds=L.demoState(phone,today);
    if(!ds)return 'Loyalty rewards need the one-time Supabase setup (README) — remove the reward or run the SQL first';
    try{L.applyOrder(ds,{today,subtotal:9999,redeem});return ''}catch(e){return e.message}
  };

  if(!configured()){
    {const fe=fallbackRedeemError();if(fe)return res.status(400).json({error:fe})}
    const demoFree=pickFreeDish(seed.dishes,{free_dish_id:null,cap:L.RULES.cap});
    let subtotal=0;const lines=[];
    for(const i of items){const d=seed.dishes.find(x=>x.id==i.dish_id);
      if(!d||d.sold_out||d.published===false)return res.status(400).json({error:'A dish is unavailable'});
      if(i.loyalty_free&&demoFree&&d.id!=demoFree.id)return res.status(400).json({error:`Free dish is ${demoFree.name} (owner's choice)`});
      const qty=i.loyalty_free?1:Math.max(1,Math.min(20,Math.floor(Number(i.qty)||1)));
      const price=i.loyalty_free?L.freeLinePrice(d.price):d.price;
      subtotal+=Number(d.price)*qty;
      lines.push({dish_id:i.dish_id,dish_name:d.name,price,qty,loyalty_free:!!i.loyalty_free})}
    const discount=redeem==='mid'?L.midDiscount(subtotal):0;
    const total=Math.max(0,lines.reduce((s,l)=>s+l.price*l.qty,0)-discount);
    return res.json({id:1,status:'pending',total,subtotal,loyalty_discount:discount,
      order_type:isTakeaway?'takeaway':'dine_in',pickup_code:pickupCode,
      pickup_time:isTakeaway?pickup_time:null,payment_status:isTakeaway?'paid_demo':'',
      customer_name:name,customer_phone:phone,customer_email:email,table_name:table_name||'',
      tracking_token:'demo',demo:true,loyalty:null,loyalty_fallback:true});
  }
  try{
    const ids=[...new Set(items.map(i=>Number(i.dish_id)).filter(Boolean))];
    const dishes=await sb(`dishes?id=in.(${ids.join(',')})&select=*`);
    const settings=await loyaltySettings();
    const allDishes=redeem==='free'
      ? await sb('dishes?select=*&order=sort.asc,id.asc') : dishes;
    const freeDish=pickFreeDish(allDishes,settings);

    let loyaltyState=null,loyaltyDb=false;
    if(phone){
      try{
        const rows=await sb(`loyalty_customers?phone=eq.${phone}&select=*`);
        loyaltyState=rows[0]||L.freshState(phone,today);
        loyaltyDb=true;
      }catch{loyaltyDb=false}
    }
    if(redeem&&!loyaltyDb){const fe=fallbackRedeemError();if(fe)return res.status(400).json({error:fe})}

    let subtotal=0;
    const lines=items.map(i=>{
      const d=dishes.find(x=>x.id==i.dish_id);
      if(!d||d.sold_out||!d.published)throw new Error('A dish is unavailable');
      const portion=[d.serves&&`Serves ${d.serves}`,d.portion_size,d.pieces].filter(Boolean).join(' · ');
      if(i.loyalty_free){
        if(freeDish&&d.id!=freeDish.id)throw new Error(`Free dish is ${freeDish.name} (owner's choice)`);
        subtotal+=Number(d.price);
        return {dish_id:d.id,dish_name:`${d.name} (Loyalty free)`,price:L.freeLinePrice(d.price,settings.cap),qty:1,portion};
      }
      const qty=Math.max(1,Math.min(20,Math.floor(Number(i.qty)||1)));subtotal+=Number(d.price)*qty;
      return {dish_id:d.id,dish_name:d.name,price:d.price,qty,portion};
    });

    let loyaltyResult=null;
    if(phone&&loyaltyDb){
      loyaltyResult=L.applyOrder(loyaltyState,{today,subtotal,redeem,name,email});
    }
    const discount=redeem==='mid'?L.midDiscount(subtotal):0;
    const total=Math.max(0,lines.reduce((s,l)=>s+Number(l.price)*l.qty,0)-discount);
    const note=redeem==='free'?`Loyalty free dish redeemed (cap ₹${settings.cap})`
      :redeem==='mid'?`Loyalty mid reward: 10% off (-₹${discount})`
      :loyaltyResult&&loyaltyResult.visit_counted?`Loyalty visit ${loyaltyResult.state.visits} of ${L.RULES.visitsNeeded}`
      :phone?'Loyalty: visit not counted'+(loyaltyResult&&loyaltyResult.reason?` (${loyaltyResult.reason})`:''):'';

    if(isTakeaway){ // best-effort: avoid a pickup code already in use today
      for(let attempt=0;attempt<5;attempt++){
        try{const clash=await sb(`orders?pickup_code=eq.${pickupCode}&status=in.(pending,accepted,preparing,ready)&select=id`);
          if(!clash.length)break;pickupCode='MC-'+Math.floor(1000+Math.random()*9000);
        }catch{break}
      }
    }
    let order;
    const base={table_name:table_name||'',table_token:table_token||'',customer_name:name,total,status:'pending'};
    const full={...base,customer_phone:phone,customer_email:email,loyalty_discount:discount,loyalty_note:note,
      order_type:isTakeaway?'takeaway':'dine_in',pickup_code:pickupCode,
      pickup_time:isTakeaway&&pickup_time?pickup_time:null,
      payment_status:isTakeaway?'paid_demo':''};
    try{
      [order]=await sb('orders',{method:'POST',body:JSON.stringify(full)});
    }catch(e){
      // Older DB without newest columns: degrade stepwise, order still places.
      try{const {customer_email:_drop,...noEmail}=full;[order]=await sb('orders',{method:'POST',body:JSON.stringify(noEmail)})}
      catch(e2){try{[order]=await sb('orders',{method:'POST',body:JSON.stringify({...base,customer_phone:phone,loyalty_discount:discount,loyalty_note:note})})}
      catch(e3){[order]=await sb('orders',{method:'POST',body:JSON.stringify(base)})}}
    }
    order={...full,...order,pickup_code:order.pickup_code||pickupCode,
      order_type:order.order_type||full.order_type,pickup_time:order.pickup_time||full.pickup_time,
      payment_status:order.payment_status||full.payment_status};
    await sb('order_items',{method:'POST',body:JSON.stringify(lines.map(l=>({order_id:order.id,...l})))});
    if(phone&&loyaltyDb&&loyaltyResult){
      const s=loyaltyResult.state;
      const row={phone:s.phone,customer_name:s.customer_name||name,customer_email:s.customer_email||email,visits:s.visits,
        total_visits:s.total_visits||0,cycle_started_on:s.cycle_started_on,last_visit_on:s.last_visit_on,
        mid_reward_available:!!s.mid_reward_available,mid_reward_used:!!s.mid_reward_used,
        free_reward_available:!!s.free_reward_available,last_order_at:new Date().toISOString(),
        updated_at:new Date().toISOString()};
      await sb('loyalty_customers?on_conflict=phone',{method:'POST',
        headers:{Prefer:'return=representation,resolution=merge-duplicates'},body:JSON.stringify(row)})
        .catch(async()=>{ // DB without customer_email column yet (migration not re-run)
          const {customer_email:_drop,...oldRow}=row;
          await sb('loyalty_customers?on_conflict=phone',{method:'POST',
            headers:{Prefer:'return=representation,resolution=merge-duplicates'},body:JSON.stringify(oldRow)}).catch(()=>{});
        });
    }
    res.json({...order,subtotal,loyalty_discount:discount,loyalty_note:note,
      loyalty:loyaltyResult?{...L.statusOf(loyaltyResult.state,today),
        visit_counted:loyaltyResult.visit_counted,reason:loyaltyResult.reason,redeemed:loyaltyResult.redeemed}:null,
      loyalty_fallback:!!phone&&!loyaltyDb});
  }catch(e){res.status(400).json({error:e.message})}
};
