const {sb,configured,body,requireAdmin}=require('../lib/db');
const L=require('../lib/loyalty');
const tables={dish:'dishes',category:'categories',table:'cafe_tables',team:'team_members'};
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  if(!requireAdmin(req,res))return;
  if(!configured())return res.status(503).json({error:'Connect Supabase env vars first (see README). Demo mode is read-only.'});
  try{
    if(req.method==='GET'){
      const [orders,team]=await Promise.all([sb('orders?select=*,order_items(*)&order=created_at.desc&limit=200'),sb('team_members?select=*&order=id.asc')]);
      const revenue=orders.filter(o=>o.status!=='cancelled').reduce((s,o)=>s+Number(o.total||0),0);
      let loyalty=[],loyaltyError='';
      try{loyalty=(await sb('loyalty_customers?select=*&order=updated_at.desc&limit=500'))
        .map(c=>L.applyExpiry(c,L.istDate()))}
      catch(e){loyaltyError='Loyalty table not created yet — run supabase/loyalty-migration.sql in Supabase SQL Editor.'}
      return res.json({orders,team,loyalty,loyaltyError,analytics:{orders:orders.length,revenue,pending:orders.filter(o=>o.status==='pending').length}});
    }
    const {action,payload={}}=body(req);
    if(action==='save'){
      const table=tables[payload.kind]; if(!table)return res.status(400).json({error:'Unknown kind'});
      const data={...payload.data}; const id=data.id; delete data.id; delete data.created_at; delete data.updated_at;
      if(payload.kind==='dish')data.updated_at=new Date().toISOString();
      const rows=id?await sb(`${table}?id=eq.${id}`,{method:'PATCH',body:JSON.stringify(data)}):await sb(table,{method:'POST',body:JSON.stringify(data)});
      return res.json(rows[0]);
    }
    if(action==='delete'){
      const table=tables[payload.kind]; if(!table)return res.status(400).json({error:'Unknown kind'});
      await sb(`${table}?id=eq.${Number(payload.id)}`,{method:'DELETE',headers:{Prefer:'return=minimal'}});
      return res.json({ok:true});
    }
    if(action==='orderStatus'){
      const rows=await sb(`orders?id=eq.${Number(payload.id)}`,{method:'PATCH',body:JSON.stringify({status:payload.status,updated_at:new Date().toISOString()})});
      return res.json(rows[0]);
    }
    if(action==='loyaltySettings'){
      const cap=Math.round(Number(payload.data.loyalty_cap));
      if(!Number.isFinite(cap)||cap<1||cap>10000)return res.status(400).json({error:'Free dish cap must be between ₹1 and ₹10,000'});
      const data={loyalty_free_dish_id:payload.data.loyalty_free_dish_id?Number(payload.data.loyalty_free_dish_id):null,
        loyalty_cap:cap};
      try{const rows=await sb('settings?id=eq.1',{method:'PATCH',body:JSON.stringify(data)});return res.json(rows[0])}
      catch(e){return res.status(400).json({error:'Run supabase/loyalty-migration.sql in Supabase first, then save loyalty settings.'})}
    }
    if(action==='loyaltyDelete'){
      const phone=L.normalizePhone(payload.phone); if(!phone)return res.status(400).json({error:'Invalid phone'});
      await sb(`loyalty_customers?phone=eq.${phone}`,{method:'DELETE',headers:{Prefer:'return=minimal'}});
      return res.json({ok:true});
    }
    if(action==='loyaltyDemoReset'){
      const today=L.istDate();
      const rows=Object.keys(L.DEMO_PHONES).map(ph=>{const s=L.demoState(ph,today);
        return {phone:s.phone,customer_name:s.customer_name,customer_email:s.customer_email||'',visits:s.visits,total_visits:s.total_visits,
          cycle_started_on:s.cycle_started_on,last_visit_on:s.last_visit_on,
          mid_reward_available:s.mid_reward_available,mid_reward_used:false,
          free_reward_available:s.free_reward_available,updated_at:new Date().toISOString()}});
      try{await sb('loyalty_customers?on_conflict=phone',{method:'POST',
        headers:{Prefer:'return=representation,resolution=merge-duplicates'},body:JSON.stringify(rows)})}
      catch(e){await sb('loyalty_customers?on_conflict=phone',{method:'POST',
        headers:{Prefer:'return=representation,resolution=merge-duplicates'},
        body:JSON.stringify(rows.map(({customer_email,...r})=>r))})}
      return res.json({ok:true,demo:rows.map(r=>r.phone)});
    }
    if(action==='settings'){
      const rows=await sb('settings?id=eq.1',{method:'PATCH',body:JSON.stringify(payload.data)});
      return res.json(rows[0]);
    }
    res.status(400).json({error:'Unknown action'});
  }catch(e){res.status(500).json({error:e.message})}
};
