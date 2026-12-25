const {sb,configured,seed}=require('../lib/db');
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  if(!configured())return res.json({demo:true,...seed});
  try{
    const [settings,categories,dishes,tables]=await Promise.all([
      sb('settings?id=eq.1&select=*'),sb('categories?select=*&order=sort.asc,id.asc'),
      sb('dishes?select=*&order=sort.asc,id.asc'),sb('cafe_tables?select=id,name,area,seats,token&order=id.asc')]);
    res.json({demo:false,settings:settings[0]||seed.settings,categories,dishes,tables});
  }catch(e){res.status(500).json({error:e.message})}
};
