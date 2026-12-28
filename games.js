/* Mud Coffee Games v3 — lazy-loaded on Play tap. Solo AI local/offline; Friends/Table real multi-phone sync via games-sync.js (MQTT, loaded only for multiplayer). */
(function(){
'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rnd=n=>Math.floor(Math.random()*n), pick=a=>a[rnd(a.length)], shuffle=a=>a.sort(()=>Math.random()-.5);
let mode='solo', room=localStorage.getItem('mudRoom')||'', names=['You','Friend 2','Friend 3','Friend 4','Friend 5','Friend 6'], tables=['Table 3','Table 7','Table 5','Table 9'];
let timers=[], raf=null, overlayOpen=false;
function stopAll(){timers.forEach(clearInterval);timers=[];if(raf)cancelAnimationFrame(raf);raf=null}
function later(fn,ms){const t=setTimeout(fn,ms);timers.push(t);return t}
function every(fn,ms){const t=setInterval(fn,ms);timers.push(t);return t}
const ICON={ludo:'🎲',fruit:'🍉',uno:'🃏',penalty:'⚽',g2048:'🧩',draw:'✏️',tambola:'🎟️',tod:'🔥',quiz:'🧠'};
const SOLO=[['ludo','Ludo vs AI','Race 2 tokens home. Smart AI, fair fight.'],['fruit','Fruit Slice','Slice fruits, dodge bombs, beat AI score.'],['uno','Cards vs AI','Uno-type colour cards vs AI.'],['penalty','Penalty Shootout','5 shots, then defend vs AI.'],['g2048','2048 Puzzle','Swipe and merge to 2048.'],['draw','Draw & Guess vs AI','AI word dega — draw karo, AI guess karega.']];
const FRIENDS=[['ludo','Ludo','2–4 friends, sab ke phone pe live'],['uno','Uno-type Cards','2–4 friends, sab ke phone pe live'],['draw','Draw & Guess','Skribbl-type drawing + guessing'],['tambola','Tambola','Tickets + caller for the group'],['tod','Truth or Dare','Café Edition, safe & funny'],['penalty','Penalty Tournament','Everyone shoots, champion wins'],['fruit','Fruit Slice Battle','Take turns, highest score wins']];
const TABLE=[['tambola','Tambola','All tables, one caller'],['ludo','Ludo Table Battle','Table teams race home'],['fruit','Fruit Slice Score Race','Table total score race'],['penalty','Penalty Tournament','Table champion vs champion'],['draw','Draw & Guess Table','One table draws, other guesses'],['quiz','Quiz Battle','Table vs table questions'],['uno','Uno Table War','Table teams, card war']];
let syncLoading=false,syncCbs=[];
function loadSync(cb){if(cb)syncCbs.push(cb);
 if(window.MudSync){syncCbs.splice(0).forEach(f=>f());window.MudSync.renderHub();return}
 if(syncLoading)return;syncLoading=true;
 const loadJs=(src,ok,err)=>{const j=document.createElement('script');j.src=src;j.onload=ok;j.onerror=err;document.body.appendChild(j)};
 const fail=()=>{syncLoading=false;syncCbs=[];const el=$('#gSync');if(el)el.innerHTML='<div class="g-card"><b>Sync load nahi hua</b><p class="g-note">Internet check karke Friends tab dobara dabao.</p></div>'};
 const loadSyncFile=()=>loadJs('/games-sync.js',()=>{syncLoading=false;syncCbs.splice(0).forEach(f=>f());if(mode!=='solo'&&window.MudSync)window.MudSync.renderHub()},fail);
 if(window.mqtt)loadSyncFile();
 else loadJs('https://unpkg.com/mqtt@5.10.1/dist/mqtt.min.js',loadSyncFile,
  ()=>loadJs('https://cdnjs.cloudflare.com/ajax/libs/mqtt/5.10.1/mqtt.min.js',loadSyncFile,fail));
}
function open(){
 overlayOpen=true;
 const hm=location.hash.match(/play=([A-Za-z0-9]{4,8})/),mm=location.hash.match(/mode=(friends|table)/);
 if(hm){room=hm[1].toUpperCase();mode=mm?mm[1]:'friends'}
 if($('#gamesOverlay')){$('#gamesOverlay').style.display='block';hub();return}
 const d=document.createElement('div');d.id='gamesOverlay';document.body.appendChild(d);document.body.style.overflow='hidden';hub();
}
function close(){overlayOpen=false;stopAll();const d=$('#gamesOverlay');if(d)d.style.display='none';document.body.style.overflow=''}
function shell(title,sub,body){
 overlayOpen=true;stopAll();const d=$('#gamesOverlay');d.style.display='block';
 d.innerHTML=`<div class="g-wrap"><div class="g-head"><button class="g-btn" id="gBack">← Games</button><h2>${esc(title)}<small>${esc(sub||'While your food is being made ☕')}</small></h2><button class="g-btn dark" id="gClose">✕</button></div><div id="gBody">${body}</div></div>`;
 $('#gClose').onclick=close;$('#gBack').onclick=hub;d.scrollTop=0;
}
function hub(){
 overlayOpen=true;stopAll();const list=mode==='solo'?SOLO:mode==='friends'?FRIENDS:TABLE;
 const d=$('#gamesOverlay');d.style.display='block';document.body.style.overflow='hidden';
 d.innerHTML=`<div class="g-wrap"><div class="g-head"><h2>🎮 Play while you wait<small>Food ~15 min? Game on. No lag, solo works offline after load.</small></h2><button class="g-btn dark" id="gClose">✕ Menu</button></div>
 <div class="g-tabs">${[['solo','🧍 Solo vs AI'],['friends','👯 Friends'],['table','🏆 Table vs Table']].map(([m,l])=>`<button data-mode="${m}" class="${mode===m?'on':''}">${l}</button>`).join('')}</div>
 ${mode!=='solo'?`<div id="gSync"><div class="g-card"><b>📡 Multi-phone sync load ho raha hai…</b><p class="g-note">Room code share karo, dost apne phone se join karenge — sab live sync.</p></div></div>`:''}
 <div class="g-grid">${list.map(([id,t,s])=>`<button class="g-game" data-game="${id}"><span class="g-ico">${ICON[id]}</span><b>${t}</b><span>${s}</span></button>`).join('')}</div>
 ${mode==='table'?leaderHtml():''}
 <p class="g-note">🏆 Winner coupon is a demo code in v1 — café owner confirms it at billing.</p></div>`;
 $('#gClose').onclick=close;
 $$('#gamesOverlay [data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;hub()});
 $$('#gamesOverlay [data-game]').forEach(b=>b.onclick=()=>{if(mode==='solo')start(b.dataset.game);else if(window.MudSync)window.MudSync.startGame(b.dataset.game);else loadSync(()=>window.MudSync&&window.MudSync.startGame(b.dataset.game))});
 if(mode!=='solo')loadSync();
}
function saveNames(){$$('.g-name').forEach(inp=>{if(mode==='friends')names[+inp.dataset.i]=inp.value.trim()||names[+inp.dataset.i];else tables[+inp.dataset.i]=inp.value.trim()||tables[+inp.dataset.i]})}
function players(){saveNames();return mode==='solo'?['You','AI Dost']:mode==='friends'?names.filter(Boolean):tables.filter(Boolean)}
function leaderData(){try{return JSON.parse(localStorage.getItem('mudLeader')||'{}')}catch{return{}}}
function addScore(name,pts){const d=leaderData();d[name]=(d[name]||0)+pts;localStorage.setItem('mudLeader',JSON.stringify(d))}
function leaderHtml(){const d=leaderData(),rows=Object.entries(d).sort((a,b)=>b[1]-a[1]).slice(0,8);
 return `<div class="g-card"><b>🏆 Table Leaderboard</b>${rows.length?`<table class="g-leader"><tr><th>Table</th><th>Points</th></tr>${rows.map(([n,p])=>`<tr><td>${esc(n)}</td><td><b>${p}</b></td></tr>`).join('')}</table>`:'<p class="g-note">No points yet — win a table game to start.</p>'}</div>`}
function winHtml(winner,detail){
 if(mode==='table')addScore(winner,100);
 const code='MUD-'+Math.random().toString(36).slice(2,7).toUpperCase();
 return `<div class="g-card" style="text-align:center"><div class="g-big">🏆 ${esc(winner)} wins!</div><p class="g-msg">${esc(detail||'')}</p><div class="g-coupon">🎁 Winner coupon<br>${code}<br><small style="font-size:13px">Show at billing — owner confirms free dessert / 10% off</small></div><div class="g-row" style="justify-content:center"><button class="g-btn primary" onclick="MudGames.hub()">Play again</button></div></div>`;
}
function start(id){({ludo,fruit,uno,penalty,g2048,draw,tambola,tod,quiz}[id]||hub)()}


/* ---------- v3 premium shared visuals (original CSS/SVG art) ---------- */
const LUDO_COLS=['red','blue','yellow','green'];
const LUDO_HEX={red:'#e03131',blue:'#1971c2',yellow:'#f5b301',green:'#2f9e44'};
const LUDO_START=[0,13,26,39], LUDO_SAFE=[0,8,13,21,26,34,39,47];
const LUDO_TRACK=(()=>{const t=[];const seg=(r1,c1,r2,c2)=>{const dr=Math.sign(r2-r1),dc=Math.sign(c2-c1);let r=r1,c=c1;while(true){t.push([r,c]);if(r===r2&&c===c2)break;r+=dr;c+=dc}};
 seg(6,1,6,5);seg(5,6,0,6);seg(0,7,0,8);seg(1,8,5,8);seg(6,9,6,14);seg(7,14,8,14);seg(8,13,8,9);seg(9,8,14,8);seg(14,7,14,6);seg(13,6,9,6);seg(8,5,8,0);seg(7,0,6,0);return t})();
const LUDO_HOME=[[[7,1],[7,2],[7,3],[7,4],[7,5]],[[1,7],[2,7],[3,7],[4,7],[5,7]],[[7,13],[7,12],[7,11],[7,10],[7,9]],[[13,7],[12,7],[11,7],[10,7],[9,7]]];
const LUDO_BASE=[[2,2],[2,11],[11,11],[11,2]]; // quadrant centres (row,col) red,blue,yellow,green
function ludoCoord(p,v){ // v: -1 base handled separately, 0..50 track, 51..55 home column, 56 centre
 if(v>=56)return[7,7];if(v>=51)return LUDO_HOME[p][v-51];return LUDO_TRACK[(v+LUDO_START[p])%52]}
function pawnSvg(color){return `<svg viewBox="0 0 40 48" aria-hidden="true"><path d="M20 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z" fill="${LUDO_HEX[color]}" stroke="#fff" stroke-width="2.5"/><path d="M11 40c1-9 4-14 9-14s8 5 9 14z" fill="${LUDO_HEX[color]}" stroke="#fff" stroke-width="2.5"/><ellipse cx="20" cy="42" rx="11" ry="4" fill="${LUDO_HEX[color]}" stroke="#fff" stroke-width="2.5"/><circle cx="16.5" cy="9" r="3" fill="rgba(255,255,255,.75)"/></svg>`}
function diceFace(n){const pips={1:[4],2:[0,8],3:[0,4,8],4:[0,2,6,8],5:[0,2,4,6,8],6:[0,2,3,5,6,8]}[n]||[];
 return `<span class="g-diceface" aria-label="dice ${n||''}">${Array.from({length:9},(_,i)=>`<i class="${pips.includes(i)?'on':''}"></i>`).join('')}</span>`}
function ludoBoard(pos,turn,movable){ // movable: Set of "p-t"
 let cells='';
 for(let r=0;r<15;r++)for(let c=0;c<15;c++){
  let cls='g-lcell',style='';
  const quad=(r<6&&c<6)?'red':(r<6&&c>8)?'blue':(r>8&&c>8)?'yellow':(r>8&&c<6)?'green':null;
  if(quad){cls+=' quad';style=`background:${LUDO_HEX[quad]}`}
  else if(r>=6&&r<=8&&c>=6&&c<=8){cls+=' centre'}
  else{
   const ti=LUDO_TRACK.findIndex(([tr,tc])=>tr===r&&tc===c);
   for(let p=0;p<4;p++){if(LUDO_HOME[p].some(([hr,hc])=>hr===r&&hc===c)){style=`background:${LUDO_HEX[LUDO_COLS[p]]}`;cls+=' homecol'}
    if(LUDO_TRACK[LUDO_START[p]][0]===r&&LUDO_TRACK[LUDO_START[p]][1]===c){style=`background:${LUDO_HEX[LUDO_COLS[p]]}`;cls+=' startcell'}}
   if(ti>=0&&LUDO_SAFE.includes(ti))cls+=' star';
  }
  cells+=`<div class="${cls}" style="${style}">${cls.includes('star')?'★':''}</div>`;
 }
 const boxes=LUDO_COLS.map((col,p)=>{const[br,bc]=LUDO_BASE[p];
  return `<div class="g-lhomebox" style="left:${(bc-1.7)/15*100}%;top:${(br-1.7)/15*100}%;border-color:${LUDO_HEX[col]}">${[0,1,2,3].map(i=>`<span class="g-lspot" style="border-color:${LUDO_HEX[col]}"></span>`).join('')}</div>`}).join('');
 // count pawns per coordinate for slight offsets
 const seen={};let pawns='';
 pos.forEach((pp,p)=>{if(p>3)return;pp.forEach((v,t)=>{
  let x,y;
  if(v<0){const[br,bc]=LUDO_BASE[p];const off=[[-1,-1],[-1,1],[1,-1],[1,1]][t%4];x=(bc+off[1]*0.85+0.5)/15*100;y=(br+off[0]*0.85+0.5)/15*100}
  else{const[r,c]=ludoCoord(p,v);const key=r+','+c;const n=seen[key]=(seen[key]||0)+1;const off=(n-1)*1.6;x=(c+0.5)/15*100+off-0.8;y=(r+0.5)/15*100}
  const mv=movable&&movable.has(p+'-'+t);
  pawns+=`<button class="g-pawn ${mv?'movable':''}" data-p="${p}" data-t="${t}" style="left:${x}%;top:${y}%" aria-label="${LUDO_COLS[p]} pawn ${t+1}${v<0?' in base':''}">${pawnSvg(LUDO_COLS[p])}</button>`;
 })});
 return `<div class="g-ludo"><div class="g-lgrid">${cells}</div>${boxes}<div class="g-lcentre"></div>${pawns}</div>`;
}
function unoCardHtml(card,attrs,cls){const v=esc(card.v);
 return `<button class="g-ucard ${esc(card.c)} ${cls||''}" ${attrs||''}><span class="g-ucorner tl">${v}</span><span class="g-uoval"><b>${v}</b></span><span class="g-ucorner br">${v}</span></button>`}
function unoBackHtml(){return `<span class="g-ucard back"><span class="g-uoval"><b>☕</b></span></span>`}
function unoTable(o){ // {ps,counts,turn,dir,top,hand,playable[],my,msg,drawLabel,canDraw,spectate}
 const opps=o.ps.map((p,i)=>({p,i})).filter(x=>x.i!==o.my);
 const oppHtml=opps.map(({p,i},k)=>{
  const posCls=opps.length===1?'top':k===0?'left':k===opps.length-1?'right':'top';
  return `<div class="g-uopp ${posCls} ${o.turn===i?'turn':''}"><div class="g-uavatar">${esc(String(p).trim()[0]||'?').toUpperCase()}</div>
  <div class="g-uname">${esc(p)} <span class="g-ucount">${o.counts[i]} cards</span></div>
  <div class="g-ubacks">${unoBackHtml()}${unoBackHtml()}${unoBackHtml()}</div></div>`}).join('');
 const hand=o.hand||[],n=hand.length;
 const handHtml=hand.map((c,i)=>{const mid=(n-1)/2,rot=(i-mid)*4,up=o.playable&&o.playable[i];
  return unoCardHtml(c,`data-i="${i}" ${up?'':'disabled'}`,`g-uhand ${up?'playable':''}" style="transform:rotate(${rot}deg) translateY(${Math.abs(i-mid)*3-(up?14:0)}px);z-index:${i}`)}).join('');
 const noPlay=o.my>=0&&o.turn===o.my&&!(o.playable||[]).some(Boolean);
 return `<div class="g-utable">
  <div class="g-ufelt"></div>${oppHtml}
  <div class="g-ucentre">
   <button class="g-udrawpile" id="uDrawPile" ${o.canDraw?'':'disabled'} aria-label="Pick a card">${unoBackHtml()}<span>${noPlay?'👉 Pick a card':'Pick'}</span></button>
   <div class="g-udiscard">${unoCardHtml(o.top,'disabled','big')}</div>
   <div class="g-udir" title="Direction">${o.dir>=0?'↻':'↺'}</div>
  </div>
  <div class="g-ucolour">Colour: <span class="g-uchip ${esc(o.top.c)}"></span> ${esc(o.top.c)}</div>
  <p class="g-umsg">${esc(o.msg||'')}</p>
  ${o.spectate?'<p class="g-note" style="text-align:center">Tum is round me spectate kar rahe ho — agla round kheloge.</p>'
   :`<div class="g-uhandwrap"><div class="g-uhandlabel">${esc(o.ps[o.my]||'You')} · ${n} cards ${o.turn===o.my?'· tumhari turn!':''}</div>
     <div class="g-uhandfan">${handHtml||'<p class="g-note">Cards load ho rahe hain…</p>'}</div>
     ${noPlay?'<p class="g-unopick">Koi card nahi chal raha — upar pile se <b>Pick a card</b> dabao 👆</p>':''}</div>`}
 </div>`;
}
function keeperSvg(){return `<svg viewBox="0 0 100 110" aria-hidden="true">
 <circle cx="50" cy="16" r="11" fill="#f2c094" stroke="#221610" stroke-width="2"/>
 <path d="M38 12a12 10 0 0 1 24 0l-2-7H40z" fill="#221610"/>
 <path d="M35 30h30l4 34H31z" fill="#f5b301" stroke="#221610" stroke-width="2"/>
 <text x="50" y="52" text-anchor="middle" font-size="15" font-weight="900" fill="#221610">1</text>
 <path d="M35 34L14 52M65 34l21 18" stroke="#f5b301" stroke-width="10" stroke-linecap="round"/>
 <circle cx="12" cy="54" r="8" fill="#fff" stroke="#221610" stroke-width="2"/><circle cx="88" cy="54" r="8" fill="#fff" stroke="#221610" stroke-width="2"/>
 <path d="M38 64h24l3 20H35z" fill="#1971c2" stroke="#221610" stroke-width="2"/>
 <path d="M42 84l-4 20M58 84l4 20" stroke="#f2c094" stroke-width="9" stroke-linecap="round"/>
 <path d="M30 106h14M56 106h14" stroke="#221610" stroke-width="6" stroke-linecap="round"/></svg>`}
function penaltyScene(o){ // {keeper:'idle|dive0..8', ball:{x,y,shot}, aim:{x,y}|null, result, interactive}
 const zonePos=z=>({x:18+(z%3)*32,y:16+Math.floor(z/3)*22});
 const kp=o.keeperZone!=null?zonePos(o.keeperZone):{x:50,y:38};
 const ball=o.ball||{x:50,y:90,shot:false};
 return `<div class="g-pitch" id="pPitch">
  <div class="g-stands"></div><div class="g-grass"></div>
  <div class="g-goalframe"><div class="g-net"></div>
   ${o.aim?`<div class="g-aim" style="left:${o.aim.x}%;top:${o.aim.y}%">◎</div>`:''}
   <div class="g-keeper ${o.keeperZone!=null?'diving':''}" id="pKeeper" style="left:${kp.x}%;top:${kp.y}%">${keeperSvg()}</div>
  </div>
  <svg class="g-traj" viewBox="0 0 100 100" preserveAspectRatio="none">${o.aim&&!ball.shot?`<line x1="50" y1="90" x2="${o.aim.x}" y2="${8+o.aim.y*0.52}" stroke="#fff" stroke-width="1.2" stroke-dasharray="3 3" opacity=".85"/>`:''}</svg>
  <div class="g-ball ${ball.shot?'shot':''}" id="pBall" style="left:${ball.x}%;top:${ball.y}%">⚽</div>
  ${o.result?`<div class="g-presult">${esc(o.result)}</div>`:''}
 </div>`;
}
const DRAW_WORDS=[['pizza','Food'],['coffee cup','Café'],['burger','Food'],['ice cream','Food'],['birthday cake','Food'],['banana','Food'],['apple','Food'],['sandwich','Food'],['popcorn','Food'],['donut','Food'],['teapot','Café'],['croissant','Café'],['milkshake','Café'],['pancakes','Food'],['cheese','Food'],['egg','Food'],['carrot','Food'],['watermelon','Food'],['strawberry','Food'],['lemon','Food'],
['elephant','Animal'],['dog','Animal'],['cat','Animal'],['fish','Animal'],['butterfly','Animal'],['penguin','Animal'],['owl','Animal'],['rabbit','Animal'],['turtle','Animal'],['snake','Animal'],['monkey','Animal'],['horse','Animal'],['duck','Animal'],['bear','Animal'],['frog','Animal'],
['bicycle','Daily'],['umbrella','Daily'],['guitar','Music'],['train','Travel'],['house','Daily'],['car','Travel'],['flower','Nature'],['rocket','Space'],['book','Daily'],['phone','Daily'],['tree','Nature'],['boat','Travel'],['airplane','Travel'],['bus','Travel'],['clock','Daily'],['key','Daily'],['glasses','Daily'],['hat','Daily'],['shoes','Daily'],['chair','Daily'],['table','Café'],['lamp','Daily'],['camera','Daily'],['balloon','Fun'],['kite','Fun'],['crown','Fun'],['star','Nature'],['moon','Nature'],['sun','Nature'],['cloud','Nature'],['rainbow','Nature'],['mountain','Nature'],['beach','Nature'],['snowman','Fun'],['robot','Fun'],['ghost','Fun'],['dragon','Fun'],['castle','Fun'],['treasure','Fun'],['football','Sport'],['cricket bat','Sport'],['tennis','Sport'],['swimming pool','Sport'],['skateboard','Sport'],['tent','Travel'],['bridge','Travel'],['lighthouse','Travel'],['school','Daily'],['hospital','Daily'],['market','Daily'],['garden','Nature'],['waterfall','Nature'],['volcano','Nature'],['island','Nature'],['desert','Nature'],['piano','Music'],['drum','Music'],['violin','Music'],['microphone','Music'],['headphones','Music'],['television','Daily'],['computer','Daily'],['watch','Daily'],['bag','Daily'],['scissors','Daily'],['toothbrush','Daily'],['mirror','Daily'],['candle','Daily'],['gift','Fun'],['party','Fun'],['magic wand','Fun'],['superhero','Fun'],['pirate','Fun'],['astronaut','Space'],['planet','Space'],['telescope','Space']];
const VIZ={ludoBoard,diceFace,unoTable,unoCardHtml,penaltyScene,LUDO_COLS,LUDO_HEX,DRAW_WORDS};

/* ---------- LUDO (classic 15x15 board, 2 pawns each, capture/safe/exact finish) ---------- */
function ludo(){
 const ps=mode==='solo'?['You','AI Dost']:players().slice(0,4);
 let pos=ps.map(()=>[-1,-1]), turn=0, dice=0, msg=ps[0]+' to roll';
 const abs=(p,v)=>(v+LUDO_START[p])%52;
 function movable(p){return pos[p].map((v,t)=>({v,t})).filter(({v})=>v<56&&(v>=0||dice===6)&&v+dice<=56)}
 function render(){
  const mv=dice?new Set(movable(turn).map(({t})=>turn+'-'+t)):new Set();
  shell('🎲 Ludo',mode==='solo'?'You 🔴 vs AI Dost 🔵 · balanced, not easy':ps.join(' vs '),`
  <div class="g-legend">${ps.map((p,i)=>`<span class="g-pill ${turn===i?'on':''}"><i style="background:${LUDO_HEX[LUDO_COLS[i]]}"></i>${esc(p)} · home ${pos[i].filter(v=>v>=56).length}/2</span>`).join('')}</div>
  ${ludoBoard(pos,turn,mv)}
  <div class="g-row" style="align-items:center;justify-content:center">${diceFace(dice)}
  <button class="g-btn primary" id="roll" ${(mode==='solo'&&turn===1)||dice?'disabled':''} style="font-size:17px;padding:14px 24px">🎲 Roll dice</button>
  <span class="g-msg">${esc(msg)}</span></div>
  <p class="g-note" style="text-align:center">6 aaye toh pawn bahar. Chamakte pawn ko tap karo. ★ safe cell hai — wahan capture nahi hoga. Exact number se centre home.</p>
  <div id="gEnd"></div>`);
  const r=$('#roll');if(r)r.onclick=roll;
  $$('.g-pawn.movable').forEach(el=>el.onclick=()=>{if(!(mode==='solo'&&turn===1))move(+el.dataset.t)});
 }
 function roll(){dice=1+rnd(6);const mv=movable(turn);
  if(!mv.length){msg=`${ps[turn]} rolled ${dice} — no move`;render();later(next,950);return}
  msg=`${ps[turn]} rolled ${dice} — chamakta pawn tap karo`;render();
  if(mode==='solo'&&turn===1)later(()=>move(aiPick(mv)),850);
 }
 function aiPick(mv){let best=mv[0],bs=-1e9;mv.forEach(({v,t})=>{let s=v+dice+Math.random()*7;const dest=v<0?0:v+dice;
   if(dest>=56)s+=34;if(v<0)s+=20;if(dest>=51)s+=14;
   if(dest<51&&LUDO_SAFE.includes(abs(turn,dest)))s+=10;
   if(dest<51&&!LUDO_SAFE.includes(abs(turn,dest)))pos.forEach((pp,p)=>{if(p!==turn)pp.forEach(vv=>{if(vv>=0&&vv<51&&abs(p,vv)===abs(turn,dest))s+=42})});
   if(s>bs){bs=s;best={v,t}}});return best.t}
 function move(t){if(!dice)return;let v=pos[turn][t];if(v>=56||(v<0&&dice!==6)||v+dice>56)return;
  v=v<0?0:v+dice;pos[turn][t]=v;let extra=dice===6;
  if(v<51&&!LUDO_SAFE.includes(abs(turn,v)))pos.forEach((pp,p)=>{if(p!==turn)pp.forEach((vv,tt)=>{if(vv>=0&&vv<51&&abs(p,vv)===abs(turn,v)){pos[p][tt]=-1;extra=true;msg=`${ps[turn]} ne ${ps[p]} ko capture kiya! 💥`}})});
  if(pos[turn].every(x=>x>=56)){dice=0;render();$('#gEnd').innerHTML=winHtml(ps[turn],'Both pawns home.');return}
  if(!msg.includes('capture'))msg=extra?`${ps[turn]} ko ek aur turn`:`${ps[(turn+1)%ps.length]} to roll`;
  dice=0;if(!extra)turn=(turn+1)%ps.length;render();
  if(mode==='solo'&&turn===1)later(roll,950);
 }
 function next(){turn=(turn+1)%ps.length;dice=0;msg=ps[turn]+' to roll';render();if(mode==='solo'&&turn===1)later(roll,950)}
 render();
}

/* ---------- FRUIT SLICE (+10 fruit, -30 bomb, neat popups) ---------- */
function fruit(){
 const ps=mode==='solo'?['You']:players();let pi=0,scores=ps.map(()=>0);
 function round(){
  shell('🍉 Fruit Slice',mode==='solo'?'Beat AI Dost score in 45 seconds':`${ps[pi]} playing · ${pi+1}/${ps.length}`,`
  <div class="g-score"><span class="g-pill on" id="fScore">Score 0</span><span class="g-pill" id="fTime">45s</span>${mode==='solo'?'<span class="g-pill" id="fAi">AI 0</span>':scores.map((s,i)=>`<span class="g-pill">${esc(ps[i])} ${s}</span>`).join('')}</div>
  <canvas class="g-canvas" id="fCv"></canvas><p class="g-note">Swipe / drag to slice. <b>Fruit +10</b>, <b>bomb −30</b>. Jaldi-jaldi kaato toh combo!</p><div id="gEnd"></div>`);
  const cv=$('#fCv'),ctx=cv.getContext('2d');let W,H;function size(){W=cv.width=cv.clientWidth*devicePixelRatio;H=cv.height=cv.clientHeight*devicePixelRatio}size();
  let items=[],pops=[],score=0,ai=0,time=45,last=performance.now(),spawn=0,pointer=null,trail=[],combo=0,lastCut=0;
  const fruits=['🍉','🍎','🍊','🍓','🥝','🍍','🍇','🥭'];
  function add(){const bomb=Math.random()<.15;
   items.push({x:Math.random()*W*.8+W*.1,y:H+40,vx:(Math.random()-.5)*W*.25,vy:-(H*.95+Math.random()*H*.35),r:34*devicePixelRatio,e:bomb?'💣':pick(fruits),pts:bomb?-30:10,bomb,rot:Math.random()*6,vr:(Math.random()-.5)*4})}
  cv.onpointerdown=e=>{pointer={x:e.offsetX*devicePixelRatio,y:e.offsetY*devicePixelRatio};trail=[pointer]};
  cv.onpointermove=e=>{if(!pointer)return;const p={x:e.offsetX*devicePixelRatio,y:e.offsetY*devicePixelRatio};trail.push(p);if(trail.length>14)trail.shift();
   items.forEach(it=>{if(!it.cut&&Math.hypot(it.x-p.x,it.y-p.y)<it.r+18*devicePixelRatio){it.cut=true;
    const now=performance.now();combo=(!it.bomb&&now-lastCut<900)?combo+1:0;lastCut=now;
    score+=it.pts;$('#fScore').textContent='Score '+score;
    pops.push({x:it.x,y:it.y,txt:(it.pts>0?'+':'')+it.pts+(combo>=3?'  Combo x'+combo:''),bomb:it.bomb,life:1})}});pointer=p};
  cv.onpointerup=cv.onpointercancel=()=>{pointer=null;trail=[]};
  every(()=>{time--;$('#fTime')&&($('#fTime').textContent=time+'s');
   if(mode==='solo'){ai+=rnd(15)+4;const a=$('#fAi');if(a)a.textContent='AI '+ai}
   if(time<=0){stopAll();scores[pi]=score;
    if(mode==='solo'){$('#gEnd').innerHTML=score>=ai?winHtml('You',`You ${score} · AI ${ai}`):`<div class="g-card"><div class="g-big">AI Dost wins ${ai}–${score}</div><button class="g-btn primary" onclick="MudGames.hub()">Rematch</button></div>`}
    else if(pi<ps.length-1){pi++;round()}else{const w=ps[scores.indexOf(Math.max(...scores))];$('#gEnd').innerHTML=winHtml(w,ps.map((p,i)=>p+' '+scores[i]).join(' · '))}}
  },1000);
  function frame(now){const dt=Math.min(.033,(now-last)/1000);last=now;spawn-=dt;if(spawn<=0){add();if(Math.random()<.5)add();spawn=.55}
   ctx.clearRect(0,0,W,H);items=items.filter(it=>it.y<H+90&&!it.cut);
   items.forEach(it=>{it.vy+=H*1.15*dt;it.x+=it.vx*dt;it.y+=it.vy*dt;it.rot+=it.vr*dt;
    ctx.save();ctx.translate(it.x,it.y);ctx.rotate(it.rot);ctx.font=(it.r*1.7)+'px serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(it.e,0,0);ctx.restore()});
   pops=pops.filter(p=>p.life>0);
   pops.forEach(p=>{p.life-=dt*1.1;p.y-=46*devicePixelRatio*dt;
    ctx.save();ctx.globalAlpha=Math.max(0,p.life);ctx.font='900 '+(16*devicePixelRatio)+'px Inter,system-ui,sans-serif';
    ctx.textAlign='center';ctx.lineWidth=3.5*devicePixelRatio;ctx.strokeStyle='rgba(20,10,0,.75)';
    ctx.strokeText(p.txt,p.x,p.y);ctx.fillStyle=p.bomb?'#ff6b6b':'#ffe066';ctx.fillText(p.txt,p.x,p.y);ctx.restore()});
   if(trail.length>1){ctx.strokeStyle='#fff';ctx.lineWidth=4*devicePixelRatio;ctx.lineCap='round';ctx.beginPath();trail.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.stroke()}
   raf=requestAnimationFrame(frame)}
  raf=requestAnimationFrame(frame);
 }
 round();
}

/* ---------- UNO-TYPE CARDS (table scene, fanned hand) ---------- */
function uno(){
 const ps=mode==='solo'?['You','AI Dost']:players().slice(0,4),cols=['red','yellow','green','blue'];
 let deck=[],hands=ps.map(()=>[]),top=null,turn=0,dir=1,msg='',hide=mode!=='solo',wildPick=-1;
 function build(){deck=[];cols.forEach(c=>{for(let n=0;n<=9;n++)deck.push({c,v:String(n)});['⊘','⇄','+2'].forEach(v=>deck.push({c,v}))});for(let i=0;i<4;i++)deck.push({c:'wild',v:'★'});shuffle(deck)}
 build();ps.forEach((_,i)=>{for(let k=0;k<7;k++)hands[i].push(deck.pop())});top=deck.pop();while(top.c==='wild'){deck.unshift(top);top=deck.pop()}
 const canPlay=card=>card.c==='wild'||card.c===top.c||card.v===top.v;
 function render(){
  if(hide&&mode!=='solo'){shell('🃏 Cards','Pass the phone',`<div class="g-card" style="text-align:center"><div class="g-big">📱 ${esc(ps[turn])}</div><p class="g-msg">Tap when you have the phone. Others, no peeking!</p><button class="g-btn primary" id="uShow">Show my cards</button></div>`);
   $('#uShow').onclick=()=>{hide=false;render()};return}
  const my=mode==='solo'?0:turn;
  shell('🃏 Uno-type Cards',ps.join(' vs '),`
  ${unoTable({ps,counts:hands.map(h=>h.length),turn,dir,top,hand:hands[my],
    playable:hands[my].map(c=>turn===my&&canPlay(c)),my,
    msg:msg||ps[turn]+' to play',canDraw:turn===my&&!(mode==='solo'&&turn===1)})}
  <div id="uWild"></div><div id="gEnd"></div>`);
  $$('.g-uhandfan .g-ucard').forEach(b=>b.onclick=()=>{const i=+b.dataset.i;
   if(hands[turn][i].c==='wild'){wildPick=i;
    $('#uWild').innerHTML=`<p class="g-msg" style="text-align:center">Colour chuno:</p><div class="g-uwildpick">${cols.map(c=>`<button data-col="${c}" style="background:${{red:'#e03131',yellow:'#f5b301',green:'#2f9e44',blue:'#1971c2'}[c]}" aria-label="${c}"></button>`).join('')}</div>`;
    $$('#uWild [data-col]').forEach(x=>x.onclick=()=>play(wildPick,x.dataset.col))}
   else play(i)});
  const dr=$('#uDrawPile');if(dr)dr.onclick=()=>{draw(turn,1);msg=ps[turn]+' ne card uthaya';advance(1)};
 }
 function draw(p,n){for(let i=0;i<n;i++){if(!deck.length)build();hands[p].push(deck.pop())}}
 function advance(steps){turn=(turn+dir*steps+ps.length*2)%ps.length;hide=mode!=='solo';render();
  if(mode==='solo'&&turn===1)later(aiTurn,950)}
 function play(i,color){const card=hands[turn].splice(i,1)[0];
  if(card.c==='wild'){card.c=color||pick(cols);msg='Wild! Colour is '+card.c}
  top=card;
  if(!hands[turn].length){render();$('#gEnd').innerHTML=winHtml(ps[turn],'First to empty hand.');return}
  if(hands[turn].length===1)msg=ps[turn]+' says UNO! 🔥';
  let steps=1;
  if(card.v==='⇄'){dir*=-1;if(ps.length===2)steps=2}
  if(card.v==='⊘')steps=2;
  if(card.v==='+2'){const nxt=(turn+dir+ps.length)%ps.length;draw(nxt,2);steps=2;msg=ps[nxt]+' draws 2'}
  advance(steps)}
 function aiTurn(){const hand=hands[1],idxs=hand.map((c,i)=>canPlay(c)?i:-1).filter(i=>i>=0);
  if(!idxs.length){draw(1,1);msg='AI ne card uthaya';advance(1);return}
  idxs.sort((a,b)=>(['+2','⊘','⇄'].includes(hand[b].v)?2:hand[b].c==='wild'?-2:0)-(['+2','⊘','⇄'].includes(hand[a].v)?2:hand[a].c==='wild'?-2:0));
  const i=Math.random()<.15?pick(idxs):idxs[0];
  if(hand[i].c==='wild'){const counts={};hand.forEach(c=>{if(c.c!=='wild')counts[c.c]=(counts[c.c]||0)+1});
   play(i,Object.entries(counts).sort((a,b)=>b[1]-a[1])[0]?.[0]||'red')}
  else play(i)}
 render();
}

/* ---------- PENALTY SHOOTOUT (aim, shoot, keeper dives) ---------- */
function penalty(){
 const ps=mode==='solo'?['You','AI Dost']:players();let pi=0,scores=ps.map(()=>0);
 function round(){
  let shots=0,goals=0,phase='shoot',locked=false,aim={x:82,y:18},keeperZone=null,ball=null,result='',msg='';
  const zoneOf=a=>{const col=a.x<34?0:a.x<67?1:2,row=a.y<34?0:a.y<67?1:2;return row*3+col};
  const zoneAim=z=>({x:18+(z%3)*32,y:16+Math.floor(z/3)*22});
  function render(){
   shell('⚽ Penalty Shootout',mode==='solo'?'5 shots, then 5 saves vs AI':`${ps[pi]} shooting · ${pi+1}/${ps.length}`,`
   <div class="g-score"><span class="g-pill on">${esc(ps[pi])} goals ${mode==='solo'&&phase==='save'?scores[0]:goals}</span><span class="g-pill">${phase==='shoot'?'Shot':'Save'} ${Math.min(shots+1,5)}/5</span>${mode==='solo'?`<span class="g-pill">AI ${phase==='save'?goals:scores[1]||0}</span>`:scores.map((s,i)=>`<span class="g-pill">${esc(ps[i])} ${s}</span>`).join('')}</div>
   ${penaltyScene({keeperZone,ball:ball||{x:50,y:90,shot:false},aim:locked?null:aim,result})}
   <p class="g-msg" style="text-align:center">${esc(msg||(phase==='shoot'?'Goal pe drag karke aim karo, phir SHOOT dabao 🎯':'Keeper ko drag karo jahan AI shoot karega, phir READY dabao 🧤'))}</p>
   <div class="g-row" style="justify-content:center"><button class="g-btn primary" id="pShoot" ${locked?'disabled':''} style="font-size:18px;padding:15px 34px">${phase==='shoot'?'⚽ SHOOT!':'🧤 READY!'}</button></div>
   <div id="gEnd"></div>`);
   const pitch=$('#pPitch');
   const setAim=e=>{const r=pitch.getBoundingClientRect();
    const gx=(e.clientX-r.left)/r.width*100,gy=(e.clientY-r.top)/r.height*100;
    // goal frame: left 9%..91%, top 13%..55% of pitch -> aim % inside goal
    aim={x:Math.max(4,Math.min(96,(gx-9)/82*100)),y:Math.max(6,Math.min(94,(gy-13)/42*100))};
    if(phase==='save')keeperZone=zoneOf(aim);
    render()};
   pitch.onpointerdown=e=>{if(!locked)setAim(e)};
   pitch.onpointermove=e=>{if(!locked&&e.buttons)setAim(e)};
   const b=$('#pShoot');if(b)b.onclick=kick;
  }
  function kick(){if(locked)return;locked=true;
   if(phase==='shoot'){
    const z=zoneOf(aim),corner=[0,2,6,8].includes(z),edge=[1,3,5,7].includes(z);
    const saveP=z===4?.8:edge?.55:.42,saved=Math.random()<saveP;
    keeperZone=saved?z:pick([0,1,2,3,4,5,6,7,8].filter(k=>k!==z));
    ball={x:9+aim.x*.82,y:13+aim.y*.42,shot:true};
    if(!saved)goals++;shots++;result=saved?'🧤 SAVED!':'⚽ GOAL!';msg=result;
    render();
    later(()=>{keeperZone=null;ball=null;result='';locked=false;
     if(shots>=5){if(mode==='solo'){phase='save';shots=0;scores[0]=goals;goals=0;aim={x:50,y:50};keeperZone=4;msg='Ab tum keeper ho! AI shoot karega 🧤'}
      else{finish();return}}
     render()},1500);
   }else{
    const aiZone=pick([0,1,2,3,5,6,7,8,0,2,6,8]),ka=zoneAim(aiZone);
    const saved=keeperZone===aiZone||(Math.abs(keeperZone-aiZone)===1&&Math.random()<.35);
    ball={x:9+ka.x*.82,y:13+ka.y*.42,shot:true};
    if(!saved)goals++;shots++;result=saved?'🧤 YOU SAVED IT!':'⚽ AI GOAL';msg=result;
    render();
    later(()=>{result='';ball=null;locked=false;
     if(shots>=5){scores[1]=goals;locked=true;render();
      $('#gEnd').innerHTML=scores[0]>scores[1]?winHtml('You',`You ${scores[0]} · AI ${scores[1]}`)
       :scores[0]===scores[1]?`<div class="g-card"><div class="g-big">🤝 Draw ${scores[0]}–${scores[1]}</div><button class="g-btn primary" onclick="MudGames.hub()">Rematch</button></div>`
       :`<div class="g-card"><div class="g-big">AI Dost wins ${scores[1]}–${scores[0]}</div><button class="g-btn primary" onclick="MudGames.hub()">Rematch</button></div>`;return}
     keeperZone=4;render()},1500);
   }
  }
  function finish(){locked=true;scores[pi]=goals;render();
   if(pi<ps.length-1){const b=document.createElement('button');b.className='g-btn primary';b.textContent='Next player →';b.onclick=()=>{pi++;round()};$('#gEnd').appendChild(b)}
   else{const w=ps[scores.indexOf(Math.max(...scores))];$('#gEnd').innerHTML=winHtml(w,ps.map((p,i)=>p+' '+scores[i]).join(' · '))}}
  render();
 }
 round();
}

/* ---------- 2048 ---------- */
function g2048(){
 let grid=Array(16).fill(0),score=0,over=false,won=false;
 function add(){const empty=grid.map((v,i)=>v?null:i).filter(v=>v!==null);if(empty.length)grid[pick(empty)]=Math.random()<.9?2:4}
 add();add();
 function render(msg){
  shell('🧩 2048','Solo puzzle · swipe or use buttons',`
  <div class="g-score"><span class="g-pill on">Score ${score}</span><span class="g-pill">Best ${localStorage.getItem('mud2048')||0}</span></div>
  <div class="g-2048" id="b2048">${grid.map(v=>`<div class="g-tile" data-v="${v}">${v||''}</div>`).join('')}</div>
  <div class="g-row" style="justify-content:center"><button class="g-btn" data-d="left">←</button><button class="g-btn" data-d="up">↑</button><button class="g-btn" data-d="down">↓</button><button class="g-btn" data-d="right">→</button><button class="g-btn primary" id="r2048">Restart</button></div>
  <p class="g-msg" style="text-align:center">${esc(msg||(won?'🎉 2048! You win! Keep going':'Merge same numbers. Reach 2048!'))}</p>`);
  $$('#gamesOverlay [data-d]').forEach(b=>b.onclick=()=>move(b.dataset.d));
  $('#r2048').onclick=g2048;
  let sx,sy;const bd=$('#b2048');
  bd.ontouchstart=e=>{sx=e.touches[0].clientX;sy=e.touches[0].clientY};
  bd.ontouchend=e=>{const dx=e.changedTouches[0].clientX-sx,dy=e.changedTouches[0].clientY-sy;
   if(Math.max(Math.abs(dx),Math.abs(dy))<24)return;move(Math.abs(dx)>Math.abs(dy)?(dx>0?'right':'left'):(dy>0?'down':'up'))};
 }
 function line(idx){let a=idx.map(i=>grid[i]).filter(v=>v);
  for(let i=0;i<a.length-1;i++)if(a[i]===a[i+1]){a[i]*=2;score+=a[i];a.splice(i+1,1)}
  while(a.length<4)a.push(0);idx.forEach((pos,i)=>grid[pos]=a[i])}
 function move(dir){if(over)return;const before=grid.join(',');
  for(let r=0;r<4;r++){
   if(dir==='left')line([r*4,r*4+1,r*4+2,r*4+3]);
   if(dir==='right')line([r*4+3,r*4+2,r*4+1,r*4]);
   if(dir==='up')line([r,r+4,r+8,r+12]);
   if(dir==='down')line([r+12,r+8,r+4,r]);
  }
  if(grid.join(',')!==before){add();
   if(score>(+localStorage.getItem('mud2048')||0))localStorage.setItem('mud2048',score);
   if(grid.includes(2048)&&!won){won=true;render('🎉 2048! You win! Keep going for high score');return}
   const full=!grid.includes(0);let moves=false;
   for(let i=0;i<16;i++){if(i%4<3&&grid[i]===grid[i+1])moves=true;if(i<12&&grid[i]===grid[i+4])moves=true}
   if(full&&!moves){over=true;render('Game over · Score '+score);return}
  }
  render();
 }
 render();
}

/* ---------- DRAW & GUESS (AI gives the word) ---------- */
function draw(){
 if(mode==='solo')return drawSolo();
 const ps=players();let roundN=0,scores=ps.map(()=>0);
 function round(){
  const drawer=roundN%ps.length,[word,cat]=pick(DRAW_WORDS);
  shell('✏️ Draw & Guess',`Round ${roundN+1} · ${ps[drawer]} draws`,`
  <div class="g-card" style="text-align:center"><p class="g-msg">📱 Pass phone to <b>${esc(ps[drawer])}</b>. Others look away!<br><span class="g-note">🤖 AI word dega, host nahi.</span></p>
  <button class="g-btn primary" id="dShow">I am ${esc(ps[drawer])} — AI word dikhao</button></div>`);
  $('#dShow').onclick=()=>{
   shell('✏️ Draw & Guess',`${ps[drawer]} is drawing`,`
   <div class="g-wordbanner">🤖 AI ne word diya · ${esc(cat)}<br><b>${esc(word)}</b></div>
   <div class="g-score"><span class="g-pill on" id="dTime">60s</span></div>
   <canvas class="g-canvas g-draw" id="dCv"></canvas>
   <div class="g-row"><button class="g-btn" id="dClear">Clear</button><button class="g-btn primary" id="dDone">Done — pass to guessers</button></div>`);
   const cv=$('#dCv'),ctx=cv.getContext('2d');cv.width=cv.clientWidth*devicePixelRatio;cv.height=cv.clientHeight*devicePixelRatio;
   ctx.lineWidth=5*devicePixelRatio;ctx.lineCap='round';ctx.strokeStyle='#221610';let drawing=false;
   const pos=e=>({x:e.offsetX*devicePixelRatio,y:e.offsetY*devicePixelRatio});
   cv.onpointerdown=e=>{drawing=true;const p=pos(e);ctx.beginPath();ctx.moveTo(p.x,p.y)};
   cv.onpointermove=e=>{if(!drawing)return;const p=pos(e);ctx.lineTo(p.x,p.y);ctx.stroke()};
   cv.onpointerup=()=>drawing=false;
   $('#dClear').onclick=()=>ctx.clearRect(0,0,cv.width,cv.height);
   let time=60;const img=()=>cv.toDataURL();
   every(()=>{time--;const t=$('#dTime');if(t)t.textContent=time+'s';if(time<=0)guess(img())},1000);
   $('#dDone').onclick=()=>guess(img());
   function guess(data){stopAll();
    shell('✏️ Draw & Guess','Guessers: what is this?',`
    <p class="g-blanks">${word.replace(/[a-z]/gi,'_ ')}</p>
    <p class="g-note" style="text-align:center">Category: ${esc(cat)} · ${word.replace(/ /g,'').length} letters</p>
    <img src="${data}" style="width:100%;border:2px solid #e8d2ba;border-radius:20px;background:#fff">
    <div class="g-row"><input class="g-input" id="dGuess" placeholder="Your guess" style="flex:1"><button class="g-btn primary" id="dCheck">Guess</button></div>
    <p class="g-msg" id="dMsg"></p><div id="gEnd"></div>`);
    let tries=3;
    const next=()=>{roundN++;if(roundN>=ps.length*2){const w=ps[scores.indexOf(Math.max(...scores))];$('#gEnd').innerHTML=winHtml(w,ps.map((p,i)=>p+' '+scores[i]).join(' · '))}else round()};
    $('#dCheck').onclick=()=>{const g=$('#dGuess').value.trim().toLowerCase();
     if(g===word){scores[drawer]+=50;scores[(drawer+1)%ps.length]+=50;
      $('#gEnd').innerHTML=`<div class="g-card"><div class="g-big">✅ Correct! ${esc(word)}</div><p>${ps.map((p,i)=>esc(p)+' '+scores[i]).join(' · ')}</p><button class="g-btn primary" id="dNext">Next round</button></div>`;
      $('#dNext').onclick=next}
     else{tries--;$('#dMsg').textContent=tries>0?`Nope! ${tries} tries left · Hint: ${word[0].toUpperCase()} se shuru hota hai`:`Out of tries — it was ${word}`;
      if(!tries){$('#gEnd').innerHTML='<button class="g-btn primary" id="dNext2">Next round</button>';$('#dNext2').onclick=next}}};
   }
  };
 }
 round();
}
function drawSolo(){
 let roundN=0,myScore=0,aiScore=0;
 const templates={house:[[[.25,.75],[.25,.45],[.75,.45],[.75,.75],[.25,.75]],[[.2,.45],[.5,.2],[.8,.45]],[[.44,.75],[.44,.58],[.56,.58],[.56,.75]]],
 sun:[[[.5,.3],[.5,.7],[.3,.5],[.7,.5]]],fish:[[[.2,.5],[.45,.3],[.7,.5],[.45,.7],[.2,.5]],[[.7,.5],[.85,.35],[.85,.65],[.7,.5]]],
 tree:[[[.5,.85],[.5,.55]],[[.5,.2],[.3,.5],[.7,.5],[.5,.2]]],boat:[[[.25,.65],[.75,.65],[.65,.8],[.35,.8],[.25,.65]],[[.5,.65],[.5,.3],[.68,.55],[.5,.55]]],
 flower:[[[.5,.85],[.5,.5]],[[.5,.35],[.38,.25],[.5,.15],[.62,.25],[.5,.35]]],car:[[[.2,.65],[.25,.5],[.4,.5],[.45,.38],[.62,.38],[.68,.5],[.82,.55],[.82,.65]]],
 umbrella:[[[.2,.45],[.5,.2],[.8,.45]],[[.5,.45],[.5,.78],[.62,.78]]]};
 function endCheck(){if(roundN>=4){shell('✏️ Draw & Guess','Final',myScore>=aiScore?winHtml('You',`You ${myScore} · AI ${aiScore}`):`<div class="g-card"><div class="g-big">AI Dost wins ${aiScore}–${myScore}</div><button class="g-btn primary" onclick="MudGames.hub()">Rematch</button></div>`);return true}return false}
 function round(){
  if(endCheck())return;
  if(roundN%2===0){ // you draw, AI guesses
   const[word,cat]=pick(DRAW_WORDS);
   shell('✏️ Draw & Guess vs AI',`Round ${roundN+1}/4 · Tum draw karo`,`
   <div class="g-wordbanner">🤖 AI ne word diya · ${esc(cat)}<br><b>${esc(word)}</b></div>
   <div class="g-score"><span class="g-pill on" id="dTime">45s</span><span class="g-pill">You ${myScore}</span><span class="g-pill">AI ${aiScore}</span></div>
   <canvas class="g-canvas g-draw" id="dCv"></canvas>
   <div class="g-card" id="dChat"><b>🤖 AI guesses</b><p class="g-note">Drawing shuru karo…</p></div>
   <div class="g-row"><button class="g-btn" id="dClear">Clear</button></div>`);
   const cv=$('#dCv'),ctx=cv.getContext('2d');cv.width=cv.clientWidth*devicePixelRatio;cv.height=cv.clientHeight*devicePixelRatio;
   ctx.lineWidth=5*devicePixelRatio;ctx.lineCap='round';ctx.strokeStyle='#221610';
   let drawing=false,strokes=0,time=45,done=false;
   const pos=e=>({x:e.offsetX*devicePixelRatio,y:e.offsetY*devicePixelRatio});
   cv.onpointerdown=e=>{drawing=true;strokes++;const p=pos(e);ctx.beginPath();ctx.moveTo(p.x,p.y)};
   cv.onpointermove=e=>{if(!drawing)return;const p=pos(e);ctx.lineTo(p.x,p.y);ctx.stroke()};
   cv.onpointerup=()=>drawing=false;
   $('#dClear').onclick=()=>{ctx.clearRect(0,0,cv.width,cv.height);strokes=0};
   const wrong=DRAW_WORDS.filter(([w,c])=>c===cat&&w!==word).map(([w])=>w);
   every(()=>{if(done)return;time--;const t=$('#dTime');if(t)t.textContent=time+'s';
    const elapsed=45-time;
    if(elapsed>0&&elapsed%7===0&&strokes>0){const chat=$('#dChat');
     const willGuess=strokes>=3&&Math.random()<.45; // more drawing = AI samjhega, fair race
     if(chat)chat.innerHTML='<b>🤖 AI guesses</b>'+(willGuess?`<p class="g-msg">✅ "${esc(word)}"! AI ne guess kar liya!</p>`:`<p class="g-note">🤔 "${esc(pick(wrong.length?wrong:['kuch aur']))}"? …nahi, aur draw karo!</p>`);
     if(willGuess){done=true;stopAll();myScore+=30;aiScore+=20;
      later(()=>{roundN++;round()},1600);return}}
    if(time<=0){done=true;stopAll();aiScore+=10;
     const chat=$('#dChat');if(chat)chat.innerHTML=`<b>🤖 AI guesses</b><p class="g-msg">⏰ Time up! Word tha "${esc(word)}"</p>`;
     later(()=>{roundN++;round()},1800)}},1000);
  }else{ // AI draws, you guess
   const word=pick(Object.keys(templates));
   shell('✏️ Draw & Guess vs AI',`Round ${roundN+1}/4 · AI draw kar raha hai`,`
   <p class="g-blanks">${word.replace(/[a-z]/gi,'_ ')}</p>
   <div class="g-score"><span class="g-pill on" id="dTime">45s</span><span class="g-pill">You ${myScore}</span><span class="g-pill">AI ${aiScore}</span></div>
   <canvas class="g-canvas g-draw" id="dCv"></canvas>
   <div class="g-row"><input class="g-input" id="dGuess" placeholder="Guess likho" style="flex:1"><button class="g-btn primary" id="dCheck">Guess</button></div>
   <p class="g-msg" id="dMsg"></p>`);
   const cv=$('#dCv'),ctx=cv.getContext('2d');cv.width=cv.clientWidth*devicePixelRatio;cv.height=cv.clientHeight*devicePixelRatio;
   ctx.lineWidth=5*devicePixelRatio;ctx.lineCap='round';ctx.strokeStyle='#221610';
   if(word==='sun'){ctx.beginPath();ctx.arc(cv.width/2,cv.height/2,cv.height*.18,0,7);ctx.stroke()}
   let seg=0;const lines=templates[word];
   const drawTick=every(()=>{if(seg>=lines.length){clearInterval(drawTick);return}
    const line=lines[seg++];ctx.beginPath();line.forEach(([x,y],i)=>i?ctx.lineTo(x*cv.width,y*cv.height):ctx.moveTo(x*cv.width,y*cv.height));ctx.stroke()},900);
   let time=45,tries=3,done=false;
   every(()=>{if(done)return;time--;const t=$('#dTime');if(t)t.textContent=time+'s';
    if(time<=0){done=true;stopAll();aiScore+=30;$('#dMsg').textContent='⏰ Time up! Word tha '+word;later(()=>{roundN++;round()},1800)}},1000);
   $('#dCheck').onclick=()=>{if(done)return;const g=$('#dGuess').value.trim().toLowerCase();
    if(g===word){done=true;stopAll();myScore+=50;$('#dMsg').textContent='✅ Correct! '+word;later(()=>{roundN++;round()},1500)}
    else{tries--;$('#dMsg').textContent=tries>0?`Nope! ${tries} tries · Hint: ${word[0].toUpperCase()} se shuru`:'Out of tries — it was '+word;
     if(!tries){done=true;stopAll();aiScore+=20;later(()=>{roundN++;round()},1800)}}};
  }
 }
 round();
}

/* ---------- TAMBOLA (big called number) ---------- */
function tambola(){
 const ps=players();
 function ticket(){const rows=[Array(9).fill(0),Array(9).fill(0),Array(9).fill(0)];
  for(let r=0;r<3;r++){const cs=shuffle([0,1,2,3,4,5,6,7,8]).slice(0,5);
   cs.forEach(c=>{let n;do{n=c===8?80+rnd(11):c*10+1+rnd(10)}while(rows.flat().includes(n));rows[r][c]=n})}
  return rows}
 let tickets=ps.map(ticket),called=[],marked=ps.map(()=>new Set());
 function render(msg){
  const last=called[called.length-1];
  shell('🎟️ Tambola',mode==='table'?'All tables · one caller':'Caller draws, tap your numbers',`
  <div class="g-card"><div class="g-tbig">
   <div><div class="g-note">Host ne number bola</div><div class="g-tnum-big">${last||'—'}</div></div>
   <div><button class="g-btn primary" id="tCall" ${called.length>=90?'disabled':''} style="font-size:17px;padding:15px 22px">📣 Call next number</button>
   <p class="g-note">${called.length}/90 numbers called</p></div></div>
  <div class="g-thist">${called.slice(-10).map((n,i,a)=>`<span class="${i===a.length-1?'last':''}">${n}</span>`).join('')||'<span>—</span>'}</div></div>
  <p class="g-msg" style="text-align:center">${esc(msg||'First full house wins. Ticket pe number tap karke mark karo.')}</p>
  ${ps.map((p,i)=>`<div class="g-card"><b>${esc(p)}</b> <span class="g-note">marked ${marked[i].size}/15</span>
   <div class="g-tambola">${tickets[i].flat().map(n=>n?`<button class="g-tnum ${marked[i].has(n)?'mark':''} ${n===last?'last':''}" data-p="${i}" data-n="${n}">${n}</button>`:'<span class="g-tnum blank"></span>').join('')}</div>
   <button class="g-btn" data-claim="${i}">Claim Full House</button></div>`).join('')}<div id="gEnd"></div>`);
  $('#tCall').onclick=()=>{let n;do{n=1+rnd(90)}while(called.includes(n));called.push(n);render('📣 Number '+n+'!')};
  $$('.g-tnum[data-n]').forEach(b=>b.onclick=()=>{const p=+b.dataset.p,n=+b.dataset.n;
   if(!called.includes(n)){render('⚠️ '+n+' not called yet!');return}
   marked[p].has(n)?marked[p].delete(n):marked[p].add(n);render()});
  $$('[data-claim]').forEach(b=>b.onclick=()=>{const i=+b.dataset.claim;
   const nums=tickets[i].flat().filter(Boolean);
   if(nums.every(n=>called.includes(n)&&marked[i].has(n)))$('#gEnd').innerHTML=winHtml(ps[i],'Full House! All 15 numbers.');
   else render('❌ '+ps[i]+' — not full house yet ('+marked[i].size+'/15 marked)')});
 }
 render();
}

/* ---------- TRUTH OR DARE CAFÉ EDITION ---------- */
function tod(){
 const ps=players();let turn=0;
 const truths=['Sabse ajeeb khana jo tumne khaya?','Doston me sabse zyada khana kaun khata hai?','Last time bill se kab bhaage the?','Apni sabse embarrassing café moment batao','Ek dish jo tum kabhi order nahi karoge?','Phone me last food photo kya hai, dikhao','Sabse mehenga khana jo tumne khaya?','Agar café tumhara hota toh pehla rule kya hota?'];
 const dares=['Waiter ko thank you gaake bolo','Dish ka naam funny accent me bolo','Table pe sabke liye paani bharo','Best foodie pose me photo khicho','30 second me menu ki 10 dishes bolo','Apne dost ki acting karo','Bina bole order samjhao, sirf ishare se','Sabko ek-ek compliment do'];
 function render(prompt){
  shell('🔥 Truth or Dare','Café Edition · safe & funny',`
  <div class="g-card" style="text-align:center"><div class="g-big">🎯 ${esc(ps[turn])}</div>
  ${prompt?`<p class="g-msg" style="font-size:22px">${esc(prompt)}</p><button class="g-btn primary" id="tdNext">Done — next player</button>`
  :`<div class="g-row" style="justify-content:center"><button class="g-btn primary" id="tdTruth">Truth</button><button class="g-btn dark" id="tdDare">Dare</button></div>`}
  </div>`);
  const t=$('#tdTruth'),d=$('#tdDare'),n=$('#tdNext');
  if(t)t.onclick=()=>render('🤔 '+pick(truths));
  if(d)d.onclick=()=>render('🔥 '+pick(dares));
  if(n)n.onclick=()=>{turn=(turn+1)%ps.length;render()};
 }
 render();
}

/* ---------- QUIZ BATTLE ---------- */
function quiz(){
 const ps=players();let turn=0,qi=0,scores=ps.map(()=>0);
 const qs=shuffle([
  ['Coffee beans kis fruit se aate hain?',['Cherry','Berry','Nut','Seed pod'],0],
  ['Pizza originally kis country ka hai?',['France','Italy','Spain','Greece'],1],
  ['Sushi me main ingredient kya hai?',['Noodles','Bread','Rice','Potato'],2],
  ['Chai me caffeine coffee se…?',['Zyada','Kam','Barabar','Zero'],1],
  ['Croissant kis country se famous hai?',['Italy','Germany','France','Austria'],2],
  ['Paneer kis se banta hai?',['Dahi','Doodh','Cream','Butter'],1],
  ['World ki sabse zyada peeyi jaane wali drink (paani ke baad)?',['Coffee','Chai','Cola','Juice'],1],
  ['Nachos kis cuisine se hai?',['Italian','Mexican','Thai','Japanese'],1],
  ['Tiramisu me kaunsi flavour main hai?',['Chocolate','Coffee','Vanilla','Strawberry'],1],
  ['Avocado ko aur kya kehte hain?',['Butter fruit','King fruit','Star fruit','Dragon fruit'],0],
  ['Espresso shot me takreeban kitna ml hota hai?',['10ml','30ml','100ml','250ml'],1],
  ['Biryani me khushboo ke liye kya dalta hai?',['Kesar','Cocoa','Vanilla','Coffee'],0]
 ]).slice(0,10);
 function render(msg){
  if(qi>=qs.length){const w=ps[scores.indexOf(Math.max(...scores))];
   shell('🧠 Quiz Battle','Final score',winHtml(w,ps.map((p,i)=>p+' '+scores[i]).join(' · ')));return}
  const [q,opts]=qs[qi];
  shell('🧠 Quiz Battle',`Question ${qi+1}/10 · ${ps[turn]} to answer`,`
  <div class="g-score">${ps.map((p,i)=>`<span class="g-pill ${turn===i?'on':''}">${esc(p)} ${scores[i]}</span>`).join('')}</div>
  <div class="g-card"><p class="g-msg" style="font-size:21px">${esc(q)}</p>
  <div class="g-grid">${opts.map((o,i)=>`<button class="g-btn" data-a="${i}" style="padding:16px">${esc(o)}</button>`).join('')}</div>
  <p class="g-msg">${esc(msg||'')}</p></div>`);
  $$('#gamesOverlay [data-a]').forEach(b=>b.onclick=()=>{
   const correct=+b.dataset.a===qs[qi][2];
   if(correct)scores[turn]+=10;
   qi++;turn=(turn+1)%ps.length;render(correct?'✅ Correct! +10':'❌ Galat! Sahi jawab: '+qs[qi-1][1][qs[qi-1][2]])});
 }
 render();
}

window.MudGames={open,close,hub,start,_shell:shell,_esc:esc,_stop:stopAll,_every:every,_later:later,_viz:VIZ,getMode:()=>mode,setMode:m=>{mode=m},_isOpen:()=>overlayOpen};
})();
