/* Mud Coffee Games v3 SYNC — real multi-phone rooms over MQTT-over-WebSocket.
   Loaded ONLY when Friends/Table tab is opened (menu + solo stay light/offline).
   Host-authoritative: host phone owns game state, guests send actions.
   Demo broker = public, no signup/payment. Anyone with room code can join/read,
   so never send secrets. Production step: Supabase Realtime + RLS (see README). */
(function(){
'use strict';
const G=window.MudGames, esc=G._esc, VIZ=G._viz, $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const rnd=n=>Math.floor(Math.random()*n), pick=a=>a[rnd(a.length)], shuffle=a=>a.sort(()=>Math.random()-.5);
const BROKERS=(window.MUD_BROKERS&&window.MUD_BROKERS.length)?window.MUD_BROKERS:['wss://broker.emqx.io:8084/mqtt','wss://mqtt.eclipseprojects.io/mqtt','wss://broker.hivemq.com:8884/mqtt','wss://test.mosquitto.org:8081/mqtt'];
const PREFIX='mudcoffee/games/v2/';
let me={id:localStorage.getItem('mudPlayerId')||'',name:localStorage.getItem('mudPlayerName')||'',table:localStorage.getItem('mudPlayerTable')||''};
if(!me.id){me.id='p'+Math.random().toString(36).slice(2,10);localStorage.setItem('mudPlayerId',me.id)}
let client=null,brokerIdx=0,connected=false,connecting=false;
let room='',isHost=false,joined=false,hostOnline=true,state=null,HS=null,priv={},lastSeq=-1;
let leftGame=false,penAim={x:82,y:18},seenActions=new Set(),fruitLocal=null,drawRoundKey='',statusMsg='',subscribedRoom='',connectCbs=[],willRoom='';
function stopFruit(){if(fruitLocal){if(fruitLocal.tick)clearInterval(fruitLocal.tick);if(fruitLocal.raf)cancelAnimationFrame(fruitLocal.raf);fruitLocal=null}}
const topic=()=>PREFIX+room;
const mode=()=>G.getMode();
function saveMe(){localStorage.setItem('mudPlayerName',me.name);localStorage.setItem('mudPlayerTable',me.table)}
function inviteLink(){return location.origin+location.pathname+'#play='+room+'&mode='+(state?state.mode:mode())}
function entities(st){st=st||state;if(!st)return[];
 let ents;
 if(st.mode==='friends')ents=st.players.map(p=>({key:p.id,label:p.name,members:[p.id]}));
 else{const map={};st.players.forEach(p=>{const t=p.table||'Table ?';(map[t]=map[t]||{key:t,label:t,members:[]}).members.push(p.id)});
  ents=Object.values(map)}
 // Mid-game joiners spectate: game entity order is frozen at start so turn/score indexes never shift.
 if(st.g&&Array.isArray(st.g.entKeys)&&st.g.entKeys.length){
  const snap=st.g.entKeys.map(k=>ents.find(e=>e.key===k)).filter(Boolean);
  if(snap.length)return snap}
 return ents}
function myEntity(st){return entities(st).findIndex(e=>e.members.includes(me.id))}
function entLabel(st,i){const e=entities(st)[i];return e?e.label:'—'}

/* ---------------- MQTT transport ---------------- */
function subscribeRoom(){
 if(!client||!connected)return;
 if(willRoom&&willRoom!==room){ // last-will topic is fixed at connect: reconnect so offline presence fires in the new room
  try{client.end(true)}catch(e){}client=null;connected=false;subscribedRoom='';connect();return}
 if(subscribedRoom===room)return;
 if(subscribedRoom)client.unsubscribe([PREFIX+subscribedRoom+'/state',PREFIX+subscribedRoom+'/action',PREFIX+subscribedRoom+'/presence/+',PREFIX+subscribedRoom+'/private/'+me.id]);
 subscribedRoom=room;
 client.subscribe([topic()+'/state',topic()+'/action',topic()+'/presence/+',topic()+'/private/'+me.id],{qos:1});
 publishPresence(true);
 if(isHost)broadcast();else sendAction({type:'join',name:me.name,table:me.table});
}
function connect(cb){
 if(cb)connectCbs.push(cb);
 if(client&&connected){subscribeRoom();connectCbs.splice(0).forEach(f=>f());return}
 if(connecting)return;connecting=true;statusMsg='📡 Connecting…';renderHub();
 const willPayload=JSON.stringify({id:me.id,online:false,ts:Date.now()});
 willRoom=room;client=mqtt.connect(BROKERS[brokerIdx],{clientId:'mud-'+me.id+'-'+Math.random().toString(36).slice(2,7),
  clean:true,connectTimeout:12000,reconnectPeriod:2500,keepalive:30,
  will:{topic:topic()+'/presence/'+me.id,payload:willPayload,qos:1,retain:true}});
 let opened=false;
 client.on('connect',()=>{opened=true;connected=true;connecting=false;statusMsg='🟢 Connected';
  subscribedRoom='';subscribeRoom();
  render();connectCbs.splice(0).forEach(f=>f())});
 client.on('reconnect',()=>{connected=false;statusMsg='🟠 Reconnecting…';renderStatus()});
 client.on('offline',()=>{connected=false;statusMsg='🔴 Offline — reconnect hoga';renderStatus()});
 client.on('error',()=>{if(!opened&&brokerIdx<BROKERS.length-1){brokerIdx++;try{client.end(true)}catch(e){}client=null;connecting=false;subscribedRoom='';connect()}});
 client.on('message',(t,payload)=>{
  let msg;try{msg=JSON.parse(payload.toString())}catch(e){return}
  if(t===topic()+'/state')onState(msg);
  else if(t===topic()+'/action')onAction(msg);
  else if(t.startsWith(topic()+'/presence/'))onPresence(msg);
  else if(t===topic()+'/private/'+me.id){priv=msg;render()}
 });
}
function publishPresence(online){if(client&&connected)client.publish(topic()+'/presence/'+me.id,JSON.stringify({id:me.id,online,ts:Date.now()}),{qos:1,retain:true})}
function sendAction(a){a.playerId=me.id;a.actionId=me.id+'-'+Date.now()+'-'+rnd(99999);
 if(isHost){processAction(a);return}
 if(client&&connected)client.publish(topic()+'/action',JSON.stringify(a),{qos:1});
 else alert('Connection nahi hai — thoda ruk ke dobara try karo')}
function checkFruitFinish(){const g=HS&&HS.g;if(!g||HS.game!=='fruit'||g.winner)return false;
 const online=HS.players.filter(x=>x.online);
 if(online.length&&online.every(x=>g.finished[x.id])){
  const team={};HS.players.forEach(x=>{const k=HS.mode==='table'?(x.table||'Table ?'):x.name;team[k]=(team[k]||0)+(g.scores[x.id]||0)});
  const w=Object.entries(team).sort((x,y)=>y[1]-x[1])[0];award(g,w[0]);g.msg=w[0]+' wins Fruit Slice ('+w[1]+')';return true}
 return false}
function onPresence(msg){
 if(state&&msg.id===state.hostId){hostOnline=!!msg.online;if(!isHost)render()}
 if(isHost&&HS){const p=HS.players.find(x=>x.id===msg.id);
  if(p&&p.online!==!!msg.online){p.online=!!msg.online;checkFruitFinish();broadcast()}}
}
function publicState(){
 const s=JSON.parse(JSON.stringify(HS));
 if(s.g){delete s.g.deck;delete s.g.hands;delete s.g.word;delete s.g.answers;delete s.g.tickets;
  if(HS.g&&HS.g.hands)s.g.handCounts=HS.g.hands.map(h=>h.length)}
 s.seq=++HS.seq;s.updatedAt=Date.now();return s}
function broadcast(){if(!isHost||!HS)return;state=publicState();lastSeq=state.seq;
 if(client&&connected){client.publish(topic()+'/state',JSON.stringify(state),{qos:1,retain:true});
  // private per-player data (uno hand, tambola ticket, draw word)
  HS.players.forEach(p=>{const ei=entities(HS).findIndex(e=>e.members.includes(p.id));
   const data={};
   if(HS.g&&HS.g.hands&&HS.g.hands[ei])data.hand=HS.g.hands[ei];
   if(HS.g&&HS.g.tickets&&HS.g.tickets[ei])data.ticket=HS.g.tickets[ei];
   if(HS.g&&HS.game==='draw'&&HS.g.drawer===ei){data.word=HS.g.word;data.cat=HS.g.cat}
   if(p.id===me.id)priv=data;
   client.publish(topic()+'/private/'+p.id,JSON.stringify(data),{qos:1})})}
 else{const ei=entities(HS).findIndex(e=>e.members.includes(me.id));const data={};
  if(HS.g&&HS.g.hands&&HS.g.hands[ei])data.hand=HS.g.hands[ei];
  if(HS.g&&HS.g.tickets&&HS.g.tickets[ei])data.ticket=HS.g.tickets[ei];
  if(HS.g&&HS.game==='draw'&&HS.g.drawer===ei){data.word=HS.g.word;data.cat=HS.g.cat}
  priv=data}
 render()}
function onState(msg){
 if(msg.room!==room)return;
 if(isHost&&msg.hostId!==me.id){if(msg.seq<=lastSeq)return;isHost=false;HS=null} // newer host claim wins
 if(!isHost&&msg.seq<lastSeq)return;
 const prevGame=state&&state.game;
 state=msg;lastSeq=msg.seq;joined=state.players.some(p=>p.id===me.id);
 if(msg.hostId===me.id&&!isHost){/* host claim accepted */}
 if(state.game&&state.game!==prevGame)leftGame=false;
 render();
}
function onAction(a){if(!isHost||!HS)return;processAction(a)}
function processAction(a){
 if(!a||!a.actionId||seenActions.has(a.actionId))return;seenActions.add(a.actionId);
 if(seenActions.size>500)seenActions=new Set([...seenActions].slice(-250));
 if(a.type==='join'){
  let p=HS.players.find(x=>x.id===a.playerId);
  if(!p){HS.players.push({id:a.playerId,name:(a.name||'Friend').slice(0,24),table:(a.table||'').slice(0,24),online:true,score:0})}
  else{p.online=true;if(a.name)p.name=a.name.slice(0,24);if(a.table!==undefined)p.table=(a.table||'').slice(0,24)}
  broadcast();return}
 const p=HS.players.find(x=>x.id===a.playerId);if(!p)return;
 if(a.type==='rename'){p.name=(a.name||p.name).slice(0,24);p.table=(a.table||'').slice(0,24);broadcast();return}
 gameAction(a,p);
}

/* ---------------- Room create / join ---------------- */
function createRoom(code){
 room=(code||Array.from({length:6},()=>'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[rnd(31)]).join('')).toUpperCase();
 stopFruit();priv={};leftGame=false;isHost=true;joined=true;hostOnline=true;lastSeq=-1;seenActions=new Set();
 HS={room,mode:mode(),hostId:me.id,players:[{id:me.id,name:me.name||'Host',table:me.table,online:true,score:0}],
  game:null,g:null,leader:{},coupon:null,seq:0,msg:'Room ready — doston ko code/link bhejo'};
 history.replaceState(null,'','#play='+room+'&mode='+mode());
 connect(()=>broadcast());renderHub();
}
function joinRoom(code){
 stopFruit();priv={};leftGame=false;room=code.toUpperCase();isHost=false;joined=false;state=null;HS=null;lastSeq=-1;hostOnline=true;
 history.replaceState(null,'','#play='+room+'&mode='+mode());
 connect();renderHub();
 setTimeout(()=>{if(!state&&room===code.toUpperCase()){statusMsg='⚠️ Room nahi mila — code check karo, ya isi code se room banao';renderHub()}},6000);
}
function claimHost(){
 if(!state)return;isHost=true;hostOnline=true;
 HS=JSON.parse(JSON.stringify(state));HS.hostId=me.id;HS.seq=Math.max(state.seq,lastSeq)+100;
 stopFruit();if(HS.game&&['uno','draw','tambola','quiz'].includes(HS.game)){HS.game=null;HS.g=null;HS.msg='Host change hua — game restart karo'}
 HS.msg='Naya host: '+me.name;seenActions=new Set();broadcast();
}
function leaveRoom(){stopFruit();renderHub._auto='';priv={};publishPresence(false);if(client){try{client.end(true)}catch(e){}client=null}
 connected=false;connecting=false;subscribedRoom='';joined=false;isHost=false;state=null;HS=null;room='';history.replaceState(null,'',location.pathname);renderHub()}

/* ---------------- Hub / lobby UI ---------------- */
function renderStatus(){const el=$('#gSyncStatus');if(el)el.textContent=statusMsg}
function renderHub(){
 const host=$('#gSync');if(!host){G.hub();return} // coming back from a game screen: rebuild hub shell first
 const m=mode(),hashCode=(location.hash.match(/play=([A-Za-z0-9]{4,8})/)||[])[1]||'';
 if(state&&state.game&&!leftGame){renderGame();return}
 const playersHtml=state?`<div class="g-score">${state.players.map(p=>`<span class="g-pill ${p.online?'on':''}">${p.online?'🟢':'⚪'} ${esc(p.name)}${state.mode==='table'&&p.table?' · '+esc(p.table):''}${p.id===state.hostId?' 👑':''}${p.id===me.id?' (you)':''}</span>`).join('')}</div>`:'';
 const leader=state&&state.mode==='table'&&Object.keys(state.leader||{}).length?
  `<div class="g-card"><b>🏆 Table Leaderboard (live)</b><table class="g-leader">${Object.entries(state.leader).sort((a,b)=>b[1]-a[1]).map(([n,p])=>`<tr><td>${esc(n)}</td><td><b>${p}</b></td></tr>`).join('')}</table>${state.coupon?`<div class="g-coupon">🎁 Winner coupon<br>${esc(state.coupon)}<br><small>Billing pe owner confirm karega</small></div>`:''}</div>`:'';
 const keepName=$('#gMyName')?$('#gMyName').value:null,keepTable=$('#gMyTable')?$('#gMyTable').value:null,keepCode=$('#gJoinCode')?$('#gJoinCode').value:null,focusId=document.activeElement&&document.activeElement.id;
 host.innerHTML=`<div class="g-card">
  <b>${m==='friends'?'👯 Friends room — sab ke phone pe live':'🏆 Table battle — sab tables live'}</b>
  <p class="g-note">Host room banayega, dost apne phone se code/link se join karenge. Naam${m==='table'?', table':''} aur score sabko live dikhega.</p>
  <div class="g-row">
   <input class="g-input" id="gMyName" placeholder="Tumhara naam" value="${esc(me.name)}" maxlength="24" style="flex:1;min-width:130px">
   ${m==='table'?`<input class="g-input" id="gMyTable" placeholder="Table no. (e.g. Table 7)" value="${esc(me.table)}" maxlength="24" style="flex:1;min-width:130px">`:''}
  </div>
  ${!room?`<div class="g-room"><button class="g-btn primary" id="gCreate">Create room</button>
   <input id="gJoinCode" placeholder="Room code" maxlength="6" value="${esc(hashCode)}" style="text-transform:uppercase;width:130px">
   <button class="g-btn" id="gJoin">Join</button></div>`
  :`<div class="g-room"><span class="g-code">${esc(room)}</span>
   <button class="g-btn primary" id="gCopy">📋 Invite link copy</button>
   <button class="g-btn" id="gShare">Share</button>
   <button class="g-btn" id="gLeave">Leave</button></div>
   <p class="g-note" id="gSyncStatus">${esc(statusMsg)}</p>
   ${state?`<p class="g-msg">${esc(state.msg||'')}</p>${playersHtml}
    ${joined?`<button class="g-btn" id="gRename">Naam/table update</button>`:''}
    ${state.game&&leftGame?`<button class="g-btn primary" id="gRejoin">▶ Game me wapas jao</button>`:''}
    ${!isHost&&!hostOnline?`<div class="g-card"><b>⚠️ Host offline hai</b><p class="g-note">Game ruk gaya hai toh tum host ban sakte ho.</p><button class="g-btn primary" id="gClaim">Become host</button></div>`:''}
    <p class="g-note">${isHost?'👑 Tum host ho — neeche game chuno, sabke phone pe khul jayega.':'⏳ Host game start karega, tumhare phone pe khud khul jayega.'}</p>`
   :'<p class="g-note">Room se connect ho raha hai… host online hai toh player list dikhegi.</p>'}`}
  </div>${leader}`;
 if(keepName!==null&&$('#gMyName'))$('#gMyName').value=keepName;
 if(keepTable!==null&&$('#gMyTable'))$('#gMyTable').value=keepTable;
 if(keepCode!==null&&$('#gJoinCode'))$('#gJoinCode').value=keepCode;
 if(focusId&&$('#'+focusId))$('#'+focusId).focus();
 const readMe=()=>{me.name=($('#gMyName').value||'').trim()||'Friend';const t=$('#gMyTable');if(t)me.table=t.value.trim();saveMe()};
 const cr=$('#gCreate');if(cr)cr.onclick=()=>{readMe();createRoom()};
 const jn=$('#gJoin');if(jn)jn.onclick=()=>{readMe();const v=$('#gJoinCode').value.trim().toUpperCase();
  if(v.length>=4)joinRoom(v);else alert('Room code dalo')};
 const cp=$('#gCopy');if(cp)cp.onclick=async()=>{try{await navigator.clipboard.writeText(inviteLink());cp.textContent='✅ Copied!'}catch(e){prompt('Invite link copy karo:',inviteLink())}};
 const sh=$('#gShare');if(sh)sh.onclick=()=>{if(navigator.share)navigator.share({title:'Mud Coffee Games',text:'Room '+room+' join karo!',url:inviteLink()});else cp&&cp.click()};
 const lv=$('#gLeave');if(lv)lv.onclick=leaveRoom;
 const rn=$('#gRename');if(rn)rn.onclick=()=>{readMe();sendAction({type:'rename',name:me.name,table:me.table})};
 const rj=$('#gRejoin');if(rj)rj.onclick=()=>{leftGame=false;renderGame()};
 const cl=$('#gClaim');if(cl)cl.onclick=claimHost;
 // auto-join from invite link if name already saved
 if(!room&&hashCode&&me.name&&!renderHub._auto){renderHub._auto=hashCode;joinRoom(hashCode)}
}
function render(){
 if(G._isOpen&&!G._isOpen()){stopFruit();return}
 if(state&&mode()!==state.mode){G.setMode(state.mode);G.hub();return}
 if(!state||!state.game||leftGame)stopFruit();
 if(!state){renderHub();return}
 if(state.game&&!leftGame){
  if(state.game==='fruit'&&fruitLocal){updateFruitPills();return}
  renderGame();
 }else renderHub();
}

/* ---------------- Game setup (host) ---------------- */
const WORDS=VIZ.DRAW_WORDS; // [word,category] — AI/system deta hai, host nahi
const TRUTHS=['Sabse ajeeb khana jo tumne khaya?','Doston me sabse zyada khana kaun khata hai?','Last time bill se kab bhaage the?','Apni sabse embarrassing café moment batao','Ek dish jo tum kabhi order nahi karoge?','Phone me last food photo kya hai, dikhao','Sabse mehenga khana jo tumne khaya?','Agar café tumhara hota toh pehla rule kya hota?'];
const DARES=['Waiter ko thank you gaake bolo','Dish ka naam funny accent me bolo','Table pe sabke liye paani bharo','Best foodie pose me photo khicho','30 second me menu ki 10 dishes bolo','Apne dost ki acting karo','Bina bole order samjhao, sirf ishare se','Sabko ek-ek compliment do'];
const QUIZ=[['Coffee beans kis fruit se aate hain?',['Cherry','Berry','Nut','Seed pod'],0],['Pizza originally kis country ka hai?',['France','Italy','Spain','Greece'],1],['Sushi me main ingredient kya hai?',['Noodles','Bread','Rice','Potato'],2],['Chai me caffeine coffee se…?',['Zyada','Kam','Barabar','Zero'],1],['Croissant kis country se famous hai?',['Italy','Germany','France','Austria'],2],['Paneer kis se banta hai?',['Dahi','Doodh','Cream','Butter'],1],['World ki sabse zyada peeyi jaane wali drink (paani ke baad)?',['Coffee','Chai','Cola','Juice'],1],['Nachos kis cuisine se hai?',['Italian','Mexican','Thai','Japanese'],1],['Tiramisu me kaunsi flavour main hai?',['Chocolate','Coffee','Vanilla','Strawberry'],1],['Avocado ko aur kya kehte hain?',['Butter fruit','King fruit','Star fruit','Dragon fruit'],0],['Espresso shot me takreeban kitna ml hota hai?',['10ml','30ml','100ml','250ml'],1],['Biryani me khushboo ke liye kya dalta hai?',['Kesar','Cocoa','Vanilla','Coffee'],0]];
function startGame(id){
 if(!room||!state){alert('Pehle room banao ya join karo');return}
 if(!isHost){alert('Host game start karega — thoda wait karo');return}
 const ents=entities(HS),need={ludo:2,uno:2,draw:2,quiz:2}[id]||1;
 if(['ludo','uno'].includes(id)&&ents.length>4){alert('Ye game max 4 '+(HS.mode==='table'?'tables':'players')+' ke liye hai. Baaki dost next round khelenge.');return}
 stopFruit();
 if(ents.length<need){alert('Is game ke liye kam se kam '+need+' '+(HS.mode==='table'?'tables':'players')+' chahiye. Invite link share karo!');return}
 HS.game=id;leftGame=false;HS.coupon=HS.mode==='table'?HS.coupon:null;
 const g={scores:ents.map(()=>0),winner:null,msg:'',awarded:false,entKeys:ents.map(e=>e.key)};
 if(id==='ludo'){g.pos=ents.slice(0,4).map(()=>[-1,-1]);g.turn=0;g.dice=0;g.msg=entLabel(HS,0)+' to roll'}
 if(id==='uno'){const cols=['red','yellow','green','blue'];g.deck=[];
  cols.forEach(c=>{for(let n=0;n<=9;n++)g.deck.push({c,v:String(n)});['⊘','⇄','+2'].forEach(v=>g.deck.push({c,v}))});
  for(let i=0;i<4;i++)g.deck.push({c:'wild',v:'★'});shuffle(g.deck);
  g.hands=ents.slice(0,4).map(()=>Array.from({length:7},()=>g.deck.pop()));
  g.top=g.deck.pop();while(g.top.c==='wild'){g.deck.unshift(g.top);g.top=g.deck.pop()}
  g.turn=0;g.dir=1;g.msg=entLabel(HS,0)+' to play'}
 if(id==='draw'){g.drawer=0;g.round=0;const w=pick(WORDS);g.word=w[0];g.cat=w[1];g.blanks=w[0].replace(/[a-z]/gi,'_ ');g.endsAt=Date.now()+60000;g.strokes=[];g.chat=[];g.msg='🤖 AI ne word diya · '+entLabel(HS,0)+' drawing hai'}
 if(id==='tambola'){g.called=[];g.marked=ents.map(()=>[]);g.tickets=ents.map(()=>{const rows=[Array(9).fill(0),Array(9).fill(0),Array(9).fill(0)];
   for(let r=0;r<3;r++)shuffle([0,1,2,3,4,5,6,7,8]).slice(0,5).forEach(c=>{let n;do{n=c===8?80+rnd(11):c*10+1+rnd(10)}while(rows.flat().includes(n));rows[r][c]=n});return rows});
  g.msg='Host number call karega'}
 if(id==='tod'){g.turn=0;g.prompt='';g.msg=entLabel(HS,0)+' — Truth ya Dare?'}
 if(id==='penalty'){g.turn=0;g.shots=0;g.goals=0;g.last=null;g.msg=entLabel(HS,0)+' shooting — aim karke SHOOT karo'}
 if(id==='fruit'){g.scores={};g.finished={};g.startsAt=Date.now()+3000;g.msg='3 second me start!'}
 if(id==='quiz'){const qs=shuffle([...QUIZ]).slice(0,10);g.qs=qs.map(q=>({q:q[0],opts:q[1]}));g.answers=qs.map(q=>q[2]);g.qi=0;g.turn=0;g.msg=entLabel(HS,0)+' to answer'}
 HS.g=g;HS.msg='';broadcast();
}
function endGame(){stopFruit();if(isHost&&HS){HS.game=null;HS.g=null;HS.msg='Lobby — host agla game chune';broadcast()}else{leftGame=true;renderHub()}}
function award(g,label){
 if(g.awarded)return;g.awarded=true;g.winner=label;
 if(HS.mode==='table'){HS.leader[label]=(HS.leader[label]||0)+100;
  HS.coupon='MUD-'+Math.random().toString(36).slice(2,7).toUpperCase()}
}
function gameAction(a,p){
 const g=HS.g;if(!g||!HS.game)return;
 const ents=entities(HS),ei=ents.findIndex(e=>e.members.includes(p.id));
 if(ei<0)return;
 const label=ents[ei].label;
 if(g.winner&&a.type!=='endGame')return;
 if(a.type==='endGame'){if(p.id===HS.hostId){HS.game=null;HS.g=null;HS.msg='Lobby — host agla game chune';broadcast()}return}
 if(HS.game==='ludo'){
  if(ei!==g.turn||g.winner)return;
  if(a.type==='roll'&&!g.dice){g.dice=1+rnd(6);
   const mv=g.pos[ei].map((v,t)=>({v,t})).filter(({v})=>v<56&&(v>=0||g.dice===6)&&v+g.dice<=56);
   if(!mv.length){g.msg=label+' rolled '+g.dice+' — no move';const d=g.dice;g.dice=0;g.turn=(g.turn+1)%g.pos.length;broadcast();return}
   g.msg=label+' rolled '+g.dice+' — token tap karo';broadcast()}
  if(a.type==='move'&&g.dice){const t=a.token;if(t!==0&&t!==1)return;let v=g.pos[ei][t];if(v>=56||(v<0&&g.dice!==6)||v+g.dice>56)return;
   v=v<0?0:v+g.dice;g.pos[ei][t]=v;let extra=g.dice===6;
   const abs=(pp,vv)=>(vv+[0,13,26,39][pp])%52,SAFE=[0,8,13,21,26,34,39,47];
   if(v<51&&!SAFE.includes(abs(ei,v)))g.pos.forEach((pp,pi)=>{if(pi!==ei)pp.forEach((vv,tt)=>{if(vv>=0&&vv<51&&abs(pi,vv)===abs(ei,v)){g.pos[pi][tt]=-1;extra=true;g.msg=label+' ne '+entLabel(HS,pi)+' ko capture kiya! 💥'}})});
   if(g.pos[ei].every(x=>x>=56)){award(g,label);g.msg=label+' wins Ludo!'}
   else if(!extra){g.turn=(g.turn+1)%g.pos.length;g.msg=entLabel(HS,g.turn)+' to roll'}
   else g.msg=label+' ko ek aur turn';
   g.dice=0;broadcast()}
 }
 if(HS.game==='uno'){
  if(ei!==g.turn||g.winner)return;
  const can=c=>c.c==='wild'||c.c===g.top.c||c.v===g.top.v;
  const adv=steps=>{g.turn=(g.turn+g.dir*steps+g.hands.length*2)%g.hands.length;g.msg=entLabel(HS,g.turn)+' to play'};
  if(a.type==='draw'){if(!g.deck.length){const cols=['red','yellow','green','blue'];cols.forEach(c=>{for(let n=0;n<=9;n++)g.deck.push({c,v:String(n)});['⊘','⇄','+2'].forEach(v=>g.deck.push({c,v}))});for(let i=0;i<4;i++)g.deck.push({c:'wild',v:'★'});shuffle(g.deck)}g.hands[ei].push(g.deck.pop());g.msg=label+' ne card uthaya';adv(1);broadcast()}
  if(a.type==='play'){const card=g.hands[ei][a.index];if(!card||!can(card))return;
   g.hands[ei].splice(a.index,1);
   if(card.c==='wild')card.c=['red','yellow','green','blue'].includes(a.color)?a.color:'red';
   g.top=card;
   if(!g.hands[ei].length){award(g,label);g.msg=label+' wins Cards!';broadcast();return}
   if(g.hands[ei].length===1)g.msg=label+' says UNO! 🔥';
   let steps=1;
   if(card.v==='⇄'){g.dir*=-1;if(g.hands.length===2)steps=2}
   if(card.v==='⊘')steps=2;
   if(card.v==='+2'){const nxt=(g.turn+g.dir+g.hands.length)%g.hands.length;
    for(let i=0;i<2;i++)if(g.deck.length)g.hands[nxt].push(g.deck.pop());steps=2;g.msg=entLabel(HS,nxt)+' draws 2'}
   adv(steps);broadcast()}
 }
 if(HS.game==='draw'){
  if(a.type==='stroke'&&ei===g.drawer&&Array.isArray(a.points)){
   g.strokes.push(a.points.slice(0,60).map(pt=>Array.isArray(pt)?[Math.max(0,Math.min(1,+pt[0]||0)),Math.max(0,Math.min(1,+pt[1]||0))]:[0,0]));if(g.strokes.length>300)g.strokes=g.strokes.slice(-300);broadcast()}
  if(a.type==='clearDraw'&&ei===g.drawer){g.strokes=[];broadcast()}
  if(a.type==='guess'&&ei!==g.drawer){const text=String(a.text||'').slice(0,60);if(!text)return;
   const correct=text.trim().toLowerCase()===g.word;
   g.chat.push({from:p.name,text,correct});if(g.chat.length>40)g.chat=g.chat.slice(-40);
   if(correct){g.scores[ei]+=50;g.scores[g.drawer]+=50;g.msg='✅ '+p.name+' ne guess kiya: '+g.word;
    g.round++;g.drawer=g.round%ents.length;const w=pick(WORDS);g.word=w[0];g.cat=w[1];g.blanks=w[0].replace(/[a-z]/gi,'_ ');g.endsAt=Date.now()+60000;g.strokes=[];
    if(g.round>=ents.length*2){const wi=g.scores.indexOf(Math.max(...g.scores));award(g,entLabel(HS,wi));g.msg=entLabel(HS,wi)+' wins Draw & Guess!'}
    else g.msg+=' · 🤖 AI ne naya word diya, ab '+entLabel(HS,g.drawer)+' drawing'}
   broadcast()}
 }
 if(HS.game==='draw'&&a.type==='drawTimeout'&&p.id===HS.hostId&&!g.winner&&Date.now()>=(g.endsAt||0)-1500){
  g.msg='⏰ Time up! Word tha: '+g.word;g.round++;g.drawer=g.round%ents.length;
  const w=pick(WORDS);g.word=w[0];g.cat=w[1];g.blanks=w[0].replace(/[a-z]/gi,'_ ');g.endsAt=Date.now()+60000;g.strokes=[];
  if(g.round>=ents.length*2){const wi=g.scores.indexOf(Math.max(...g.scores));award(g,entLabel(HS,wi));g.msg=entLabel(HS,wi)+' wins Draw & Guess!'}
  else g.msg+=' · 🤖 AI ne naya word diya, ab '+entLabel(HS,g.drawer)+' drawing';
  broadcast();return}
 if(HS.game==='tambola'){
  if(a.type==='call'&&p.id===HS.hostId&&g.called.length<90){let n;do{n=1+rnd(90)}while(g.called.includes(n));
   g.called.push(n);g.msg='Number '+n+'!';broadcast()}
  if(a.type==='mark'){const n=a.n;if(!g.called.includes(n))return;
   const arr=g.marked[ei];const i=arr.indexOf(n);i>=0?arr.splice(i,1):arr.push(n);broadcast()}
  if(a.type==='claim'){const nums=g.tickets[ei].flat().filter(Boolean);
   if(nums.every(n=>g.called.includes(n)&&g.marked[ei].includes(n))){award(g,label);g.msg=label+' — Full House!'}
   else g.msg='❌ '+label+' — abhi full house nahi ('+g.marked[ei].length+'/15)';
   broadcast()}
 }
 if(HS.game==='tod'){
  if(ei!==g.turn)return;
  if(a.type==='todPick'&&!g.prompt){g.prompt=a.kind==='dare'?'🔥 '+pick(DARES):'🤔 '+pick(TRUTHS);broadcast()}
  if(a.type==='todDone'&&g.prompt){g.prompt='';g.turn=(g.turn+1)%ents.length;g.msg=entLabel(HS,g.turn)+' — Truth ya Dare?';broadcast()}
 }
 if(HS.game==='penalty'){
  if(ei!==g.turn||a.type!=='kick'||g.winner)return;
  const z=a.zone;if(!Number.isInteger(z)||z<0||z>8)return;const edge=[1,3,5,7].includes(z);
  const saved=Math.random()<(z===4?.8:edge?.55:.42);
  const keeper=saved?z:pick([0,1,2,3,4,5,6,7,8].filter(k=>k!==z));
  const aimX=Math.max(4,Math.min(96,+a.aimX||18+(z%3)*32)),aimY=Math.max(6,Math.min(94,+a.aimY||16+Math.floor(z/3)*22));
  g.last={zone:z,keeper,saved,aimX,aimY,by:label,ts:Date.now()};
  if(!saved)g.goals++;g.shots++;g.msg=saved?'🧤 SAVED! Keeper ne roka':'⚽ GOAL! '+label;
  if(g.shots>=5){g.scores[ei]=g.goals;g.goals=0;g.shots=0;
   if(g.turn>=ents.length-1){const w=g.scores.indexOf(Math.max(...g.scores));award(g,entLabel(HS,w));g.msg=entLabel(HS,w)+' wins Penalty!'}
   else{g.turn++;g.msg+=' · Ab '+entLabel(HS,g.turn)+' shooting'}}
  broadcast();
 }
 if(HS.game==='fruit'){
  if(a.type==='fruitScore'){g.scores[p.id]=Math.max(-999,Math.min(9999,a.score|0));broadcast()}
  if(a.type==='fruitDone'){g.scores[p.id]=Math.max(-999,Math.min(9999,a.score|0));g.finished[p.id]=true;
   checkFruitFinish();broadcast()}
 }
 if(HS.game==='quiz'){
  if(ei!==g.turn||a.type!=='answer'||g.winner)return;
  if(!Number.isInteger(a.index)||a.index<0||a.index>3)return;const correct=a.index===g.answers[g.qi];if(correct)g.scores[ei]+=10;
  g.msg=correct?'✅ '+label+' correct +10':'❌ Galat! Sahi: '+g.qs[g.qi].opts[g.answers[g.qi]];
  g.qi++;g.turn=(g.turn+1)%ents.length;
  if(g.qi>=g.qs.length){const w=g.scores.indexOf(Math.max(...g.scores));award(g,entLabel(HS,w));g.msg+=' · '+entLabel(HS,w)+' wins Quiz!'}
  broadcast();
 }
}

/* ---------------- Synced game UI ---------------- */
const TITLES={ludo:'🎲 Ludo',uno:'🃏 Uno-type Cards',draw:'✏️ Draw & Guess',tambola:'🎟️ Tambola',tod:'🔥 Truth or Dare',penalty:'⚽ Penalty Shootout',fruit:'🍉 Fruit Slice Battle',quiz:'🧠 Quiz Battle'};
function shellSync(title,body){
 const d=$('#gamesOverlay');d.style.display='block';document.body.style.overflow='hidden';
 d.innerHTML=`<div class="g-wrap"><div class="g-head"><button class="g-btn" id="gBack">← Lobby</button>
 <h2>${esc(title)}<small>Room ${esc(room)} · ${connected?'🟢 live sync':'🟠 reconnecting'} · ${state.players.filter(p=>p.online).length} online</small></h2>
 <button class="g-btn dark" id="gClose">✕</button></div><div id="gBody">${body}</div></div>`;
 $('#gClose').onclick=()=>G.close();
 $('#gBack').onclick=()=>{stopFruit();if(isHost)sendAction({type:'endGame'});else{leftGame=true;renderHub()}};
}
function winnerHtml(g){
 if(!g.winner)return'';
 return `<div class="g-card" style="text-align:center"><div class="g-big">🏆 ${esc(g.winner)} wins!</div>
 ${state.mode==='table'&&state.coupon?`<div class="g-coupon">🎁 Winner coupon<br>${esc(state.coupon)}<br><small>Billing pe owner confirm karega</small></div>`:''}
 ${isHost?`<div class="g-row" style="justify-content:center"><button class="g-btn primary" id="gRematch">Rematch</button><button class="g-btn" id="gLobby">Lobby</button></div>`:'<p class="g-note">Host rematch/lobby choose karega</p>'}</div>`;
}
function bindWinner(){const r=$('#gRematch');if(r)r.onclick=()=>startGame(state.game);
 const l=$('#gLobby');if(l)l.onclick=()=>sendAction({type:'endGame'})}
function pills(items){return `<div class="g-score">${items.join('')}</div>`}
function renderGame(){
 if(!state||!state.game)return;
 const g=state.g||{},ents=entities(state),ei=myEntity(state),game=state.game;
 if(game==='fruit'&&!g.winner){renderFruit(g,ents);return}
 let body='';
 if(game==='ludo'){
  const movable=g.dice&&ei===g.turn?new Set(g.pos[ei].map((v,t)=>({v,t})).filter(({v})=>v<56&&(v>=0||g.dice===6)&&v+g.dice<=56).map(({t})=>ei+'-'+t)):new Set();
  body=`<div class="g-legend">${ents.slice(0,4).map((e,i)=>`<span class="g-pill ${g.turn===i?'on':''}"><i style="background:${VIZ.LUDO_HEX[VIZ.LUDO_COLS[i]]}"></i>${esc(e.label)} · home ${g.pos[i].filter(v=>v>=56).length}/2</span>`).join('')}</div>`
  +VIZ.ludoBoard(g.pos,g.turn,movable)
  +`<div class="g-row" style="align-items:center;justify-content:center">${VIZ.diceFace(g.dice)}
  <button class="g-btn primary" id="sRoll" ${ei===g.turn&&!g.dice&&!g.winner?'':'disabled'} style="font-size:17px;padding:14px 24px">🎲 Roll dice</button>
  <span class="g-msg">${esc(g.msg||'')}</span></div>
  <p class="g-note" style="text-align:center">6 aaye toh pawn bahar · chamakta pawn tap karo · ★ safe cell</p>`+winnerHtml(g);
  shellSync(TITLES[game],body);
  const r=$('#sRoll');if(r)r.onclick=()=>sendAction({type:'roll'});
  $$('.g-pawn.movable').forEach(el=>el.onclick=()=>sendAction({type:'move',token:+el.dataset.t}));
 }
 if(game==='uno'){
  const hand=priv.hand||[],can=c=>c.c==='wild'||c.c===g.top.c||c.v===g.top.v;
  body=VIZ.unoTable({ps:ents.slice(0,4).map(e=>e.label),counts:ents.slice(0,4).map((_,i)=>g.handCounts?g.handCounts[i]:0),
   turn:g.turn,dir:g.dir,top:g.top,hand,playable:hand.map(c=>ei===g.turn&&can(c)&&!g.winner),my:ei,
   msg:g.msg||'',canDraw:ei===g.turn&&!g.winner,spectate:ei<0||ei>3})
  +`<div id="sWild"></div>`+winnerHtml(g);
  shellSync(TITLES[game],body);
  const dr=$('#uDrawPile');if(dr)dr.onclick=()=>sendAction({type:'draw'});
  $$('.g-uhandfan .g-ucard').forEach(b=>b.onclick=()=>{const i=+b.dataset.i;
   if(hand[i].c==='wild'){$('#sWild').innerHTML=`<p class="g-msg" style="text-align:center">Colour chuno:</p><div class="g-uwildpick">${['red','yellow','green','blue'].map(c=>`<button data-col="${c}" style="background:${{red:'#e03131',yellow:'#f5b301',green:'#2f9e44',blue:'#1971c2'}[c]}" aria-label="${c}"></button>`).join('')}</div>`;
    $$('#sWild [data-col]').forEach(x=>x.onclick=()=>sendAction({type:'play',index:i,color:x.dataset.col}))}
   else sendAction({type:'play',index:i})});
 }
 if(game==='draw'){
  const isDrawer=ei===g.drawer;
  // Partial update while guessing: don't rebuild screen on every stroke/chat,
  // otherwise the guess input loses focus/caret on the guesser's phone.
  const existingCv=$('#sDrawCv');
  if(existingCv&&isDrawer&&!g.winner){
   const wb=$('#sWord');if(wb&&priv.word)wb.innerHTML='🤖 AI ne word diya · '+esc(priv.cat||g.cat||'')+'<br><b>'+esc(priv.word)+'</b>';
   const chat=$('#sChat');if(chat)chat.innerHTML='<b>Guesses</b>'+((g.chat||[]).slice(-12).map(c=>`<p class="g-note" style="margin:4px 0">${c.correct?'✅':'💬'} <b>${esc(c.from)}:</b> ${esc(c.text)}</p>`).join('')||'<p class="g-note">Abhi koi guess nahi</p>');
   return;
  }
  if(existingCv&&!isDrawer&&!g.winner&&$('#sGuess')){
   const ctx2=existingCv.getContext('2d');
   ctx2.clearRect(0,0,existingCv.width,existingCv.height);
   ctx2.lineWidth=5*devicePixelRatio;ctx2.lineCap='round';ctx2.strokeStyle='#221610';
   (g.strokes||[]).forEach(line=>{ctx2.beginPath();line.forEach((pt,i)=>{const x=pt[0]*existingCv.width,y=pt[1]*existingCv.height;i?ctx2.lineTo(x,y):ctx2.moveTo(x,y)});ctx2.stroke()});
   const chat=$('#sChat');if(chat)chat.innerHTML='<b>Guesses</b>'+((g.chat||[]).slice(-12).map(c=>`<p class="g-note" style="margin:4px 0">${c.correct?'✅':'💬'} <b>${esc(c.from)}:</b> ${esc(c.text)}</p>`).join('')||'<p class="g-note">Abhi koi guess nahi</p>');
   return;
  }
  body=pills(ents.map((e,i)=>`<span class="g-pill ${g.drawer===i?'on':''}">${i===g.drawer?'✏️':'💬'} ${esc(e.label)} ${g.scores[i]||0}</span>`))
  +`<p class="g-msg">${esc(g.msg||'')}</p>
  ${isDrawer?`<div class="g-wordbanner" id="sWord">🤖 AI ne word diya · ${esc(priv.cat||g.cat||'')}<br><b>${esc(priv.word||'word aa raha hai…')}</b></div>`
   :`<p class="g-blanks">${esc(g.blanks||'_ _ _')}</p><p class="g-note" style="text-align:center">Category: ${esc(g.cat||'')} · 🤖 AI ne word diya hai</p>`}
  <div class="g-score"><span class="g-pill on" id="sDrawTime">60s</span></div>
  <canvas class="g-canvas g-draw" id="sDrawCv"></canvas>
  ${isDrawer?`<div class="g-row"><button class="g-btn" id="sClear">Clear</button><span class="g-note">Draw karo — sabke phone pe live dikhega</span></div>`
  :`<div class="g-row"><input class="g-input" id="sGuess" placeholder="Guess likho" style="flex:1"><button class="g-btn primary" id="sGuessBtn">Guess</button></div>`}
  <div class="g-card" id="sChat"><b>Guesses</b>${(g.chat||[]).slice(-12).map(c=>`<p class="g-note" style="margin:4px 0">${c.correct?'✅':'💬'} <b>${esc(c.from)}:</b> ${esc(c.text)}</p>`).join('')||'<p class="g-note">Abhi koi guess nahi</p>'}</div>`
  +winnerHtml(g);
  const keepGuess=$('#sGuess')?$('#sGuess').value:'';
  shellSync(TITLES[game],body);
  if(g.endsAt&&!g.winner){const endsAt=g.endsAt;
   const tick=setInterval(()=>{const el=$('#sDrawTime');
    if(!el||!state||state.game!=='draw'||state.g.endsAt!==endsAt){clearInterval(tick);return}
    const left=Math.max(0,Math.ceil((endsAt-Date.now())/1000));el.textContent=left+'s';
    if(left<=0){clearInterval(tick);if(isHost)sendAction({type:'drawTimeout'})}},500)}
  if(keepGuess&&$('#sGuess'))$('#sGuess').value=keepGuess;
  const cv=$('#sDrawCv'),ctx=cv.getContext('2d');
  cv.width=cv.clientWidth*devicePixelRatio;cv.height=cv.clientHeight*devicePixelRatio;
  ctx.lineWidth=5*devicePixelRatio;ctx.lineCap='round';ctx.strokeStyle='#221610';
  (g.strokes||[]).forEach(line=>{ctx.beginPath();line.forEach((pt,i)=>{const x=pt[0]*cv.width,y=pt[1]*cv.height;i?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.stroke()});
  if(isDrawer&&!g.winner){let drawing=false,buf=[],lastSend=0;
   const pt=e=>[+(e.offsetX/cv.clientWidth).toFixed(3),+(e.offsetY/cv.clientHeight).toFixed(3)];
   const flush=()=>{if(buf.length){sendAction({type:'stroke',points:buf});buf=[]}};
   cv.onpointerdown=e=>{drawing=true;buf=[pt(e)];ctx.beginPath();ctx.moveTo(e.offsetX*devicePixelRatio,e.offsetY*devicePixelRatio)};
   cv.onpointermove=e=>{if(!drawing)return;buf.push(pt(e));ctx.lineTo(e.offsetX*devicePixelRatio,e.offsetY*devicePixelRatio);ctx.stroke();
    if(Date.now()-lastSend>120){lastSend=Date.now();flush();buf=[pt(e)]}};
   cv.onpointerup=()=>{drawing=false;flush()};
   $('#sClear').onclick=()=>sendAction({type:'clearDraw'});
  }
  const gb=$('#sGuessBtn');if(gb){const send=()=>{const v=$('#sGuess').value.trim();if(v){sendAction({type:'guess',text:v});$('#sGuess').value=''}};
   gb.onclick=send;$('#sGuess').onkeydown=e=>{if(e.key==='Enter')send()}}
 }
 if(game==='tambola'){
  const ticket=priv.ticket||[],marked=(g.marked&&g.marked[ei])||[],last=g.called[g.called.length-1];
  body=`<div class="g-card"><div class="g-tbig">
   <div><div class="g-note">Host ne number bola</div><div class="g-tnum-big">${last||'—'}</div></div>
   <div>${isHost?`<button class="g-btn primary" id="sCall" ${g.called.length>=90||g.winner?'disabled':''} style="font-size:17px;padding:15px 22px">📣 Call next number</button>`:'<span class="g-pill">Host caller hai — number upar bada dikhega</span>'}
   <p class="g-note">${g.called.length}/90 numbers called</p></div></div>
   <div class="g-thist">${g.called.slice(-10).map((n,i,a)=>`<span class="${i===a.length-1?'last':''}">${n}</span>`).join('')||'<span>—</span>'}</div></div>
   <p class="g-msg" style="text-align:center">${esc(g.msg||'')}</p>
   ${pills(ents.map((e,i)=>`<span class="g-pill ${i===ei?'on':''}">${esc(e.label)} · marked ${(g.marked[i]||[]).length}/15</span>`))}
   <div class="g-card"><b>Tumhari ticket</b>
   <div class="g-tambola">${ticket.flat().map(n=>n?`<button class="g-tnum ${marked.includes(n)?'mark':''}" data-n="${n}">${n}</button>`:'<span class="g-tnum blank"></span>').join('')||'<p class="g-note">Ticket load ho rahi hai…</p>'}</div>
   <button class="g-btn primary" id="sClaim">Claim Full House</button></div>`+winnerHtml(g);
  shellSync(TITLES[game],body);
  const c=$('#sCall');if(c)c.onclick=()=>sendAction({type:'call'});
  $$('.g-tnum[data-n]').forEach(b=>b.onclick=()=>{const n=+b.dataset.n;
   if(!g.called.includes(n)){alert(n+' abhi call nahi hua!');return}sendAction({type:'mark',n})});
  $('#sClaim').onclick=()=>sendAction({type:'claim'});
 }
 if(game==='tod'){
  body=`<div class="g-card" style="text-align:center"><div class="g-big">🎯 ${esc(entLabel(state,g.turn))}</div>
  ${g.prompt?`<p class="g-msg" style="font-size:22px">${esc(g.prompt)}</p>
   ${ei===g.turn?'<button class="g-btn primary" id="sTodDone">Done — next player</button>':'<p class="g-note">Unke done karne ka wait karo</p>'}`
  :ei===g.turn?`<div class="g-row" style="justify-content:center"><button class="g-btn primary" id="sTruth">Truth</button><button class="g-btn dark" id="sDare">Dare</button></div>`
  :'<p class="g-note">Wo Truth/Dare choose kar rahe hain…</p>'}</div>`;
  shellSync(TITLES[game],body);
  const t=$('#sTruth'),d=$('#sDare'),n=$('#sTodDone');
  if(t)t.onclick=()=>sendAction({type:'todPick',kind:'truth'});
  if(d)d.onclick=()=>sendAction({type:'todPick',kind:'dare'});
  if(n)n.onclick=()=>sendAction({type:'todDone'});
 }
 if(game==='penalty'){
  const myTurn=ei===g.turn&&!g.winner,last=g.last;
  const showLast=last&&(Date.now()-last.ts<4000||g.winner);
  body=pills(ents.map((e,i)=>`<span class="g-pill ${g.turn===i?'on':''}">${esc(e.label)} ${g.scores[i]||0}</span>`))
  +`<p class="g-msg" style="text-align:center">${esc(g.msg||'')} · Shot ${Math.min(g.shots+1,5)}/5</p>`
  +VIZ.penaltyScene({keeperZone:showLast?last.keeper:null,
     ball:showLast?{x:9+last.aimX*.82,y:13+last.aimY*.42,shot:true}:{x:50,y:90,shot:false},
     aim:myTurn?penAim:null,result:showLast?(last.saved?'🧤 SAVED!':'⚽ GOAL!'):''})
  +`<p class="g-note" style="text-align:center">${myTurn?'Goal pe drag karke aim karo 🎯':esc(entLabel(state,g.turn))+' shooting — keeper dive live dekho'}</p>
  ${myTurn?'<div class="g-row" style="justify-content:center"><button class="g-btn primary" id="sShoot" style="font-size:18px;padding:15px 34px">⚽ SHOOT!</button></div>':''}`
  +winnerHtml(g);
  shellSync(TITLES[game],body);
  if(myTurn){const pitch=$('#pPitch');
   const setAim=e=>{const r=pitch.getBoundingClientRect();
    const gx=(e.clientX-r.left)/r.width*100,gy=(e.clientY-r.top)/r.height*100;
    penAim={x:Math.max(4,Math.min(96,(gx-9)/82*100)),y:Math.max(6,Math.min(94,(gy-13)/42*100))};renderGame()};
   pitch.onpointerdown=setAim;pitch.onpointermove=e=>{if(e.buttons)setAim(e)};
   $('#sShoot').onclick=()=>{const col=penAim.x<34?0:penAim.x<67?1:2,row=penAim.y<34?0:penAim.y<67?1:2;
    sendAction({type:'kick',zone:row*3+col,aimX:Math.round(penAim.x),aimY:Math.round(penAim.y)})};
  }
 }
 if(game==='quiz'){
  const q=g.qs[g.qi];
  body=pills(ents.map((e,i)=>`<span class="g-pill ${g.turn===i?'on':''}">${esc(e.label)} ${g.scores[i]||0}</span>`))
  +(q?`<div class="g-card"><p class="g-note">Question ${g.qi+1}/${g.qs.length} · ${esc(entLabel(state,g.turn))} answer karega</p>
   <p class="g-msg" style="font-size:21px">${esc(q.q)}</p>
   <div class="g-grid">${q.opts.map((o,i)=>`<button class="g-btn" data-a="${i}" style="padding:16px" ${ei===g.turn&&!g.winner?'':'disabled'}>${esc(o)}</button>`).join('')}</div>
   <p class="g-msg">${esc(g.msg||'')}</p></div>`:'')+winnerHtml(g);
  shellSync(TITLES[game],body);
  $$('#gamesOverlay [data-a]').forEach(b=>b.onclick=()=>sendAction({type:'answer',index:+b.dataset.a}));
 }
 if(game==='fruit'&&g.winner){stopFruit();
  body=pills(state.players.map(p=>`<span class="g-pill">${esc(p.name)} ${g.scores[p.id]||0}</span>`))
  +`<p class="g-msg">${esc(g.msg||'')}</p>`+winnerHtml(g);
  shellSync(TITLES[game],body);
 }
 bindWinner();
}
/* Fruit battle: everyone slices on own phone, scores sync live */
function updateFruitPills(){const g=state.g,el=$('#sFruitScores');if(!el)return;
 el.innerHTML=state.players.map(p=>`<span class="g-pill ${p.id===me.id?'on':''}">${esc(p.name)} ${g.scores[p.id]||0}${g.finished[p.id]?' ✓':''}</span>`).join('')}
function renderFruit(g,ents){
 if(fruitLocal)return;
 shellSync(TITLES.fruit,`<div class="g-score" id="sFruitScores"></div>
 <div class="g-score"><span class="g-pill on" id="sFScore">Score 0</span><span class="g-pill" id="sFTime">45s</span></div>
 <canvas class="g-canvas" id="sFCv"></canvas>
 <p class="g-note">Swipe karke fruits kaato. <b>Fruit +10, bomb −30.</b> Sabke scores live sync!</p>`);
 updateFruitPills();
 const cv=$('#sFCv'),ctx=cv.getContext('2d');let W,H;
 const size=()=>{W=cv.width=cv.clientWidth*devicePixelRatio;H=cv.height=cv.clientHeight*devicePixelRatio};size();
 let items=[],score=0,last=performance.now(),spawn=0,pointer=null,trail=[],sentAt=0;
 const waitMs=Math.max(0,(g.startsAt||Date.now())-Date.now());
 let time=45+Math.ceil(waitMs/1000);
 fruitLocal={stop:()=>{fruitLocal=null}};
 const fruits=['🍉','🍎','🍊','🍓','🥝','🍍','🍇','🥭'];let pops=[],combo=0,lastCut=0;
 function add(){const bomb=Math.random()<.15;
  items.push({x:Math.random()*W*.8+W*.1,y:H+40,vx:(Math.random()-.5)*W*.25,vy:-(H*.95+Math.random()*H*.35),
   r:34*devicePixelRatio,e:bomb?'💣':pick(fruits),pts:bomb?-30:10,rot:Math.random()*6,vr:(Math.random()-.5)*4})}
 cv.onpointerdown=e=>{pointer={x:e.offsetX*devicePixelRatio,y:e.offsetY*devicePixelRatio};trail=[pointer]};
 cv.onpointermove=e=>{if(!pointer)return;const p={x:e.offsetX*devicePixelRatio,y:e.offsetY*devicePixelRatio};
  trail.push(p);if(trail.length>14)trail.shift();
  items.forEach(it=>{if(!it.cut&&Math.hypot(it.x-p.x,it.y-p.y)<it.r+18*devicePixelRatio){it.cut=true;
   const now=performance.now();combo=(it.pts>0&&now-lastCut<900)?combo+1:0;lastCut=now;
   score+=it.pts;const el=$('#sFScore');if(el)el.textContent='Score '+score;
   pops.push({x:it.x,y:it.y,txt:(it.pts>0?'+':'')+it.pts+(combo>=3?'  Combo x'+combo:''),bomb:it.pts<0,life:1})}});pointer=p};
 cv.onpointerup=cv.onpointercancel=()=>{pointer=null;trail=[]};
 const tick=setInterval(()=>{if(!fruitLocal){clearInterval(tick);return}if(G._isOpen&&!G._isOpen()){stopFruit();return}time--;const el=$('#sFTime');if(el)el.textContent=time>45?'Start in '+(time-45)+'…':time+'s';
  if(Date.now()-sentAt>700){sentAt=Date.now();sendAction({type:'fruitScore',score})}
  if(time<=0){clearInterval(tick);cancelAnimationFrame(fruitLocal&&fruitLocal.raf);fruitLocal=null;
   sendAction({type:'fruitDone',score});
   const b=$('#gBody');if(b)b.innerHTML=`<div class="g-card" style="text-align:center"><div class="g-big">🍉 Score ${score}</div><p class="g-msg">Baaki players ke finish ka wait karo… scores live aa rahe hain</p><div class="g-score" id="sFruitScores"></div></div>`;
   updateFruitPills()}},1000);
 function frame(now){if(!fruitLocal)return;const dt=Math.min(.033,(now-last)/1000);last=now;
  if(time<=45){spawn-=dt;if(spawn<=0){add();if(Math.random()<.5)add();spawn=.55}}
  ctx.clearRect(0,0,W,H);items=items.filter(it=>it.y<H+90&&!it.cut);
  items.forEach(it=>{it.vy+=H*1.15*dt;it.x+=it.vx*dt;it.y+=it.vy*dt;it.rot+=it.vr*dt;
   ctx.save();ctx.translate(it.x,it.y);ctx.rotate(it.rot);ctx.font=(it.r*1.7)+'px serif';
   ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(it.e,0,0);ctx.restore()});
  pops=pops.filter(p=>p.life>0);
  pops.forEach(p=>{p.life-=dt*1.1;p.y-=46*devicePixelRatio*dt;
   ctx.save();ctx.globalAlpha=Math.max(0,p.life);ctx.font='900 '+(16*devicePixelRatio)+'px Inter,system-ui,sans-serif';
   ctx.textAlign='center';ctx.lineWidth=3.5*devicePixelRatio;ctx.strokeStyle='rgba(20,10,0,.75)';
   ctx.strokeText(p.txt,p.x,p.y);ctx.fillStyle=p.bomb?'#ff6b6b':'#ffe066';ctx.fillText(p.txt,p.x,p.y);ctx.restore()});
  if(trail.length>1){ctx.strokeStyle='#fff';ctx.lineWidth=4*devicePixelRatio;ctx.lineCap='round';
   ctx.beginPath();trail.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.stroke()}
  fruitLocal.raf=requestAnimationFrame(frame)}
 fruitLocal.tick=tick;fruitLocal.raf=requestAnimationFrame(frame);
}
window.MudSync={renderHub,startGame,_test:{entities,publicState:()=>state}};
})();
