/* Mud Coffee Games v2 — lazy-loaded on Play tap. Solo AI local/offline; Friends/Table real multi-phone sync via games-sync.js (MQTT, loaded only for multiplayer). */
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
const SOLO=[['ludo','Ludo vs AI','Race 2 tokens home. Smart AI, fair fight.'],['fruit','Fruit Slice','Slice fruits, dodge bombs, beat AI score.'],['uno','Cards vs AI','Uno-type colour cards vs AI.'],['penalty','Penalty Shootout','5 shots, then defend vs AI.'],['g2048','2048 Puzzle','Swipe and merge to 2048.']];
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

/* ---------- LUDO (fast race: 2 tokens, 28-cell loop, capture, exact finish) ---------- */
function ludo(){
 const ps=mode==='solo'?['You','AI Dost']:players().slice(0,4), cols=['🔴','🔵','🟢','🟡'];
 let pos=ps.map(()=>[-1,-1]), turn=0, dice=0, msg=ps[0]+' to roll';
 const track=[];for(let i=0;i<28;i++)track.push(i);
 function cellPos(p,tok){const v=pos[p][tok];return v<0?-1:(v>=28?99:(v+p*7)%28)}
 function render(){
  const cells=track.map(c=>{let s='';ps.forEach((_,p)=>pos[p].forEach((_,t)=>{if(cellPos(p,t)===c)s+=`<span class="g-token" data-p="${p}" data-t="${t}">${cols[p]}</span>`}));return `<div class="g-cell ${c%7===0?'safe':''}">${s||'·'}</div>`}).join('');
  shell('🎲 Ludo',mode==='solo'?'You vs AI Dost · balanced, not easy':ps.join(' vs '),`
  <div class="g-score">${ps.map((p,i)=>`<span class="g-pill ${turn===i?'on':''}">${cols[i]} ${esc(p)} · home ${pos[i].filter(v=>v>=28).length}/2</span>`).join('')}</div>
  <div class="g-board">${cells}<div class="g-cell home">🏠</div></div>
  <div class="g-row">${ps.map((p,i)=>`<span class="g-pill">Base ${cols[i]} ${pos[i].map((v,t)=>v<0?`<button class="g-token-btn" data-p="${i}" data-t="${t}" aria-label="${esc(p)} token ${t+1} base">${cols[i]}</button>`:'').join('')||'—'}</span>`).join('')}</div>
  <p class="g-note">Roll 6 to bring a token out. Land on opponent to capture (safe cells are orange). Exact roll to finish. Tap your token after rolling.</p>
  <div class="g-row" style="align-items:center"><span class="g-dice">${dice?'⚀⚁⚂⚃⚄⚅'[dice-1]:'🎲'}</span><button class="g-btn primary" id="roll" ${(mode==='solo'&&turn===1)||dice?'disabled':''}>Roll dice</button><span class="g-msg">${esc(msg)}</span></div><div id="gEnd"></div>`);
  const r=$('#roll');if(r)r.onclick=roll;
  $$('.g-token,.g-token-btn').forEach(el=>el.onclick=()=>{if(dice&&+el.dataset.p===turn&&!(mode==='solo'&&turn===1))move(+el.dataset.t)});
 }
 function movable(p){return pos[p].map((v,t)=>({v,t})).filter(({v})=>v<28&&(v>=0||dice===6)&&v+dice<=28)}
 function roll(){dice=1+rnd(6);const mv=movable(turn);
  if(!mv.length){msg=`${ps[turn]} rolled ${dice} — no move`;render();later(next,900);return}
  msg=`${ps[turn]} rolled ${dice} — tap a ${cols[turn]} token`;render();
  if(mode==='solo'&&turn===1)later(()=>move(aiPick(mv)),800);
 }
 function aiPick(mv){ // smart: capture > finish > enter > advance furthest; small randomness keeps ~50-50
  let best=mv[0],bs=-1;mv.forEach(({v,t})=>{let s=v+dice+Math.random()*6;const dest=v<0?0:v+dice;
   if(dest>=28)s+=30;if(v<0)s+=18;
   const dc=(dest+turn*7)%28;pos.forEach((pp,p)=>{if(p!==turn)pp.forEach(vv=>{if(vv>=0&&vv<28&&(vv+p*7)%28===dc&&dc%7!==0)s+=40})});
   if(s>bs){bs=s;best={v,t}}});return best.t}
 function move(t){if(!dice)return;let v=pos[turn][t];v=v<0?0:v+dice;pos[turn][t]=v;let extra=dice===6;
  if(v<28){const dc=(v+turn*7)%28;if(dc%7!==0)pos.forEach((pp,p)=>{if(p!==turn)pp.forEach((vv,tt)=>{if(vv>=0&&vv<28&&(vv+p*7)%28===dc){pos[p][tt]=-1;extra=true;msg=`${ps[turn]} captured ${ps[p]}!`}})})}
  if(pos[turn].every(x=>x>=28)){render();$('#gEnd').innerHTML=winHtml(ps[turn],'Both tokens home.');return}
  msg=extra?`${ps[turn]} gets another turn`:`${ps[(turn+1)%ps.length]} to roll`;dice=0;
  if(!extra)turn=(turn+1)%ps.length;render();
  if(mode==='solo'&&turn===1)later(roll,900);
 }
 function next(){turn=(turn+1)%ps.length;dice=0;msg=ps[turn]+' to roll';render();if(mode==='solo'&&turn===1)later(roll,900)}
 render();
}

