const {sb,configured,body,seed}=require('../lib/db');
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  if(req.method==='GET'){
    const token=req.query.token; if(!token)return res.status(400).json({error:'token required'});
    if(!configured())return res.json({id:0,status:'pending',total:0,demo:true});
    const rows=await sb(`orders?tracking_token=eq.${encodeURIComponent(token)}&select=*,order_items(*)`);
    if(!rows.length)return res.status(404).json({error:'Order not found'});
    return res.json(rows[0]);
  }
  if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'});
  const {items,table_name,table_token,customer_name}=body(req);
  if(!Array.isArray(items)||!items.length)return res.status(400).json({error:'Cart is empty'});
  if(!configured()){
    const total=items.reduce((s,i)=>{const d=seed.dishes.find(x=>x.id==i.dish_id);return s+(d?d.price*i.qty:0)},0);
    return res.json({id:1,status:'pending',total,tracking_token:'demo',demo:true});
  }
  try{
    const ids=items.map(i=>Number(i.dish_id)).filter(Boolean);
    const dishes=await sb(`dishes?id=in.(${ids.join(',')})&select=*`);
    let total=0; const lines=items.map(i=>{const d=dishes.find(x=>x.id==i.dish_id);if(!d||d.sold_out||!d.published)throw new Error('A dish is unavailable');const qty=Math.max(1,Math.min(20,Number(i.qty)||1));total+=Number(d.price)*qty;return{dish_id:d.id,dish_name:d.name,price:d.price,qty,portion:[d.serves&&`Serves ${d.serves}`,d.portion_size,d.pieces].filter(Boolean).join(' · ')}});
    const [order]=await sb('orders',{method:'POST',body:JSON.stringify({table_name:table_name||'',table_token:table_token||'',customer_name:customer_name||'',total,status:'pending'})});
    await sb('order_items',{method:'POST',body:JSON.stringify(lines.map(l=>({order_id:order.id,...l})))});
    res.json(order);
  }catch(e){res.status(400).json({error:e.message})}
};
