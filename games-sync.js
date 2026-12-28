/* Mud Coffee Games v4 SYNC — real multi-phone rooms over MQTT-over-WebSocket.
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
let botTimers=[],leftGame=false,lastFlyId='',flyStartedAt=0,penAim={x:82,y:18},seenActions=new Set(),fruitLocal=null,drawRoundKey='',statusMsg='',subscribedRoom='',connectCbs=[],willRoom='';
function stopBots(){botTimers.forEach(clearTimeout);botTimers=[]}
function botLater(fn,ms){botTimers.push(setTimeout(fn,ms))}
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
  const snap=st.g.entKeys.map(k=>ents.find(e=>e.key===k)||(st.g.botEnts||[]).find(e=>e.key===k)).filter(Boolean);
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
 client.on('offline',()=>{connected=false;statusMsg='🔴 Offline — reconnecting';renderStatus()});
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
 else alert('No connection — wait a moment and try again')}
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
   if(HS.g&&HS.game==='draw'&&HS.g.phase==='draw'&&HS.g.drawer===ei){data.word=HS.g.word;data.cat=HS.g.cat}
   if(p.id===me.id)priv=data;
   client.publish(topic()+'/private/'+p.id,JSON.stringify(data),{qos:1})})}
 else{const ei=entities(HS).findIndex(e=>e.members.includes(me.id));const data={};
  if(HS.g&&HS.g.hands&&HS.g.hands[ei])data.hand=HS.g.hands[ei];
  if(HS.g&&HS.g.tickets&&HS.g.tickets[ei])data.ticket=HS.g.tickets[ei];
  if(HS.g&&HS.game==='draw'&&HS.g.phase==='draw'&&HS.g.drawer===ei){data.word=HS.g.word;data.cat=HS.g.cat}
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
 if(a.type==='colorPick'){const c=a.color|0;
  if(c>=0&&c<=3&&!HS.players.some(x=>x.id!==p.id&&x.color===c))p.color=c;
  broadcast();return}
 if(a.type==='rename'){p.name=(a.name||p.name).slice(0,24);p.table=(a.table||'').slice(0,24);broadcast();return}
 gameAction(a,p);
}

/* ---------------- Room create / join ---------------- */
function createRoom(code){
 room=(code||Array.from({length:6},()=>'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[rnd(31)]).join('')).toUpperCase();
 stopFruit();priv={};leftGame=false;isHost=true;joined=true;hostOnline=true;lastSeq=-1;seenActions=new Set();
 HS={room,mode:mode(),hostId:me.id,players:[{id:me.id,name:me.name||'Host',table:me.table,online:true,score:0}],
  game:null,g:null,leader:{},coupon:null,seq:0,msg:'Room ready — send the code/link to your friends'};
 history.replaceState(null,'','#play='+room+'&mode='+mode());
 connect(()=>broadcast());renderHub();
}
function joinRoom(code){
 stopFruit();priv={};leftGame=false;room=code.toUpperCase();isHost=false;joined=false;state=null;HS=null;lastSeq=-1;hostOnline=true;
 history.replaceState(null,'','#play='+room+'&mode='+mode());
 connect();renderHub();
 setTimeout(()=>{if(!state&&room===code.toUpperCase()){statusMsg='⚠️ Room not found — check the code, or create a room with this code';renderHub()}},6000);
}
function claimHost(){
 if(!state)return;isHost=true;hostOnline=true;
 HS=JSON.parse(JSON.stringify(state));HS.hostId=me.id;HS.seq=Math.max(state.seq,lastSeq)+100;
 stopFruit();stopBots();if(HS.game&&['uno','ludo','draw','tambola','quiz'].includes(HS.game)){HS.game=null;HS.g=null;HS.msg='Host changed — please restart the game'}
 HS.msg='New host: '+me.name;seenActions=new Set();broadcast();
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
  `<div class="g-card"><b>🏆 Table Leaderboard (live)</b><table class="g-leader">${Object.entries(state.leader).sort((a,b)=>b[1]-a[1]).map(([n,p])=>`<tr><td>${esc(n)}</td><td><b>${p}</b></td></tr>`).join('')}</table>${state.coupon?`<div class="g-coupon">🎁 Winner coupon<br>${esc(state.coupon)}<br><small>Owner confirms at billing</small></div>`:''}</div>`:'';
 const keepName=$('#gMyName')?$('#gMyName').value:null,keepTable=$('#gMyTable')?$('#gMyTable').value:null,keepCode=$('#gJoinCode')?$('#gJoinCode').value:null,focusId=document.activeElement&&document.activeElement.id;
 host.innerHTML=`<div class="g-card">
  <b>${m==='friends'?'👯 Friends room — live on every phone':'🏆 Table battle — all tables live'}</b>
  <p class="g-note">The host creates the room, friends join from their own phones with the code/link. Name${m==='table'?', table':''} and scores are visible to everyone live.</p>
  <div class="g-row">
   <input class="g-input" id="gMyName" placeholder="Your name" value="${esc(me.name)}" maxlength="24" style="flex:1;min-width:130px">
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
    ${joined?`<button class="g-btn" id="gRename">Name/table update</button>
    <div class="g-row" style="align-items:center"><span class="g-note"><b>Ludo colour:</b></span>
     ${VIZ.LUDO_COLS.map((c,i)=>{const mine=(state.players.find(p=>p.id===me.id)||{}).color===i;
       const taken=state.players.some(p=>p.id!==me.id&&p.color===i);
       return `<button class="g-colbtn" data-colorpick="${i}" ${taken?'disabled':''} style="background:${mine?'#fff1e3':'#fff'};border:2.5px solid ${mine?VIZ.LUDO_HEX[c]:'#e8d2ba'};color:#221610;padding:5px 7px;opacity:${taken?.35:1}" title="${c}${taken?' (taken)':''}"><span class="g-pin" style="width:26px">${VIZ.pawnSvg(c)}</span><small>${c}${mine?' ✓':''}</small></button>`}).join('')}
    </div>`:''}
    ${state.game&&leftGame?`<button class="g-btn primary" id="gRejoin">▶ Back to the game</button>`:''}
    ${!isHost&&!hostOnline?`<div class="g-card"><b>⚠️ Host is offline</b><p class="g-note">If the game has stopped, you can become the host.</p><button class="g-btn primary" id="gClaim">Become host</button></div>`:''}
    <p class="g-note">${isHost?'👑 You are the host — pick a game below, it will open on every phone.':'⏳ The host will start the game, it will open on your phone automatically.'}</p>`
   :'<p class="g-note">Connecting to the room… the player list will appear when the host is online.</p>'}`}
  </div>${leader}`;
 if(keepName!==null&&$('#gMyName'))$('#gMyName').value=keepName;
 if(keepTable!==null&&$('#gMyTable'))$('#gMyTable').value=keepTable;
 if(keepCode!==null&&$('#gJoinCode'))$('#gJoinCode').value=keepCode;
 if(focusId&&$('#'+focusId))$('#'+focusId).focus();
 const readMe=()=>{me.name=($('#gMyName').value||'').trim()||'Friend';const t=$('#gMyTable');if(t)me.table=t.value.trim();saveMe()};
 const cr=$('#gCreate');if(cr)cr.onclick=()=>{readMe();createRoom()};
 const jn=$('#gJoin');if(jn)jn.onclick=()=>{readMe();const v=$('#gJoinCode').value.trim().toUpperCase();
  if(v.length>=4)joinRoom(v);else alert('Enter the room code')};
 const cp=$('#gCopy');if(cp)cp.onclick=async()=>{try{await navigator.clipboard.writeText(inviteLink());cp.textContent='✅ Copied!'}catch(e){prompt('Copy the invite link:',inviteLink())}};
 const sh=$('#gShare');if(sh)sh.onclick=()=>{if(navigator.share)navigator.share({title:'Mud Coffee Games',text:'Join room '+room+'!',url:inviteLink()});else cp&&cp.click()};
 const lv=$('#gLeave');if(lv)lv.onclick=leaveRoom;
 const rn=$('#gRename');if(rn)rn.onclick=()=>{readMe();sendAction({type:'rename',name:me.name,table:me.table})};
 const rj=$('#gRejoin');if(rj)rj.onclick=()=>{leftGame=false;renderGame()};
 const cl=$('#gClaim');if(cl)cl.onclick=claimHost;
 $$('[data-colorpick]').forEach(b=>b.onclick=()=>sendAction({type:'colorPick',color:+b.dataset.colorpick}));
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
const WORDS=VIZ.DRAW_WORDS; // [word,category] — given by AI/system, not the host
const TRUTHS=['What is the strangest food you have ever eaten?','Who eats the most among your friends?','When did you last dodge the bill?','Tell us your most embarrassing café moment','Which dish would you never order?','Show the last food photo on your phone','What is the most expensive food you have eaten?','If this café were yours, what would be your first rule?'];
const DARES=['Sing a thank-you to the waiter','Say a dish name in a funny accent','Pour water for everyone at the table','Strike your best foodie pose for a photo','Name 10 menu dishes in 30 seconds','Act like one of your friends','Explain your order without speaking, only gestures','Give everyone one compliment'];
const QUIZ=[['Coffee beans come from which fruit?',['Cherry','Berry','Nut','Seed pod'],0],['Pizza originally comes from which country?',['France','Italy','Spain','Greece'],1],['What is the main ingredient in sushi?',['Noodles','Bread','Rice','Potato'],2],['Compared with coffee, tea has… caffeine?',['More','Less','The same','Zero'],1],['The croissant is famous from which country?',['Italy','Germany','France','Austria'],2],['Paneer is made from what?',['Curd','Milk','Cream','Butter'],1],['What is the most consumed drink in the world after water?',['Coffee','Tea','Cola','Juice'],1],['Nachos belong to which cuisine?',['Italian','Mexican','Thai','Japanese'],1],['What is the main flavour in tiramisu?',['Chocolate','Coffee','Vanilla','Strawberry'],1],['Avocado is also called what?',['Butter fruit','King fruit','Star fruit','Dragon fruit'],0],['About how many ml are in an espresso shot?',['10ml','30ml','100ml','250ml'],1],['What is added to biryani for fragrance?',['Saffron','Cocoa','Vanilla','Coffee'],0]];
let setupCfg={count:2,bots:true,color:0};
function startGame(id){
 if(!room||!state){alert('Create or join a room first');return}
 if(!isHost){alert('The host will start the game — please wait');return}
 if(id==='ludo'||id==='uno'){setupScreen(id);return}
 beginGame(id);
}
function setupScreen(id){
 const ents=entities(HS),joinedN=Math.min(ents.length,4);
 const myPicked=(HS.players.find(p=>p.id===me.id)||{}).color;
 if(myPicked!=null)setupCfg.color=myPicked;
 const taken=HS.players.filter(p=>p.id!==me.id&&p.color!=null).map(p=>p.color);
 shellSync(id==='ludo'?'🎲 Ludo':'🃏 Uno-type Cards',`
 <div class="g-setup">
  <div class="g-setuptitle">SELECT PLAYERS</div>
  ${[2,3,4].map(n=>`<button class="g-opt ${setupCfg.count===n?'on':''}" data-scount="${n}">
   <span class="g-radio">${setupCfg.count===n?'✓':''}</span> ${n} PLAYERS
   <small>${joinedN>=n?n+' from the room will play':joinedN+' joined'+(setupCfg.bots?', rest are Bots':', rest stay empty')}</small></button>`).join('')}
  <button class="g-opt ${setupCfg.bots?'on':''}" id="sBots"><span class="g-radio">${setupCfg.bots?'✓':''}</span> BOTS <small>Bots fill the empty seats</small></button>
  ${id==='ludo'?`<div class="g-setuptitle" style="margin-top:18px">SELECT YOUR COLOR</div>
  <div class="g-colpick">${VIZ.LUDO_COLS.map((c,i)=>`<button class="g-colbtn ${setupCfg.color===i?'on':''}" data-scolor="${i}" ${taken.includes(i)?'disabled style="opacity:.35"':''}>
   <span class="g-pin">${VIZ.pawnSvg(c)}</span>
   <span class="g-colring" style="border-color:${VIZ.LUDO_HEX[c]};background:${setupCfg.color===i?VIZ.LUDO_HEX[c]:'transparent'}">${setupCfg.color===i?'✓':''}</span>
   <small>${c}${taken.includes(i)?' taken':''}</small></button>`).join('')}</div>
  <p class="g-note" style="color:#bcd2ff">Friends can pick their colour in the lobby — no duplicates.</p>`:''}
  <div class="g-row" style="justify-content:center">
   <button class="g-btn" id="sSetupBack">⬅ Lobby</button>
   <button class="g-btn g-next" id="sSetupPlay">▶ PLAY</button></div>
 </div>`);
 $$('[data-scount]').forEach(b=>b.onclick=()=>{setupCfg.count=+b.dataset.scount;setupScreen(id)});
 $('#sBots').onclick=()=>{setupCfg.bots=!setupCfg.bots;setupScreen(id)};
 $$('[data-scolor]').forEach(b=>b.onclick=()=>{setupCfg.color=+b.dataset.scolor;
  sendAction({type:'colorPick',color:setupCfg.color});setupScreen(id)});
 $('#sSetupBack').onclick=()=>renderHub();
 $('#sSetupPlay').onclick=()=>beginGame(id);
}
function beginGame(id){
 const allEnts=entities(HS);
 let ents=allEnts.slice(0,4),botEnts=[];
 if(id==='ludo'||id==='uno'){
  ents=allEnts.slice(0,setupCfg.count);
  if(setupCfg.bots)while(ents.length+botEnts.length<setupCfg.count)
   botEnts.push({key:'bot'+(botEnts.length+1),label:'Bot '+(botEnts.length+1),members:[]});
 }
 const need={ludo:2,uno:2,draw:2,quiz:2}[id]||1;
 if(ents.length+botEnts.length<need){alert('This game needs at least '+need+' '+(HS.mode==='table'?'tables':'players')+'. Turn Bots ON or share the invite link!');return}
 stopFruit();stopBots();
 HS.game=id;leftGame=false;HS.coupon=HS.mode==='table'?HS.coupon:null;
 const playEnts=[...ents,...botEnts];
 const g={scores:playEnts.map(()=>0),winner:null,msg:'',awarded:false,
  entKeys:playEnts.map(e=>e.key),botEnts,names:playEnts.map(e=>e.label),
  isBot:playEnts.map(e=>!e.members.length)};
 if(id==='ludo'){
  const used=new Set([setupCfg.color]);const colors=playEnts.map((e,i)=>{
   if(i===0)return setupCfg.color;
   const picked=e.members.length?(HS.players.find(p=>p.id===e.members[0])||{}).color:null;
   if(picked!=null&&!used.has(picked)){used.add(picked);return picked}
   return null});
  colors.forEach((c,i)=>{if(c!=null)return;
   const rest=[1,2,3,0].map(k=>(setupCfg.color+k)%4).filter(x=>!used.has(x)); // clockwise board order
   colors[i]=rest[0];used.add(rest[0])});
  g.colors=colors;g.pos=playEnts.map(()=>[-1,-1,-1,-1]);g.turn=0;g.dice=0;
  g.lastRoll=playEnts.map(()=>1);g.sixStreak=0;g.ranks=[];g.rolling=false;g.moving=false;
  g.msg=g.names[0]+' to roll — tap the dice 🎲';
 }
 if(id==='uno'){const cols=['red','yellow','green','blue'];g.deck=[];
  cols.forEach(c=>{for(let n=0;n<=9;n++)g.deck.push({c,v:String(n)});['⊘','⇄','+2'].forEach(v=>g.deck.push({c,v}))});
  for(let i=0;i<4;i++){g.deck.push({c:'wild',v:'★'});g.deck.push({c:'wild',v:'+4'})}
  shuffle(g.deck);
  g.hands=playEnts.map(()=>Array.from({length:7},()=>g.deck.pop()));
  g.top=g.deck.pop();while(g.top.c==='wild'){g.deck.unshift(g.top);g.top=g.deck.pop()}
  g.turn=0;g.dir=1;g.drew=null;g.unoPending=-1;g.thinking=-1;g.fly=null;g.animating=false;g.botScheduled=false;g.msg=g.names[0]+' to play'}
 if(id==='draw'){g.drawer=0;g.round=0;const w=pick(WORDS);g.word=w[0];g.cat=w[1];g.blanks=w[0].replace(/[a-z]/gi,'_ ');g.endsAt=Date.now()+60000;g.strokes=[];g.chat=[];g.phase='draw';g.revealWord=null;g.msg='🤖 AI gave the word · '+entLabel(HS,0)+' is drawing'}
 if(id==='tambola'){g.called=[];g.marked=ents.map(()=>[]);g.tickets=ents.map(()=>{const rows=[Array(9).fill(0),Array(9).fill(0),Array(9).fill(0)];
   for(let r=0;r<3;r++)shuffle([0,1,2,3,4,5,6,7,8]).slice(0,5).forEach(c=>{let n;do{n=c===8?80+rnd(11):c*10+1+rnd(10)}while(rows.flat().includes(n));rows[r][c]=n});return rows});
  g.msg='The host will call the numbers'}
 if(id==='tod'){g.turn=0;g.prompt='';g.msg=entLabel(HS,0)+' — Truth or Dare?'}
 if(id==='penalty'){g.turn=0;g.shots=0;g.goals=0;g.last=null;g.msg=entLabel(HS,0)+' shooting — aim and SHOOT'}
 if(id==='fruit'){g.scores={};g.finished={};g.startsAt=Date.now()+3000;g.msg='Starting in 3 seconds!'}
 if(id==='quiz'){const qs=shuffle([...QUIZ]).slice(0,10);g.qs=qs.map(q=>({q:q[0],opts:q[1]}));g.answers=qs.map(q=>q[2]);g.qi=0;g.turn=0;g.msg=entLabel(HS,0)+' to answer'}
 HS.g=g;HS.msg='';broadcast();scheduleBots();
}
/* ---- Ludo host engine (humans + bots, animated steps broadcast live) ---- */
const LSTART=[0,13,26,39],LSAFE=[0,8,13,21,26,34,39,47];
function ludoMovable(g,ei){return g.pos[ei].map((v,t)=>({v,t})).filter(({v})=>v<56&&(v>=0||g.dice===6)&&v+g.dice<=56)}
function scheduleBots(){
 if(!isHost||!HS||!HS.g||HS.g.winner)return;
 const g=HS.g;
 if(HS.game==='ludo'&&g.isBot[g.turn]&&!g.rolling&&!g.moving&&!g.ranks.includes(g.turn))
  botLater(()=>{if(HS&&HS.g===g&&!g.winner&&g.isBot[g.turn])ludoRoll()},950);
 if(HS.game==='uno'&&g.isBot[g.turn]&&g.unoPending<0&&!g.animating&&!g.botScheduled){
  g.botScheduled=true;g.thinking=g.turn;g.msg=g.names[g.turn]+' is thinking…';broadcast();
  botLater(()=>{g.botScheduled=false;if(HS&&HS.g===g&&!g.winner&&g.isBot[g.turn]&&!g.animating)unoBotTurn()},VIZ.botThinkMs())}
}
function ludoRoll(){
 const g=HS.g;if(!g||g.rolling||g.moving||g.dice||g.winner)return;
 g.rolling=true;g.msg=g.names[g.turn]+' is rolling the dice…';broadcast();
 let ticks=0;
 const iv=setInterval(()=>{if(!HS||HS.g!==g){clearInterval(iv);return}
  g.dice=1+rnd(6);broadcast();
  if(++ticks>=7){clearInterval(iv);g.rolling=false;g.dice=1+rnd(6);
   g.lastRoll[g.turn]=g.dice;broadcast();ludoAfterRoll()}},90);
}
function ludoAfterRoll(){
 const g=HS.g,ei=g.turn;
 if(g.dice===6){g.sixStreak++;
  if(g.sixStreak>=3){g.msg='😱 Three 6s in a row! '+g.names[ei]+' loses the turn';
   g.dice=0;g.sixStreak=0;broadcast();
   botLater(()=>ludoNext(),1200);return}}
 else g.sixStreak=0;
 const mv=ludoMovable(g,ei);
 if(!mv.length){g.msg=g.names[ei]+' rolled '+g.dice+' — no move possible';broadcast();
  botLater(()=>ludoNext(),1100);return}
 g.msg=g.names[ei]+' rolled '+g.dice+(g.isBot[ei]?'':' — tap your token');
 broadcast();
 if(g.isBot[ei])botLater(()=>ludoMove(ludoAiPick(g,mv)),750);
}
function ludoAiPick(g,mv){const ei=g.turn,abs=(p,v)=>(v+LSTART[g.colors[p]])%52;
 let best=mv[0],bs=-1e9;
 mv.forEach(({v,t})=>{const dest=v<0?0:v+g.dice;let s=dest+Math.random()*6;
  if(dest>=56)s+=40;if(v<0)s+=22;if(dest>=51&&dest<56)s+=16;
  if(dest<51&&LSAFE.includes(abs(ei,dest)))s+=12;
  if(dest<51&&!LSAFE.includes(abs(ei,dest)))
   g.pos.forEach((pp,p)=>{if(p!==ei)pp.forEach(vv=>{
    if(vv>=0&&vv<51&&abs(p,vv)===abs(ei,dest))s+=46})});
  if(s>bs){bs=s;best={v,t}}});
 return best.t}
function ludoMove(t){
 const g=HS.g,ei=g.turn;if(!g.dice||g.moving||g.rolling)return;
 let v=g.pos[ei][t];if(v>=56||(v<0&&g.dice!==6)||v+g.dice>56)return;
 g.moving=true;const steps=v<0?1:g.dice;let done=0;
 const stepOnce=()=>{if(!HS||HS.g!==g)return;
  g.pos[ei][t]=g.pos[ei][t]<0?0:g.pos[ei][t]+1;done++;broadcast();
  if(done<steps){botLater(stepOnce,240);return}
  g.moving=false;ludoFinishMove(t)};
 stepOnce();
}
function ludoFinishMove(t){
 const g=HS.g,ei=g.turn,v=g.pos[ei][t],abs=(p,vv)=>(vv+LSTART[g.colors[p]])%52;
 let extra=g.dice===6,captured=false;
 if(v<51&&!LSAFE.includes(abs(ei,v)))
  g.pos.forEach((pp,p)=>{if(p!==ei)pp.forEach((vv,tt)=>{
   if(vv>=0&&vv<51&&abs(p,vv)===abs(ei,v)){g.pos[p][tt]=-1;extra=true;captured=true;
    g.msg='💥 '+g.names[ei]+' captured '+g.names[p]+'\'s pawn! Another turn'}})});
 if(v>=56){extra=true;if(!captured)g.msg='🏠 '+g.names[ei]+'\'s pawn is home! Another turn'}
 g.dice=0;
 if(g.pos[ei].every(x=>x>=56)&&!g.ranks.includes(ei)){
  g.ranks.push(ei);g.msg='🏆 '+g.names[ei]+' #'+g.ranks.length+' finish!';
  const active=g.names.map((_,i)=>i).filter(i=>!g.ranks.includes(i));
  if(active.length<=1){const rest=active.sort((a,b)=>
    g.pos[b].reduce((s,x)=>s+Math.max(0,x),0)-g.pos[a].reduce((s,x)=>s+Math.max(0,x),0));
   g.finalRanks=[...g.ranks,...rest];
   award(g,g.names[g.finalRanks[0]]);
   g.msg='🏆 '+g.names[g.finalRanks[0]]+' wins Ludo! Rankings: '+
    g.finalRanks.map((p,i)=>'#'+(i+1)+' '+g.names[p]).join(' · ');
   broadcast();return}
  broadcast();botLater(()=>ludoNext(),1100);return}
 if(!captured&&v<56)g.msg=extra?g.names[ei]+' gets another turn — tap the dice':'';
 broadcast();
 if(extra)scheduleBots();else ludoNext();
}
function ludoNext(){
 const g=HS.g;if(!g||g.winner)return;
 g.dice=0;g.sixStreak=0;
 do{g.turn=(g.turn+1)%g.names.length}while(g.ranks.includes(g.turn));
 g.msg=g.names[g.turn]+' to roll — tap the dice 🎲';broadcast();scheduleBots();
}
/* ---- Uno host engine (official-style rules, bots, UNO call) ---- */
const UCOLS=['red','yellow','green','blue'];
function unoCan(g,card){return card.c==='wild'||card.c===g.top.c||card.v===g.top.v}
function unoDrawCards(g,p,n){for(let i=0;i<n;i++){
 if(!g.deck.length){UCOLS.forEach(c=>{for(let k=0;k<=9;k++)g.deck.push({c,v:String(k)});
  ['⊘','⇄','+2'].forEach(v=>g.deck.push({c,v}))});
  for(let k=0;k<4;k++){g.deck.push({c:'wild',v:'★'});g.deck.push({c:'wild',v:'+4'})}
  shuffle(g.deck)}
 g.hands[p].push(g.deck.pop())}}
function unoAdvance(steps){
 const g=HS.g;if(!g||g.winner)return;
 g.turn=(g.turn+g.dir*steps+g.hands.length*2)%g.hands.length;g.drew=null;g.thinking=-1;g.botScheduled=false;
 g.msg=g.names[g.turn]+' to play';broadcast();scheduleBots();
}
function unoPlay(ei,i,color,skipFly){
 const g=HS.g;if(!g||g.winner||ei!==g.turn)return;
 if(g.drew&&g.drew.ei===ei&&g.drew.index!==i)return;
 const card=g.hands[ei][i];if(!card||!unoCan(g,card))return;
 if(!skipFly){
  if(g.animating)return;
  g.animating=true;g.thinking=-1;g.botScheduled=false;
  g.fly={id:Date.now()+'-'+Math.random().toString(36).slice(2,7),ei,index:i,card:{c:card.c,v:card.v}};
  g.msg=g.names[ei]+' plays '+card.v+'…';broadcast();
  botLater(()=>{if(HS&&HS.g===g){g.fly=null;g.animating=false;unoPlay(ei,i,color,true)}},720);
  return}
 g.fly=null;g.animating=false;
 g.hands[ei].splice(i,1);g.drew=null;
 if(card.c==='wild'){card.c=UCOLS.includes(color)?color:'red';
  g.msg=g.names[ei]+' Wild! Colour is '+card.c}
 g.prevTop=g.top;g.top=card;
 if(!g.hands[ei].length){
  const pts=c=>c.c==='wild'?50:['⊘','⇄','+2'].includes(c.v)?20:+c.v||0;
  g.scores[ei]=g.hands.reduce((s,h,p)=>p===ei?s:s+h.reduce((a,c)=>a+pts(c),0),0);
  award(g,g.names[ei]);
  g.msg='🏆 '+g.names[ei]+' wins Cards! '+g.scores[ei]+' points';
  broadcast();return}
 let steps=1,penalty=0;
 if(card.v==='⇄'){g.dir*=-1;steps=g.hands.length===2?2:1;g.msg='⇄ Reverse!'}
 if(card.v==='⊘'){steps=2;g.msg='⊘ Skip!'}
 if(card.v==='+2')penalty=2;
 if(card.v==='+4')penalty=4;
 if(penalty){const nxt=(g.turn+g.dir+g.hands.length)%g.hands.length;
  unoDrawCards(g,nxt,penalty);steps=2;
  g.msg=(card.v==='+4'?'Wild +4! ':'+2! ')+g.names[nxt]+' must pick up '+penalty+' cards'}
 if(g.hands[ei].length===1){
  if(g.isBot[ei]){
   if(Math.random()<.85)g.msg='🔥 '+g.names[ei]+' says UNO!';
   else{unoDrawCards(g,ei,2);g.msg='😂 '+g.names[ei]+' forgot to call UNO — +2 penalty'}
   broadcast();botLater(()=>unoAdvance(steps),800);return}
  g.unoPending=ei;g.msg='⚡ '+g.names[ei]+' has one card left — tap UNO!';
  broadcast();
  botLater(()=>{if(HS&&HS.g===g&&g.unoPending===ei){g.unoPending=-1;
    unoDrawCards(g,ei,2);g.msg='😱 '+g.names[ei]+' forgot to call UNO — +2 penalty';
    broadcast();botLater(()=>unoAdvance(steps),900)}},3300);
  g.pendingSteps=steps;return}
 broadcast();botLater(()=>unoAdvance(steps),650);
}
function unoDrawTurn(ei){
 const g=HS.g;if(!g||g.winner||ei!==g.turn||g.drew)return;
 unoDrawCards(g,ei,1);const di=g.hands[ei].length-1;
 if(unoCan(g,g.hands[ei][di])){
  if(g.isBot[ei]){g.msg=g.names[ei]+' picked a card and played it';broadcast();
   botLater(()=>unoBotPlay(di),420)}
  else{g.drew={ei,index:di};
   g.msg='The picked card can be played — play it or Pass';broadcast()}}
 else{g.msg=g.names[ei]+' picked a card, it did not work';broadcast();
  botLater(()=>unoAdvance(1),900)}
}
function unoBotPlay(i){
 const g=HS.g,ei=g.turn,hand=g.hands[ei];
 if(hand[i].c==='wild'){const counts={};
  hand.forEach(c=>{if(c.c!=='wild')counts[c.c]=(counts[c.c]||0)+1});
  unoPlay(ei,i,Object.entries(counts).sort((a,b)=>b[1]-a[1])[0]?.[0]||'red')}
 else unoPlay(ei,i);
}
function unoBotTurn(){
 const g=HS.g,ei=g.turn,hand=g.hands[ei];
 const idxs=hand.map((c,i)=>unoCan(g,c)?i:-1).filter(i=>i>=0);
 if(!idxs.length){unoDrawTurn(ei);return}
 const score=c=>c.v==='+4'?5:c.v==='+2'?4:['⊘','⇄'].includes(c.v)?3:c.c==='wild'?-2:1;
 idxs.sort((a,b)=>score(hand[b])-score(hand[a]));
 unoBotPlay(Math.random()<.12?pick(idxs):idxs[0]);
}
function endGame(){stopFruit();stopBots();if(isHost&&HS){HS.game=null;HS.g=null;HS.msg='Lobby — the host will choose the next game';broadcast()}else{leftGame=true;renderHub()}}
function award(g,label){
 if(g.awarded)return;g.awarded=true;g.winner=label;
 if(HS.mode==='table'){HS.leader[label]=(HS.leader[label]||0)+100;
  HS.coupon='MUD-'+Math.random().toString(36).slice(2,7).toUpperCase()}
}
/* Draw & Guess round loop: draw -> reveal (word shown) -> next drawer, new word.
   Host advances after a short pause; clients also send drawNext as a backup. */
function drawAdvance(){
 const g=HS&&HS.g;if(!g||HS.game!=='draw'||g.phase!=='reveal'||g.winner)return;
 const ents=entities(HS);g.round++;
 if(g.round>=ents.length*2){const wi=g.scores.indexOf(Math.max(...g.scores));
  award(g,entLabel(HS,wi));g.phase='done';
  g.msg='🏆 Final scores: '+ents.map((e,i)=>e.label+' '+g.scores[i]).join(' · ')+' — '+entLabel(HS,wi)+' wins Draw & Guess!';broadcast();return}
 g.drawer=g.round%ents.length;
 let w=pick(WORDS);while(w[0]===g.word)w=pick(WORDS); // new word, never the same twice
 g.word=w[0];g.cat=w[1];g.blanks=w[0].replace(/[a-z]/gi,'_ ');
 g.strokes=[];g.chat=[];g.phase='draw';g.revealWord=null;g.endsAt=Date.now()+60000;
 g.msg='🤖 AI gave a new word · '+entLabel(HS,g.drawer)+' is drawing';broadcast();
}
function drawReveal(correct,byName){
 const g=HS.g;if(g.phase!=='draw'||g.winner)return;
 g.phase='reveal';g.revealWord=g.word;g.endsAt=Date.now()+3000;
 g.msg=correct?('✅ Correct! '+byName+' guessed it — word was "'+g.word+'" (+50 each)')
              :('⏰ Time up! Word was "'+g.word+'"');
 broadcast();botLater(()=>{if(HS&&HS.g===g)drawAdvance()},3000);
}
function gameAction(a,p){
 const g=HS.g;if(!g||!HS.game)return;
 const ents=entities(HS),ei=ents.findIndex(e=>e.members.includes(p.id));
 if(ei<0)return;
 const label=ents[ei].label;
 if(g.winner&&a.type!=='endGame')return;
 if(a.type==='endGame'){if(p.id===HS.hostId){HS.game=null;HS.g=null;HS.msg='Lobby — the host will choose the next game';broadcast()}return}
 if(HS.game==='ludo'){
  if(ei!==g.turn||g.winner||g.isBot[ei])return;
  if(a.type==='roll')ludoRoll();
  if(a.type==='move'&&Number.isInteger(a.token)&&a.token>=0&&a.token<=3)ludoMove(a.token);
 }
 if(HS.game==='uno'){
  if(g.winner)return;
  if(a.type==='unoCall'&&g.unoPending===ei){g.unoPending=-1;
   g.msg='🔥 '+g.names[ei]+' says UNO!';broadcast();
   const steps=g.pendingSteps||1;botLater(()=>unoAdvance(steps),700);return}
  if(ei!==g.turn||g.isBot[ei]||g.unoPending>=0||g.animating)return;
  if(a.type==='draw')unoDrawTurn(ei);
  if(a.type==='pass'&&g.drew&&g.drew.ei===ei){g.msg=g.names[ei]+' passed';unoAdvance(1)}
  if(a.type==='play'&&Number.isInteger(a.index))unoPlay(ei,a.index,a.color);
 }
 if(HS.game==='draw'){
  if(a.type==='stroke'&&g.phase==='draw'&&ei===g.drawer&&Array.isArray(a.points)){
   g.strokes.push(a.points.slice(0,60).map(pt=>Array.isArray(pt)?[Math.max(0,Math.min(1,+pt[0]||0)),Math.max(0,Math.min(1,+pt[1]||0))]:[0,0]));if(g.strokes.length>300)g.strokes=g.strokes.slice(-300);broadcast()}
  if(a.type==='clearDraw'&&g.phase==='draw'&&ei===g.drawer){g.strokes=[];broadcast()}
  if(a.type==='guess'&&g.phase==='draw'&&ei!==g.drawer){const text=String(a.text||'').slice(0,60);if(!text)return;
   const correct=text.trim().toLowerCase()===g.word;
   g.chat.push({from:p.name,text,correct});if(g.chat.length>40)g.chat=g.chat.slice(-40);
   if(correct){g.scores[ei]+=50;g.scores[g.drawer]+=50;drawReveal(true,p.name)}
   else broadcast()}
  if(a.type==='drawTimeout'&&p.id===HS.hostId&&g.phase==='draw'&&!g.winner&&Date.now()>=(g.endsAt||0)-1500)drawReveal(false);
  if(a.type==='drawNext'&&p.id===HS.hostId&&g.phase==='reveal'&&Date.now()>=(g.endsAt||0)-500)drawAdvance();
 }
 if(HS.game==='tambola'){
  if(a.type==='call'&&p.id===HS.hostId&&g.called.length<90){let n;do{n=1+rnd(90)}while(g.called.includes(n));
   g.called.push(n);g.msg='Number '+n+'!';broadcast()}
  if(a.type==='mark'){const n=a.n;if(!g.called.includes(n))return;
   const arr=g.marked[ei];const i=arr.indexOf(n);i>=0?arr.splice(i,1):arr.push(n);broadcast()}
  if(a.type==='claim'){const nums=g.tickets[ei].flat().filter(Boolean);
   if(nums.every(n=>g.called.includes(n)&&g.marked[ei].includes(n))){award(g,label);g.msg=label+' — Full House!'}
   else g.msg='❌ '+label+' — not a full house yet ('+g.marked[ei].length+'/15)';
   broadcast()}
 }
 if(HS.game==='tod'){
  if(ei!==g.turn)return;
  if(a.type==='todPick'&&!g.prompt){g.prompt=a.kind==='dare'?'🔥 '+pick(DARES):'🤔 '+pick(TRUTHS);broadcast()}
  if(a.type==='todDone'&&g.prompt){g.prompt='';g.turn=(g.turn+1)%ents.length;g.msg=entLabel(HS,g.turn)+' — Truth or Dare?';broadcast()}
 }
 if(HS.game==='penalty'){
  if(ei!==g.turn||a.type!=='kick'||g.winner)return;
  const z=a.zone;if(!Number.isInteger(z)||z<0||z>8)return;const edge=[1,3,5,7].includes(z);
  const saved=Math.random()<(z===4?.8:edge?.55:.42);
  const keeper=saved?z:pick([0,1,2,3,4,5,6,7,8].filter(k=>k!==z));
  const aimX=Math.max(4,Math.min(96,+a.aimX||18+(z%3)*32)),aimY=Math.max(6,Math.min(94,+a.aimY||16+Math.floor(z/3)*22));
  g.last={zone:z,keeper,saved,aimX,aimY,by:label,ts:Date.now()};
  if(!saved)g.goals++;g.shots++;g.msg=saved?'🧤 SAVED! The keeper stopped it':'⚽ GOAL! '+label;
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
  g.msg=correct?'✅ '+label+' correct +10':'❌ Wrong! Correct: '+g.qs[g.qi].opts[g.answers[g.qi]];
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
 ${state.mode==='table'&&state.coupon?`<div class="g-coupon">🎁 Winner coupon<br>${esc(state.coupon)}<br><small>Owner confirms at billing</small></div>`:''}
 ${isHost?`<div class="g-row" style="justify-content:center"><button class="g-btn primary" id="gRematch">Rematch</button><button class="g-btn" id="gLobby">Lobby</button></div>`:'<p class="g-note">The host will choose rematch or lobby</p>'}</div>`;
}
function bindWinner(){const r=$('#gRematch');if(r)r.onclick=()=>beginGame(state.game);
 const l=$('#gLobby');if(l)l.onclick=()=>sendAction({type:'endGame'})}
function pills(items){return `<div class="g-score">${items.join('')}</div>`}
function renderGame(){
 if(!state||!state.game)return;
 const g=state.g||{},ents=entities(state),ei=myEntity(state),game=state.game;
 if(game==='fruit'&&!g.winner){renderFruit(g,ents);return}
 let body='';
 if(game==='ludo'){
  const movable=g.dice&&ei===g.turn&&!g.moving&&!g.rolling
   ?new Set(g.pos[ei].map((v,t)=>({v,t})).filter(({v})=>v<56&&(v>=0||g.dice===6)&&v+g.dice<=56).map(({t})=>ei+'-'+t))
   :new Set();
  const corner=i=>{const isTurn=g.turn===i&&!g.ranks.includes(i);
   return `<div class="g-corner ${isTurn?'turn':''}" data-player="${i}" data-color="${VIZ.LUDO_COLS[g.colors[i]]}" style="--pc:${VIZ.LUDO_HEX[VIZ.LUDO_COLS[g.colors[i]]]};border-color:${isTurn?VIZ.LUDO_HEX[VIZ.LUDO_COLS[g.colors[i]]]:'#e8d2ba'}">
    <span class="g-cpin">${VIZ.pawnSvg(VIZ.LUDO_COLS[g.colors[i]])}</span>
    <span class="g-cname">${esc(g.names[i])}${i===ei?' (you)':''}${g.ranks.includes(i)?' 🏅#'+(g.ranks.indexOf(i)+1):''}<small>home ${g.pos[i].filter(v=>v>=56).length}/4</small></span>
    <button class="g-dicebox ${g.rolling&&isTurn?'rolling':''}" data-sdice="${i}"
     ${i===ei&&isTurn&&!g.dice&&!g.rolling&&!g.moving&&!g.winner?'':'disabled'} aria-label="${esc(g.names[i])} dice">${VIZ.diceFace(isTurn&&g.dice?g.dice:(g.lastRoll||[])[i])}</button>
   </div>`};
  const at=q=>{const i=g.colors.indexOf(q);return i>=0?corner(i):'<span class="g-corner-empty"></span>'};
  body=`<div class="g-corners">${at(0)}${at(1)}</div>
  <div class="g-ludowrap">${VIZ.ludoBoard(g.pos,g.turn,movable,g.colors)}</div>
  <div class="g-corners">${at(3)}${at(2)}</div>
  <p class="g-msg" style="text-align:center">${esc(g.msg||'')}</p>
  <p class="g-note" style="text-align:center">6 = pawn out + extra turn · capture/finish also gives an extra turn · ★ safe · three 6s in a row = turn lost</p>`
  +winnerHtml(g);
  shellSync(TITLES[game],body);
  const db=$('[data-sdice="'+ei+'"]');if(db&&!db.disabled)db.onclick=()=>sendAction({type:'roll'});
  $$('.g-pawn.movable').forEach(el=>el.onclick=()=>sendAction({type:'move',token:+el.dataset.t}));
 }
 if(game==='uno'){
  const hand=priv.hand||[],can=c=>c.c==='wild'||c.c===g.top.c||c.v===g.top.v;
  const drewMine=g.drew&&g.drew.ei===ei;
  body=VIZ.unoTable({ps:g.names,counts:g.names.map((_,i)=>g.handCounts?g.handCounts[i]:0),
   turn:g.turn,dir:g.dir,top:g.top,prev:g.prevTop||null,hand,
   playable:hand.map((c,i)=>ei===g.turn&&can(c)&&!g.winner&&!g.animating&&(!drewMine||i===g.drew.index)),
   my:ei,msg:g.msg||'',thinking:g.thinking,hideHandIndex:g.fly&&g.fly.ei===ei?g.fly.index:-1,
   canDraw:ei===g.turn&&!g.winner&&!drewMine&&g.unoPending<0&&!g.animating,
   spectate:ei<0,
   extraHtml:g.unoPending===ei?'<button class="g-unobtn" id="sUno">UNO!</button>':''})
  +(drewMine?`<div class="g-row" style="justify-content:center">
     <span class="g-pill on">Tap the picked card if it can be played</span>
     <button class="g-btn dark" id="sPass">Pass ➜</button></div>`:'')
  +`<div id="sWild"></div>`+winnerHtml(g);
  shellSync(TITLES[game],body);
  if(g.fly){const table=$('.g-utable');
   const from=g.fly.ei===ei?$('.g-uhandwrap'):$('[data-player="'+g.fly.ei+'"]');
   if(table&&from&&!table.querySelector('.g-ufly')){
    const now=Date.now();
    if(lastFlyId!==g.fly.id){lastFlyId=g.fly.id;flyStartedAt=now}
    const elapsed=now-flyStartedAt;
    if(elapsed<620)VIZ.unoFly(table,from,g.fly.card,g.fly.ei!==ei,null,Math.max(180,700-elapsed))}}
  const dr=$('#uDrawPile');if(dr)dr.onclick=()=>sendAction({type:'draw'});
  const pa=$('#sPass');if(pa)pa.onclick=()=>sendAction({type:'pass'});
  const ub=$('#sUno');if(ub)ub.onclick=()=>sendAction({type:'unoCall'});
  $$('.g-uhandfan .g-ucard').forEach(b=>b.onclick=()=>{const i=+b.dataset.i;
   if(hand[i].c==='wild'){$('#sWild').innerHTML=`<div class="g-wildoverlay"><p class="g-msg" style="color:#fff">Choose a colour:</p><div class="g-uwildpick">${['red','yellow','green','blue'].map(c=>`<button data-col="${c}" style="background:${{red:'#e03131',yellow:'#f5b301',green:'#2f9e44',blue:'#1971c2'}[c]}" aria-label="${c}"></button>`).join('')}</div></div>`;
    $$('#sWild [data-col]').forEach(x=>x.onclick=()=>sendAction({type:'play',index:i,color:x.dataset.col}))}
   else sendAction({type:'play',index:i})});
 }
 if(game==='draw'){
  const isDrawer=ei===g.drawer,phase=g.phase||'draw';
  // Partial update ONLY within the same round/drawer/phase: don't rebuild on
  // every stroke/chat (guess input would lose focus). A new round, drawer or
  // reveal MUST fully rebuild, otherwise the new drawer keeps the old screen.
  const roundKey=[g.round,g.drawer,phase].join('|');
  const existingCv=$('#sDrawCv');
  if(existingCv&&phase==='draw'&&drawRoundKey===roundKey&&isDrawer&&!g.winner){
   const wb=$('#sWord');if(wb&&priv.word)wb.innerHTML='🤖 AI gave the word · '+esc(priv.cat||g.cat||'')+'<br><b>'+esc(priv.word)+'</b>';
   const chat=$('#sChat');if(chat)chat.innerHTML='<b>Guesses</b>'+((g.chat||[]).slice(-12).map(c=>`<p class="g-note" style="margin:4px 0">${c.correct?'✅':'💬'} <b>${esc(c.from)}:</b> ${esc(c.text)}</p>`).join('')||'<p class="g-note">No guesses yet</p>');
   return;
  }
  if(existingCv&&phase==='draw'&&drawRoundKey===roundKey&&!isDrawer&&!g.winner&&$('#sGuess')){
   const ctx2=existingCv.getContext('2d');
   ctx2.clearRect(0,0,existingCv.width,existingCv.height);
   ctx2.lineWidth=5*devicePixelRatio;ctx2.lineCap='round';ctx2.strokeStyle='#221610';
   (g.strokes||[]).forEach(line=>{ctx2.beginPath();line.forEach((pt,i)=>{const x=pt[0]*existingCv.width,y=pt[1]*existingCv.height;i?ctx2.lineTo(x,y):ctx2.moveTo(x,y)});ctx2.stroke()});
   const chat=$('#sChat');if(chat)chat.innerHTML='<b>Guesses</b>'+((g.chat||[]).slice(-12).map(c=>`<p class="g-note" style="margin:4px 0">${c.correct?'✅':'💬'} <b>${esc(c.from)}:</b> ${esc(c.text)}</p>`).join('')||'<p class="g-note">No guesses yet</p>');
   return;
  }
  body=pills(ents.map((e,i)=>`<span class="g-pill ${g.drawer===i?'on':''}">${i===g.drawer?'✏️':'💬'} ${esc(e.label)} ${g.scores[i]||0}</span>`))
  +`<p class="g-msg">${esc(g.msg||'')}</p>
  ${phase==='reveal'?`<div class="g-card g-reveal"><div class="g-big">${esc(g.msg||'')}</div><p class="g-note">Scores: ${ents.map((e,i)=>esc(e.label)+' '+(g.scores[i]||0)).join(' · ')}<br>Next drawer coming up…</p></div>`
   :isDrawer?`<div class="g-wordbanner" id="sWord">🤖 AI gave the word · ${esc(priv.cat||g.cat||'')}<br><b>${esc(priv.word||'word is coming…')}</b></div>`
   :`<p class="g-blanks">${esc(g.blanks||'_ _ _')}</p><p class="g-note" style="text-align:center">Category: ${esc(g.cat||'')} · 🤖 AI gave the word</p>`}
  <div class="g-score"><span class="g-pill on" id="sDrawTime">60s</span></div>
  <canvas class="g-canvas g-draw" id="sDrawCv"></canvas>
  ${phase!=='draw'?`<p class="g-note" style="text-align:center">${phase==='reveal'?'Next round starting…':''}</p>`
  :isDrawer?`<div class="g-row"><button class="g-btn" id="sClear">Clear</button><span class="g-note">Draw — it shows live on every phone</span></div>`
  :`<div class="g-row"><input class="g-input" id="sGuess" placeholder="Type your guess" style="flex:1"><button class="g-btn primary" id="sGuessBtn">Guess</button></div>`}
  <div class="g-card" id="sChat"><b>Guesses</b>${(g.chat||[]).slice(-12).map(c=>`<p class="g-note" style="margin:4px 0">${c.correct?'✅':'💬'} <b>${esc(c.from)}:</b> ${esc(c.text)}</p>`).join('')||'<p class="g-note">No guesses yet</p>'}</div>`
  +winnerHtml(g);
  const keepGuess=$('#sGuess')?$('#sGuess').value:'';
  drawRoundKey=roundKey;
  shellSync(TITLES[game],body);
  if(g.endsAt&&!g.winner){const endsAt=g.endsAt;
   const tick=setInterval(()=>{const el=$('#sDrawTime');
    if(!el||!state||state.game!=='draw'||state.g.endsAt!==endsAt){clearInterval(tick);return}
    const left=Math.max(0,Math.ceil((endsAt-Date.now())/1000));el.textContent=left+'s';
    if(left<=0){clearInterval(tick);if(isHost)sendAction({type:phase==='reveal'?'drawNext':'drawTimeout'})}},500)}
  if(keepGuess&&$('#sGuess'))$('#sGuess').value=keepGuess;
  const cv=$('#sDrawCv'),ctx=cv.getContext('2d');
  cv.width=cv.clientWidth*devicePixelRatio;cv.height=cv.clientHeight*devicePixelRatio;
  ctx.lineWidth=5*devicePixelRatio;ctx.lineCap='round';ctx.strokeStyle='#221610';
  (g.strokes||[]).forEach(line=>{ctx.beginPath();line.forEach((pt,i)=>{const x=pt[0]*cv.width,y=pt[1]*cv.height;i?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.stroke()});
  if(isDrawer&&phase==='draw'&&!g.winner){let drawing=false,buf=[],lastSend=0;
   const pt=e=>[+(e.offsetX/cv.clientWidth).toFixed(3),+(e.offsetY/cv.clientHeight).toFixed(3)];
   const flush=()=>{if(buf.length){sendAction({type:'stroke',points:buf});buf=[]}};
   cv.onpointerdown=e=>{drawing=true;buf=[pt(e)];ctx.beginPath();ctx.moveTo(e.offsetX*devicePixelRatio,e.offsetY*devicePixelRatio)};
   cv.onpointermove=e=>{if(!drawing)return;buf.push(pt(e));ctx.lineTo(e.offsetX*devicePixelRatio,e.offsetY*devicePixelRatio);ctx.stroke();
    if(Date.now()-lastSend>120){lastSend=Date.now();flush();buf=[pt(e)]}};
   cv.onpointerup=()=>{drawing=false;flush()};
   $('#sClear').onclick=()=>sendAction({type:'clearDraw'});
  }
  const gb=$('#sGuessBtn');if(gb){const send=()=>{const inp=$('#sGuess');const v=inp.value.trim();if(v){inp.value='';sendAction({type:'guess',text:v})}};
   gb.onclick=send;$('#sGuess').onkeydown=e=>{if(e.key==='Enter')send()}}
 }
 if(game==='tambola'){
  const ticket=priv.ticket||[],marked=(g.marked&&g.marked[ei])||[],last=g.called[g.called.length-1];
  body=`<div class="g-card"><div class="g-tbig">
   <div><div class="g-note">Host called the number</div><div class="g-tnum-big">${last||'—'}</div></div>
   <div>${isHost?`<button class="g-btn primary" id="sCall" ${g.called.length>=90||g.winner?'disabled':''} style="font-size:17px;padding:15px 22px">📣 Call next number</button>`:'<span class="g-pill">Host is the caller — the number shows big above</span>'}
   <p class="g-note">${g.called.length}/90 numbers called</p></div></div>
   <div class="g-thist">${g.called.slice(-10).map((n,i,a)=>`<span class="${i===a.length-1?'last':''}">${n}</span>`).join('')||'<span>—</span>'}</div></div>
   <p class="g-msg" style="text-align:center">${esc(g.msg||'')}</p>
   ${pills(ents.map((e,i)=>`<span class="g-pill ${i===ei?'on':''}">${esc(e.label)} · marked ${(g.marked[i]||[]).length}/15</span>`))}
   <div class="g-card"><b>Your ticket</b>
   <div class="g-tambola">${ticket.flat().map(n=>n?`<button class="g-tnum ${marked.includes(n)?'mark':''}" data-n="${n}">${n}</button>`:'<span class="g-tnum blank"></span>').join('')||'<p class="g-note">Loading your ticket…</p>'}</div>
   <button class="g-btn primary" id="sClaim">Claim Full House</button></div>`+winnerHtml(g);
  shellSync(TITLES[game],body);
  const c=$('#sCall');if(c)c.onclick=()=>sendAction({type:'call'});
  $$('.g-tnum[data-n]').forEach(b=>b.onclick=()=>{const n=+b.dataset.n;
   if(!g.called.includes(n)){alert(n+' has not been called yet!');return}sendAction({type:'mark',n})});
  $('#sClaim').onclick=()=>sendAction({type:'claim'});
 }
 if(game==='tod'){
  body=`<div class="g-card" style="text-align:center"><div class="g-big">🎯 ${esc(entLabel(state,g.turn))}</div>
  ${g.prompt?`<p class="g-msg" style="font-size:22px">${esc(g.prompt)}</p>
   ${ei===g.turn?'<button class="g-btn primary" id="sTodDone">Done — next player</button>':'<p class="g-note">Wait for them to finish</p>'}`
  :ei===g.turn?`<div class="g-row" style="justify-content:center"><button class="g-btn primary" id="sTruth">Truth</button><button class="g-btn dark" id="sDare">Dare</button></div>`
  :'<p class="g-note">They are choosing Truth or Dare…</p>'}</div>`;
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
  +`<p class="g-note" style="text-align:center">${myTurn?'Drag on the goal to aim 🎯':esc(entLabel(state,g.turn))+' is shooting — watch the keeper dive live'}</p>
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
  +(q?`<div class="g-card"><p class="g-note">Question ${g.qi+1}/${g.qs.length} · ${esc(entLabel(state,g.turn))} to answer</p>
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
 <p class="g-note">Swipe to slice the fruits. <b>Fruit +10, bomb −30.</b> Everyone's scores sync live!</p>`);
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
   const b=$('#gBody');if(b)b.innerHTML=`<div class="g-card" style="text-align:center"><div class="g-big">🍉 Score ${score}</div><p class="g-msg">Wait for the other players to finish… scores are coming in live</p><div class="g-score" id="sFruitScores"></div></div>`;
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