/* ---------- FRUIT SLICE ---------- */
function fruit(){
 const ps=mode==='solo'?['You']:players();let pi=0,scores=ps.map(()=>0);
 function round(){
  shell('🍉 Fruit Slice',mode==='solo'?'Beat AI Dost score in 45 seconds':`${ps[pi]} playing · ${pi+1}/${ps.length}`,`
  <div class="g-score"><span class="g-pill on" id="fScore">Score 0</span><span class="g-pill" id="fTime">45s</span>${mode==='solo'?'<span class="g-pill" id="fAi">AI 0</span>':scores.map((s,i)=>`<span class="g-pill">${esc(ps[i])} ${s}</span>`).join('')}</div>
  <canvas class="g-canvas" id="fCv"></canvas><p class="g-note">Swipe / drag to slice fruits. Bomb = −20 and combo lost. Golden fruit = +25.</p><div id="gEnd"></div>`);
  const cv=$('#fCv'),ctx=cv.getContext('2d');let W,H;function size(){W=cv.width=cv.clientWidth*devicePixelRatio;H=cv.height=cv.clientHeight*devicePixelRatio}size();
  let items=[],score=0,ai=0,time=45,last=performance.now(),spawn=0,pointer=null,trail=[];
  const fruits=[['🍉',10],['🍎',10],['🍊',10],['🍓',15],['🥝',15],['🍍',20],['⭐',25]];
  function add(){const bomb=Math.random()<.16,gold=!bomb&&Math.random()<.07;const f=gold?fruits[6]:pick(fruits.slice(0,6));
   items.push({x:Math.random()*W*.8+W*.1,y:H+40,vx:(Math.random()-.5)*W*.25,vy:-(H*.95+Math.random()*H*.35),r:(gold?30:34)*devicePixelRatio,e:bomb?'💣':f[0],pts:bomb?-20:f[1],bomb,rot:Math.random()*6,vr:(Math.random()-.5)*4})}
  cv.onpointerdown=e=>{pointer={x:e.offsetX*devicePixelRatio,y:e.offsetY*devicePixelRatio};trail=[pointer]};
  cv.onpointermove=e=>{if(!pointer)return;const p={x:e.offsetX*devicePixelRatio,y:e.offsetY*devicePixelRatio};trail.push(p);if(trail.length>14)trail.shift();
   items.forEach(it=>{if(!it.cut&&Math.hypot(it.x-p.x,it.y-p.y)<it.r+18*devicePixelRatio){it.cut=true;score=Math.max(0,score+it.pts);$('#fScore').textContent='Score '+score}}) ;pointer=p};
  cv.onpointerup=cv.onpointercancel=()=>{pointer=null;trail=[]};
  const tick=every(()=>{time--;$('#fTime')&&($('#fTime').textContent=time+'s');
   if(mode==='solo'){ai+=rnd(9)+3;const a=$('#fAi');if(a)a.textContent='AI '+ai} // AI pace ~ player pace: fair race
   if(time<=0){stopAll();scores[pi]=score;
    if(mode==='solo'){$('#gEnd').innerHTML=score>=ai?winHtml('You',`You ${score} · AI ${ai}`):`<div class="g-card"><div class="g-big">AI Dost wins ${ai}–${score}</div><button class="g-btn primary" onclick="MudGames.hub()">Rematch</button></div>`}
    else if(pi<ps.length-1){pi++;round()}else{const w=ps[scores.indexOf(Math.max(...scores))];$('#gEnd').innerHTML=winHtml(w,ps.map((p,i)=>p+' '+scores[i]).join(' · '))}}
  },1000);
  function frame(now){const dt=Math.min(.033,(now-last)/1000);last=now;spawn-=dt;if(spawn<=0){add();if(Math.random()<.5)add();spawn=.55}
   ctx.clearRect(0,0,W,H);items=items.filter(it=>it.y<H+90&&!it.cut);
   items.forEach(it=>{it.vy+=H*1.15*dt;it.x+=it.vx*dt;it.y+=it.vy*dt;it.rot+=it.vr*dt;
    ctx.save();ctx.translate(it.x,it.y);ctx.rotate(it.rot);ctx.font=(it.r*1.7)+'px serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(it.e,0,0);ctx.restore()});
   if(trail.length>1){ctx.strokeStyle='#fff';ctx.lineWidth=4*devicePixelRatio;ctx.lineCap='round';ctx.beginPath();trail.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.stroke()}
   raf=requestAnimationFrame(frame)}
  raf=requestAnimationFrame(frame);
 }
 round();
}

/* ---------- UNO-TYPE CARDS ---------- */
function uno(){
 const ps=mode==='solo'?['You','AI Dost']:players().slice(0,4),cols=['red','yellow','green','blue'];
 let deck=[],hands=ps.map(()=>[]),top=null,turn=0,dir=1,msg='',hide=mode!=='solo';
 function build(){deck=[];cols.forEach(c=>{for(let n=0;n<=9;n++)deck.push({c,v:String(n)});['⊘','⇄','+2'].forEach(v=>deck.push({c,v}))});for(let i=0;i<4;i++)deck.push({c:'wild',v:'★'});shuffle(deck)}
 build();ps.forEach((_,i)=>{for(let k=0;k<7;k++)hands[i].push(deck.pop())});top=deck.pop();while(top.c==='wild'){deck.unshift(top);top=deck.pop()}
 const canPlay=card=>card.c==='wild'||card.c===top.c||card.v===top.v;
 function render(){
  if(hide&&mode!=='solo'){shell('🃏 Cards','Pass the phone',`<div class="g-card" style="text-align:center"><div class="g-big">📱 ${esc(ps[turn])}</div><p class="g-msg">Tap when you have the phone. Others, no peeking!</p><button class="g-btn primary" id="uShow">Show my cards</button></div>`);
   $('#uShow').onclick=()=>{hide=false;render()};return}
  shell('🃏 Uno-type Cards',ps.join(' vs '),`
  <div class="g-score">${ps.map((p,i)=>`<span class="g-pill ${turn===i?'on':''}">${esc(p)} · ${hands[i].length} cards</span>`).join('')}</div>
  <div class="g-row" style="align-items:center"><span>Top card</span><button class="g-uno ${top.c}">${top.v}</button>
  <button class="g-btn" id="uDraw" ${mode==='solo'&&turn===1?'disabled':''}>Draw card</button><span class="g-msg">${esc(msg||ps[turn]+' to play')}</span></div>
  <b>${esc(ps[turn])} hand</b><div class="g-cards">${hands[turn].map((c,i)=>`<button class="g-uno ${c.c}" data-i="${i}" ${canPlay(c)&&!(mode==='solo'&&turn===1)?'':'disabled style="opacity:.45"'}>${c.v}</button>`).join('')}</div><div id="gEnd"></div>`);
  $$('.g-cards .g-uno').forEach(b=>b.onclick=()=>play(+b.dataset.i));
  const dr=$('#uDraw');if(dr)dr.onclick=()=>{draw(turn,1);msg=ps[turn]+' drew a card';advance(1)};
 }
 function draw(p,n){for(let i=0;i<n;i++){if(!deck.length)build();hands[p].push(deck.pop())}}
 function advance(steps){turn=(turn+dir*steps+ps.length*2)%ps.length;hide=mode!=='solo';render();
  if(mode==='solo'&&turn===1)later(aiTurn,900)}
 function play(i){const card=hands[turn].splice(i,1)[0];
  if(card.c==='wild'){card.c=pick(cols);msg='Wild! Colour is '+card.c}
  top=card;
  if(!hands[turn].length){render();$('#gEnd').innerHTML=winHtml(ps[turn],'First to empty hand.');return}
  if(hands[turn].length===1)msg=ps[turn]+' says UNO! 🔥';
  let steps=1;
  if(card.v==='⇄'){dir*=-1;if(ps.length===2)steps=2}
  if(card.v==='⊘')steps=2;
  if(card.v==='+2'){const nxt=(turn+dir+ps.length)%ps.length;draw(nxt,2);steps=2;msg=ps[nxt]+' draws 2'}
  advance(steps)}
 function aiTurn(){const hand=hands[1],idxs=hand.map((c,i)=>canPlay(c)?i:-1).filter(i=>i>=0);
  if(!idxs.length){draw(1,1);msg='AI drew a card';advance(1);return}
  // smart AI: prefer action cards, keep wild last; 15% random keeps it fair
  idxs.sort((a,b)=>(['+2','⊘','⇄'].includes(hand[b].v)?2:hand[b].c==='wild'?-2:0)-(['+2','⊘','⇄'].includes(hand[a].v)?2:hand[a].c==='wild'?-2:0));
  play(Math.random()<.15?pick(idxs):idxs[0])}
 render();
}

/* ---------- PENALTY SHOOTOUT ---------- */
function penalty(){
 const ps=mode==='solo'?['You','AI Dost']:players();let pi=0,scores=ps.map(()=>0);
 function round(){
  let shots=0,goals=0,phase='shoot',locked=false,msg=mode==='solo'?'Aim: tap a corner of the goal':'Tap a corner to shoot';
  function render(){
   shell('⚽ Penalty Shootout',mode==='solo'?'5 shots, then 5 saves vs AI':`${ps[pi]} shooting · ${pi+1}/${ps.length}`,`
   <div class="g-score"><span class="g-pill on">${esc(ps[pi])} goals ${goals}</span><span class="g-pill">${phase==='shoot'?'Shot':'Save'} ${Math.min(shots+1,5)}/5</span>${mode!=='solo'?scores.map((s,i)=>`<span class="g-pill">${esc(ps[i])} ${s}</span>`).join(''):''}</div>
   <div class="g-goal">${Array.from({length:9},(_,i)=>`<button class="g-zone" data-z="${i}">${i===4?'🧤':''}</button>`).join('')}</div>
   <p class="g-msg" style="text-align:center">${esc(msg)}</p><div id="gEnd"></div>`);
   $$('.g-zone').forEach(b=>b.onclick=()=>kick(+b.dataset.z));
  }
  function kick(z){if(locked)return;
   if(phase==='shoot'){
    // keeper reads corners well: centre easiest to save, corners ~55% goal => balanced
    const corner=[0,2,6,8].includes(z),edge=[1,3,5,7].includes(z);
    const saveP=z===4?.8:edge?.55:.42, saved=Math.random()<saveP;
    if(!saved)goals++;shots++;msg=saved?'🧤 Saved by AI keeper!':'⚽ GOAL!';
    if(shots>=5){if(mode==='solo'){phase='save';shots=0;scores[0]=goals;goals=0;msg='Now defend! Tap where AI will shoot'}else finish()}
   }else{
    const aiZone=pick([0,1,2,3,5,6,7,8,0,2,6,8]); // AI favours corners
    const saved=z===aiZone||(Math.abs(z-aiZone)===1&&Math.random()<.35);
    if(!saved)goals++;shots++;msg=saved?'🧤 You saved it!':'⚽ AI scored';
    if(shots>=5){locked=true;scores[1]=goals;render();
     $('#gEnd').innerHTML=scores[0]>=scores[1]?winHtml('You',`You ${scores[0]} · AI ${scores[1]}`):`<div class="g-card"><div class="g-big">AI Dost wins ${scores[1]}–${scores[0]}</div><button class="g-btn primary" onclick="MudGames.hub()">Rematch</button></div>`;return}
   }
   render();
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

/* ---------- DRAW & GUESS ---------- */
function draw(){
 const ps=players(),words=['pizza','coffee cup','elephant','bicycle','birthday cake','guitar','umbrella','train','banana','house','fish','car','flower','rocket','dog','ice cream','book','phone','tree','boat'];
 let roundN=0,scores=ps.map(()=>0);
 function round(){
  const drawer=roundN%ps.length,word=pick(words);
  shell('✏️ Draw & Guess',`Round ${roundN+1} · ${ps[drawer]} draws`,`
  <div class="g-card" style="text-align:center"><p class="g-msg">📱 Pass phone to <b>${esc(ps[drawer])}</b>. Others look away!</p>
  <button class="g-btn primary" id="dShow">I am ${esc(ps[drawer])} — show word</button></div>`);
  $('#dShow').onclick=()=>{
   shell('✏️ Draw & Guess',`${ps[drawer]} is drawing`,`
   <div class="g-score"><span class="g-pill on">Word: ${esc(word)}</span><span class="g-pill" id="dTime">60s</span></div>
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
   const tick=every(()=>{time--;const t=$('#dTime');if(t)t.textContent=time+'s';if(time<=0)guess(img())},1000);
   $('#dDone').onclick=()=>guess(img());
   function guess(data){stopAll();
    shell('✏️ Draw & Guess','Guessers: what is this?',`
    <img src="${data}" style="width:100%;border:2px solid #e8d2ba;border-radius:20px;background:#fff">
    <div class="g-row"><input class="g-input" id="dGuess" placeholder="Your guess" style="flex:1"><button class="g-btn primary" id="dCheck">Guess</button></div>
    <p class="g-msg" id="dMsg"></p><div id="gEnd"></div>`);
    let tries=3;
    $('#dCheck').onclick=()=>{const g=$('#dGuess').value.trim().toLowerCase();
     if(g===word){scores[drawer]+=50;const guesser=ps[(drawer+1)%ps.length];scores[(drawer+1)%ps.length]+=50;
      $('#gEnd').innerHTML=`<div class="g-card"><div class="g-big">✅ Correct! ${esc(word)}</div><p>${ps.map((p,i)=>esc(p)+' '+scores[i]).join(' · ')}</p><button class="g-btn primary" id="dNext">Next round</button></div>`;
      $('#dNext').onclick=()=>{roundN++;if(roundN>=ps.length*2){const w=ps[scores.indexOf(Math.max(...scores))];$('#gEnd').innerHTML=winHtml(w,ps.map((p,i)=>p+' '+scores[i]).join(' · '))}else round()}}
     else{tries--;$('#dMsg').textContent=tries>0?`Nope! ${tries} tries left`:`Out of tries — it was ${word}`;
      if(!tries){$('#gEnd').innerHTML='<button class="g-btn primary" id="dNext2">Next round</button>';
       $('#dNext2').onclick=()=>{roundN++;if(roundN>=ps.length*2){const w=ps[scores.indexOf(Math.max(...scores))];$('#gEnd').innerHTML=winHtml(w,ps.map((p,i)=>p+' '+scores[i]).join(' · '))}else round()}}}};
   }
  };
 }
 round();
}

/* ---------- TAMBOLA ---------- */
function tambola(){
 const ps=players();
 function ticket(){const cols=shuffle([0,1,2,3,4,5,6,7,8]).slice(0,5).sort((a,b)=>a-b);const rows=[Array(9).fill(0),Array(9).fill(0),Array(9).fill(0)];
  // simple valid-ish ticket: 5 numbers per row from distinct columns
  for(let r=0;r<3;r++){const cs=shuffle([0,1,2,3,4,5,6,7,8]).slice(0,5);
   cs.forEach(c=>{let n;do{n=c===8?80+rnd(11):c*10+1+rnd(10)}while(rows.flat().includes(n));rows[r][c]=n})}
  return rows}
 let tickets=ps.map(ticket),called=[],marked=ps.map(()=>new Set());
 function render(msg){
  shell('🎟️ Tambola',mode==='table'?'All tables · one caller':'Caller draws, tap your numbers',`
  <div class="g-row" style="align-items:center"><button class="g-btn primary" id="tCall" ${called.length>=90?'disabled':''}>Call next number</button>
  <span class="g-big" style="margin:0">${called.length?called[called.length-1]:'—'}</span><span class="g-note">Called: ${called.slice(-12).join(', ')||'none'}</span></div>
  <p class="g-msg">${esc(msg||'First full house wins. Tap numbers on your ticket when called.')}</p>
  ${ps.map((p,i)=>`<div class="g-card"><b>${esc(p)}</b> <span class="g-note">marked ${marked[i].size}/15</span>
   <div class="g-tambola">${tickets[i].flat().map(n=>n?`<button class="g-tnum ${marked[i].has(n)?'mark':''}" data-p="${i}" data-n="${n}">${n}</button>`:'<span class="g-tnum blank"></span>').join('')}</div>
   <button class="g-btn" data-claim="${i}">Claim Full House</button></div>`).join('')}<div id="gEnd"></div>`);
  $('#tCall').onclick=()=>{let n;do{n=1+rnd(90)}while(called.includes(n));called.push(n);render('Number '+n+'!')};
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

window.MudGames={open,close,hub,start,_shell:shell,_esc:esc,_stop:stopAll,_every:every,_later:later,getMode:()=>mode,setMode:m=>{mode=m},_isOpen:()=>overlayOpen};
})();
