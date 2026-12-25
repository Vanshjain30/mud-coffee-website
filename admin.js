const {sb,configured,body,requireAdmin}=require('../lib/db');
const tables={dish:'dishes',category:'categories',table:'cafe_tables',team:'team_members'};
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  if(!requireAdmin(req,res))return;
  if(!configured())return res.status(503).json({error:'Connect Supabase env vars first (see README). Demo mode is read-only.'});
  try{
    if(req.method==='GET'){
      const [orders,team]=await Promise.all([sb('orders?select=*,order_items(*)&order=created_at.desc&limit=200'),sb('team_members?select=*&order=id.asc')]);
      const revenue=orders.filter(o=>o.status!=='cancelled').reduce((s,o)=>s+Number(o.total||0),0);
      return res.json({orders,team,analytics:{orders:orders.length,revenue,pending:orders.filter(o=>o.status==='pending').length}});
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
    if(action==='settings'){
      const rows=await sb('settings?id=eq.1',{method:'PATCH',body:JSON.stringify(payload.data)});
      return res.json(rows[0]);
    }
    res.status(400).json({error:'Unknown action'});
  }catch(e){res.status(500).json({error:e.message})}
};
