const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let favs=new Set(JSON.parse(sessionStorage.getItem('favs')||'[]'));let state={settings:{},categories:[],dishes:[],tables:[],demo:false},cat='All',cart=JSON.parse(sessionStorage.getItem('cart')||'[]'),adminToken=sessionStorage.getItem('adminToken')||'',adminData={orders:[],team:[],loyalty:[],analytics:{}},adminTab='Orders',editing=null;
const money=n=>`${state.settings.currency||'₹'}${Number(n||0).toLocaleString('en-IN')}`;
const portion=d=>[d.serves&&`Serves ${d.serves}`,d.portion_size,d.pieces].filter(Boolean).join(' · ');
const hasModel=d=>{const u=String(d?.model_url||'').trim();return u.length>4&&!/^(null|undefined)$/i.test(u)&&/\.glb(\?|#|$)/i.test(u)};
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2400)}
async function api(path,opts={}){const r=await fetch(path,{headers:{'Content-Type':'application/json',...(adminToken?{Authorization:`Bearer ${adminToken}`}:{})},...opts});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Request failed');return d}
async function load(){
 try{state=await api('/api/menu')}catch(e){state={...window.SEED,demo:true}}
 $('#demoBanner').classList.toggle('hidden',!state.demo);
 const s=state.settings||{};$('#cafeName').textContent=(s.cafe_name||'Mud Coffee').toUpperCase();$('#tagline').textContent=s.tagline||'';$('#offerText').textContent=s.offer_text||'';
 if(s.logo_url)$('#logoBtn').innerHTML=`<img src="${esc(s.logo_url)}" style="width:100%;height:100%;object-fit:cover;border-radius:14px">`;
 renderCats();renderMenu();renderCart();renderFeatured();
 const q=new URLSearchParams(location.search),hq=new URLSearchParams(location.hash.replace(/^#/,''));
 const tok=q.get('table')||hq.get('table');
 if(tok){const t=state.tables.find(x=>x.token===tok||x.name===tok);if(t){setTable(t.name);toast(`${t.name} selected from your table QR`)}}
}
const catIcon=n=>/coffee|beverage|drink/i.test(n)?'☕':/pizza/i.test(n)?'🍕':/pasta/i.test(n)?'🍝':/dessert|sweet/i.test(n)?'🍰':/breakfast/i.test(n)?'🥑':/starter|snack/i.test(n)?'🍟':/main/i.test(n)?'🍽':'✦';
function dishMatches(d){const q=($('#search')?.value||'').toLowerCase(),veg=$('#vegOnly')?.checked;return d.published!==false&&(!veg||d.veg)&&(!q||`${d.name} ${d.category} ${d.description} ${d.tags}`.toLowerCase().includes(q))}
function renderCats(){const names=['All',...state.categories.map(c=>c.name)];$('#cats').innerHTML=names.map(n=>{const c=state.dishes.filter(d=>dishMatches(d)&&(n==='All'||d.category===n)).length;return `<button type="button" class="${cat===n?'active':''}" data-cat="${esc(n)}" aria-pressed="${cat===n}"><span>${n==='All'?'▦':catIcon(n)} ${n==='All'?'<span class="cat-full">All Items</span><span class="cat-short">All</span>':esc(n)}</span><small>${c}</small></button>`}).join('')}
function selectCat(n){cat=n;const s=$('#search');if(s&&s.value)s.value='';renderCats();renderMenu();const t=document.querySelector('#menu .catTitle')||document.getElementById('menu');if(t)t.scrollIntoView({behavior:'smooth',block:'start'})}
function renderFeatured(){const dishes=state.dishes.filter(d=>d.published!==false);const feat=dishes.find(d=>hasModel(d))||dishes[0];const coffee=dishes.find(d=>/cappuccino|latte|coffee/i.test(d.name)&&d.photo_url)||feat;
 
 if(!feat)return;if(feat.photo_url)$('#featuredImg').src=feat.photo_url;$('#featuredName').textContent=feat.name;
 $('#featuredMeta').textContent=[money(feat.price),portion(feat),hasModel(feat)?'3D & AR available':'Photo preview'].filter(Boolean).join(' · ');
 $('#featuredBtn').textContent=hasModel(feat)?'View in 3D & AR':'View dish';$('#featuredBtn').onclick=()=>openDish(feat.id);
 const wd=$('#watchDemo');if(wd)wd.onclick=()=>openDish(feat.id);const ai=$('#arImg');if(ai&&feat.photo_url)ai.src=feat.photo_url;const ab=$('#arBtn');if(ab)ab.onclick=()=>openDish(feat.id)}
function dishCard(d){const tags=String(d.tags||'').split(',').map(t=>t.trim()).filter(Boolean);
 const best=tags.some(t=>/best|must|signature|popular/i.test(t));
 const q=qtyOf(d.id);
 return `<article class="card ${d.sold_out?'soldout':''}" onclick="if(!event.target.closest('button'))openDish(${d.id})">
 <div class="thumbwrap"><button class="heartbtn ${favs.has(d.id)?'fav':''}" aria-label="Favourite ${esc(d.name)}" onclick="toggleFav(${d.id},this)">${favs.has(d.id)?'♥':'♡'}</button><div class="cardbadges">${best?'<span class="badge best">★ BESTSELLER</span>':''}${hasModel(d)?'<span class="badge">3D &amp; AR</span>':''}</div>
 ${d.photo_url?`<img loading="lazy" decoding="async" src="${esc(d.photo_url)}" alt="${esc(d.name)}" onerror="this.outerHTML='<div class=thumb-fallback>🍽</div>'">`:'<div class="thumb-fallback">🍽</div>'}</div>
 <div class="cardbody">
  <h3>${esc(d.name)}</h3>
  <div class="price">${money(d.price)}</div>
  ${portion(d)?`<div class="portion">${esc(portion(d))}</div>`:''}
  ${d.description?`<p class="desc">${esc(d.description)}</p>`:''}
  ${d.nutrition?`<div class="nutrition">${esc(d.nutrition)}</div>`:''}
  <div style="margin-top:7px"><span class="tag ${d.veg?'veg':'nonveg'}">${d.veg?'● VEG':'● NON-VEG'}</span>${tags.map(t=>`<span class="tag">${esc(t.toUpperCase())}</span>`).join('')}</div>
  <button class="view3d" onclick="openDish(${d.id})">${hasModel(d)?'◉ View in 3D &amp; AR':'View dish →'}</button>
  ${d.sold_out?'<button class="addbtn soldoutbtn" disabled>SOLD OUT</button>':q?`<div class="qtybar"><button onclick="changeQty(${d.id},-1);renderMenu()">−</button><strong>${q}</strong><button onclick="changeQty(${d.id},1);renderMenu()">+</button></div>`:`<button class="addbtn" aria-label="Add ${esc(d.name)}" onclick="addCart(${d.id});renderMenu()">+</button>`}
 </div></article>`}
function renderMenu(){
 const q=$('#search').value.toLowerCase(),veg=$('#vegOnly').checked;
 let dishes=state.dishes.filter(d=>dishMatches(d)&&(cat==='All'||d.category===cat));renderCats();
 if(cat!=='All'||q){$('#menu').innerHTML=`<h2 class="catTitle">${esc(q?'Results':cat)}</h2><p class="catCount">${dishes.length} item${dishes.length===1?'':'s'}${veg?' · Veg only':''}</p><div class="grid">${dishes.map(dishCard).join('')||'<div class="empty">No dishes found. Try another search.</div>'}</div>`;return}
 const known=new Set(state.categories.map(c=>c.name));const extra=dishes.filter(d=>!known.has(d.category));
 $('#menu').innerHTML=(extra.length?`<h2 class="catTitle">Menu</h2><p class="catCount">${extra.length} items</p><div class="grid">${extra.map(dishCard).join('')}</div>`:'')+state.categories.map(c=>{const ds=dishes.filter(d=>d.category===c.name);return ds.length?`<h2 class="catTitle">${esc(c.name)}</h2><p class="catCount">${ds.length} item${ds.length>1?'s':''}</p><div class="grid">${ds.map(dishCard).join('')}</div>`:''}).join('');
}
window.toggleFav=(id,btn)=>{favs.has(id)?favs.delete(id):favs.add(id);sessionStorage.setItem('favs',JSON.stringify([...favs]));btn.classList.toggle('fav',favs.has(id));btn.textContent=favs.has(id)?'♥':'♡'};
window.openDish=id=>{const d=state.dishes.find(x=>x.id==id);if(!d)return;
 $('#sheetBody').innerHTML=`<img class="heroimg" src="${esc(d.photo_url||'')}" onerror="this.style.display='none'">
 <h2 class="dish-title">${esc(d.name)}</h2><div class="price">${money(d.price)}</div>
 <p class="desc">${esc(d.description)}</p><p class="muted">${esc(d.nutrition||'')}</p>
 <div class="tiles"><div class="tile"><small>Serves</small><strong>${esc(d.serves||'—')}</strong></div><div class="tile"><small>Portion</small><strong>${esc(d.portion_size||'—')}</strong></div><div class="tile"><small>Pieces</small><strong>${esc(d.pieces||'—')}</strong></div></div>
 ${d.dimensions?`<p class="muted">Size: ${esc(d.dimensions)}</p>`:''}
 ${hasModel(d)?`<div id="modelBox"></div>`:'<p class="muted">3D model coming soon for this dish.</p>'}
 <button class="primary big" ${d.sold_out?'disabled':''} onclick="addCart(${d.id});closeSheets()">${d.sold_out?'Sold out':`Add to order · ${money(d.price)}`}</button>`;
 $('#sheet').classList.remove('hidden');document.body.style.overflow='hidden';if(hasModel(d))show3D(d.id)};
window.show3D=id=>{const d=state.dishes.find(x=>x.id==id);if(!d||!hasModel(d))return;const scale=Number(d.model_scale||1);
 const box=$('#modelBox');if(!box)return;
 box.innerHTML=`<div class="model-wrap"><div class="model-loading" id="modelLoading"><div class="spinner"></div><span>Loading 3D…</span></div>
 <model-viewer src="${esc(d.model_url)}" ${d.usdz_url?`ios-src="${esc(d.usdz_url)}"`:''} ${d.photo_url?`poster="${esc(d.photo_url)}"`:''} alt="${esc(d.name)} in 3D" camera-controls touch-action="pan-y" auto-rotate auto-rotate-delay="800" rotation-per-second="18deg" ar ar-modes="webxr scene-viewer quick-look" ar-scale="fixed" scale="${scale} ${scale} ${scale}" shadow-intensity="1.1" shadow-softness="0.8" exposure="1.08" environment-image="neutral" loading="eager" reveal="auto">
 <button slot="ar-button" class="primary arbtn">📱 View on My Table (AR)</button></model-viewer></div>
 <p class="muted" style="text-align:center">Drag to rotate · Pinch to zoom · AR places it at real size on your table</p>`;
 const mv=box.querySelector('model-viewer'),ld=box.querySelector('#modelLoading');
 mv.addEventListener('load',()=>{ld.style.display='none'});
 mv.addEventListener('error',()=>{ld.innerHTML='<span>3D could not load — check connection and reopen.</span>'});
 mv.addEventListener('progress',e=>{const pct=Math.round((e.detail.totalProgress||0)*100);if(pct>0&&pct<100)ld.querySelector('span').textContent=`Loading 3D… ${pct}%`})};
window.addCart=id=>{const l=cart.find(x=>x.dish_id==id&&!x.loyalty_free);l?l.qty++:cart.push({dish_id:id,qty:1});saveCart();toast('Added to order')};
window.changeQty=(id,d)=>{const l=cart.find(x=>x.dish_id==id&&!x.loyalty_free);if(l){l.qty+=d;if(l.qty<1)cart=cart.filter(x=>!(x.dish_id==id&&!x.loyalty_free))}saveCart()};
function saveCart(){sessionStorage.setItem('cart',JSON.stringify(cart));renderCart()}
const qtyOf=id=>(cart.find(x=>x.dish_id==id&&!x.loyalty_free)||{}).qty||0;
function cartSubtotal(){return cart.reduce((sum,l)=>{const d=state.dishes.find(x=>x.id==l.dish_id);return sum+(d?Number(d.price)*l.qty:0)},0)}
function loyaltyDiscount(){return loyaltyRedeem==='mid'?Math.min(100,Math.round(cartSubtotal()*0.10)):0}
function cartPayable(){const lines=cart.reduce((sum,l)=>{const d=state.dishes.find(x=>x.id==l.dish_id);if(!d)return sum;const price=l.loyalty_free?Math.max(0,Number(d.price)-loyaltyCap()):Number(d.price);return sum+price*l.qty},0);return Math.max(0,lines-loyaltyDiscount())}
function setTable(name){const v=name||'';['tableSelect','tableHeader','tableMobile'].forEach(id=>{const el=document.getElementById(id);if(el)el.value=v})}
function renderCart(){const count=cart.reduce((s,x)=>s+x.qty,0);$('#cartCount').textContent=count;['cartBadge','bottomCartBadge'].forEach(id=>{const b=document.getElementById(id);if(b){b.textContent=count;b.classList.toggle('hidden',count===0)}});
 $('#cartItems').innerHTML=cart.map(l=>{const d=state.dishes.find(x=>x.id==l.dish_id);if(!d)return'';
  if(l.loyalty_free){const pay=Math.max(0,Number(d.price)-loyaltyCap());return `<div class="cartline free-line"><div><strong>🎁 ${esc(d.name)}</strong> <span class="free-badge">LOYALTY FREE</span><br><small class="muted">${money(d.price)} − ${money(Math.min(loyaltyCap(),Number(d.price)))} reward${pay?` · you pay ${money(pay)}`:' · you pay ₹0'}</small></div><div class="qty"><button onclick="removeFreeDish()" aria-label="Remove free dish">×</button></div></div>`}
  return `<div class="cartline"><div><strong>${esc(d.name)}</strong><br><small class="muted">${esc(portion(d))} · ${money(d.price)}</small></div><div class="qty"><button onclick="changeQty(${d.id},-1)">−</button> ${l.qty} <button onclick="changeQty(${d.id},1)">+</button></div></div>`}).join('')||'<p class="muted">Your cart is empty.</p>';
 const sub=cartSubtotal(),disc=loyaltyDiscount(),total=cartPayable();
 const sumEl=$('#cartSummary');if(sumEl)sumEl.innerHTML=(disc||cart.some(l=>l.loyalty_free))?`<div class="summaryrow"><span>Subtotal</span><span>${money(sub)}</span></div>${disc?`<div class="summaryrow green"><span>Loyalty 10% off</span><span>−${money(disc)}</span></div>`:''}`:'';
 $('#cartTotal').textContent=money(total);const sc=$('#stickyCart');sc.classList.toggle('hidden',count===0);$('#stickyCartText').textContent=`${count} item${count>1?'s':''} · ${money(total)}`;
 const cur=$('#tableSelect').value;const validCur=state.tables.some(t=>t.name===cur)?cur:'';$('#tableSelect').innerHTML='<option value="">Select your table</option>'+state.tables.map(t=>`<option value="${esc(t.name)}" data-token="${esc(t.token||'')}">${esc(t.name)}${t.area?` · ${esc(t.area)}`:''}</option>`).join('');$('#tableSelect').value=validCur;const th=$('#tableHeader');if(th){th.innerHTML='<option value="">Select Table</option>'+state.tables.map(t=>`<option value="${esc(t.name)}">${esc(t.name)}</option>`).join('');th.value=validCur}const tm=$('#tableMobile');if(tm){tm.innerHTML='<option value="">Select Table</option>'+state.tables.map(t=>`<option value="${esc(t.name)}">${esc(t.name)}</option>`).join('');tm.value=validCur}
 renderLoyalty();renderReorder();updatePaymentSummary()}
function closeSheets(){$$('.sheet').forEach(s=>s.classList.add('hidden'));document.body.style.overflow=''}
$$('.sheet').forEach(sh=>sh.addEventListener('click',e=>{if(e.target===sh)closeSheets()}));
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeSheets()});
$$('[data-close]').forEach(b=>b.onclick=closeSheets);
$('#search').oninput=renderMenu;$('#vegOnly').onchange=renderMenu;const openCart=()=>{$('#cartDrawer').classList.remove('hidden');document.body.style.overflow='hidden';renderCart()};$('#cartBtn').onclick=openCart;$('#stickyCart').onclick=openCart;
const tsEl=$('#tableSelect');if(tsEl)tsEl.onchange=()=>setTable(tsEl.value);
const thEl=$('#tableHeader');if(thEl)thEl.onchange=()=>{setTable(thEl.value);if(thEl.value)toast(thEl.value+' selected')};
// ---- Loyalty + Email OTP + Takeaway ----
let orderType='dine_in',loyaltyStatus=null,loyaltyRedeem='',verifiedPhone='',verifiedEmail='',verificationToken='',demoOtp='',otpEmail='',otpMode='',otpCooldownUntil=0,submitting=false;
// A free-dish line saved from an earlier session has no verified reward behind it now.
if(cart.some(l=>l.loyalty_free)){cart=cart.filter(l=>!l.loyalty_free);sessionStorage.setItem('cart',JSON.stringify(cart))}
const DEMO_VISITS={'9000000004':4,'9000000007':7,'9000000009':9};
const normPhone=p=>{let d=String(p||'').replace(/\D/g,'');if(d.length===12&&d.startsWith('91'))d=d.slice(2);if(d.length===11&&d.startsWith('0'))d=d.slice(1);return /^[6-9]\d{9}$/.test(d)?d:''};
const normEmail=e=>{const v=String(e||'').trim().toLowerCase();return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)&&v.length<=254?v:''};
const customerName=()=>$('#customerName').value.trim();
const istToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
function loyaltyCap(){return Number(loyaltyStatus?.cap||state.settings.loyalty_cap||299)}
function freeDish(){const id=loyaltyStatus?.free_dish_id||state.settings.loyalty_free_dish_id;
 return (id&&state.dishes.find(d=>d.id==id&&d.published!==false&&!d.sold_out))||state.dishes.find(d=>/pasta/i.test(d.category||'')&&d.published!==false&&!d.sold_out)
 ||state.dishes.find(d=>/mocktail/i.test(d.name||'')&&d.published!==false&&!d.sold_out)
 ||[...state.dishes].filter(d=>d.published!==false&&!d.sold_out).sort((a,b)=>a.price-b.price)[0]}
function localLoyalty(phone){try{const raw=localStorage.getItem('loyalty_'+phone);if(raw)return JSON.parse(raw)}catch{}
 const v=DEMO_VISITS[phone]||0;const y=new Date(istToday()+'T00:00:00Z');y.setUTCDate(y.getUTCDate()-1);
 return {phone,visits:v,total_visits:v,cycle_started_on:istToday(),last_visit_on:v?y.toISOString().slice(0,10):null,
  mid_reward_available:v>=4,mid_reward_used:false,free_reward_available:v>=9,source:'device'}}
function saveLocalLoyalty(s){try{localStorage.setItem('loyalty_'+s.phone,JSON.stringify(s))}catch{}}
function statusFromLocal(s){return {phone:s.phone,visits:s.visits,visits_needed:9,visits_left:Math.max(0,9-s.visits),
 mid_reward_available:!!s.mid_reward_available,free_reward_available:!!s.free_reward_available,
 cycle_started_on:s.cycle_started_on,last_visit_on:s.last_visit_on,source:'device'}}
function applyLocalOrder(phone,subtotal,redeem){
 let s=localLoyalty(phone);s.customer_name=customerName();s.customer_email=verifiedEmail;const today=istToday();
 // 6-month expiry
 const [cy,cm,cd]=s.cycle_started_on.split('-').map(Number);
 const lastDay=new Date(Date.UTC(cy,cm+6,0)).getUTCDate();
 const exp=new Date(Date.UTC(cy,cm-1+6,Math.min(cd,lastDay)));
 if(today>exp.toISOString().slice(0,10))s={...s,visits:0,cycle_started_on:today,last_visit_on:null,mid_reward_available:false,mid_reward_used:false,free_reward_available:false};
 let redeemed='';
 if(redeem==='free'&&s.free_reward_available){redeemed='free';s={...s,visits:0,cycle_started_on:today,last_visit_on:null,mid_reward_available:false,mid_reward_used:false,free_reward_available:false}}
 if(redeem==='mid'&&s.mid_reward_available){redeemed='mid';s={...s,mid_reward_available:false,mid_reward_used:true}}
 let visit_counted=false,reason='';
 if(s.free_reward_available)reason='free dish already unlocked — redeem it on this visit';
 else if(subtotal<299)reason='order below ₹299 minimum for a visit';
 else if(s.last_visit_on===today)reason='visit already counted today';
 else{visit_counted=true;s.visits++;s.total_visits=(s.total_visits||0)+1;s.last_visit_on=today;
  if(s.visits===1)s.cycle_started_on=today;
  if(s.visits>=4&&!s.mid_reward_used)s.mid_reward_available=true;
  if(s.visits>=9)s.free_reward_available=true}
 saveLocalLoyalty(s);
 return {...statusFromLocal(s),visit_counted,reason,redeemed};
}
async function fetchLoyalty(phone){
 try{const d=await api('/api/loyalty',{method:'POST',body:JSON.stringify({phone})});
  if(phone!==verifiedPhone)return; // number changed while loading
  if(d.available){loyaltyStatus={...d,source:'db'};renderLoyalty();return}
 }catch{if(phone!==verifiedPhone)return}
 loyaltyStatus=statusFromLocal(localLoyalty(phone));renderLoyalty();
}
function renderLoyalty(){const box=$('#loyaltyStatus');if(!box)return;
 if(!verifiedPhone||!loyaltyStatus){box.innerHTML='<p class="muted">Verify your email OTP to see your visits and rewards. Browsing the menu needs no login.</p>';return}
 const s=loyaltyStatus,fd=freeDish(),hasFree=cart.some(l=>l.loyalty_free),sub=cartSubtotal();
 const dots=Array.from({length:9},(_,i)=>`<span class="dot ${i<s.visits?'filled':''} ${i===3?'mid-dot':''}">${i<s.visits?'✓':i+1}</span>`).join('');
 let html=`<div class="loyalty-progress"><strong>${s.visits} of 9 visits</strong><span>${s.free_reward_available?'🎁 Free dish unlocked!':`${s.visits_left} more for a free dish`}</span></div>
 <div class="dots">${dots}</div>
 <small class="muted">4th visit: 10% off · 9 visits within 6 months = free ${fd?esc(fd.name):'dish'} (up to ${money(loyaltyCap())})${s.source==='device'?' · demo progress saved on this phone':''}</small>`;
 if(s.free_reward_available&&fd)html+=hasFree
  ?`<p class="reward-on">🎁 Free ${esc(fd.name)} added to your order.</p>`
  :`<button type="button" class="reward-btn" onclick="addFreeDish()">🎁 Add free ${esc(fd.name)}${Number(fd.price)>loyaltyCap()?` (pay only ${money(Number(fd.price)-loyaltyCap())})`:' — ₹0'}</button>`;
 if(s.mid_reward_available)html+=`<button type="button" class="reward-btn ${loyaltyRedeem==='mid'?'on':''}" onclick="toggleMid()">${loyaltyRedeem==='mid'?'✓ 10% off applied (tap to remove)':'🏷 Use 10% off reward (max ₹100)'}</button>`;
 if(!s.free_reward_available&&sub>0&&sub<299)html+=`<p class="muted">Add ${money(299-sub)} more to make this order count as a visit.</p>`;
 box.innerHTML=html;
}
window.addFreeDish=()=>{const fd=freeDish();if(!fd||cart.some(l=>l.loyalty_free))return;
 const hadMid=loyaltyRedeem==='mid';
 cart.push({dish_id:fd.id,qty:1,loyalty_free:true});loyaltyRedeem='free';saveCart();
 toast(hadMid?'Free dish added — 10% off removed (one reward per order)':'Free dish added')};
window.removeFreeDish=()=>{cart=cart.filter(l=>!l.loyalty_free);if(loyaltyRedeem==='free')loyaltyRedeem='';saveCart()};
window.toggleMid=()=>{if(cart.some(l=>l.loyalty_free)){toast('One reward per order — free dish is already added');return}
 loyaltyRedeem=loyaltyRedeem==='mid'?'':'mid';renderCart()};
// Email OTP flow: real Supabase Auth email OTP via /api/email-otp when
// configured; clearly-labelled on-screen demo code only when it is not.
function identityInputs(){return {name:customerName(),phone:normPhone($('#loyaltyPhone').value),email:normEmail($('#customerEmail').value)}}
function validIdentity(focus=true){const {name,phone,email}=identityInputs();
 if(!name){toast('Please enter your name');if(focus)$('#customerName').focus();return null}
 if(!phone){toast('Enter a valid 10-digit mobile number');if(focus)$('#loyaltyPhone').focus();return null}
 if(!email){toast('Enter a valid email address');if(focus)$('#customerEmail').focus();return null}
 return {name,phone,email}}
function clearVerification(){verifiedPhone='';verifiedEmail='';verificationToken='';loyaltyStatus=null;$('#verifiedNote').classList.add('hidden');renderLoyalty()}
$('#sendOtp').onclick=async()=>{const id=validIdentity();if(!id)return;
 const wait=Math.ceil((otpCooldownUntil-Date.now())/1000);
 if(wait>0){toast(`Please wait ${wait}s before requesting another OTP`);return}
 $('#loyaltyPhone').value=id.phone;$('#customerEmail').value=id.email;
 const btn=$('#sendOtp');btn.disabled=true;btn.textContent='Sending…';
 try{const d=await api('/api/email-otp',{method:'POST',body:JSON.stringify({action:'send',...id})});
  otpEmail=id.email;otpCooldownUntil=Date.now()+60000;
  $('#otpEntry').classList.remove('hidden');$('#verifiedNote').classList.add('hidden');
  if(d.configured&&d.sent){otpMode='real';demoOtp='';
   $('#otpDemoNote').textContent=`We emailed a 6-digit OTP to ${id.email}. Check inbox and spam. It can take a minute.`;
   toast('OTP sent to your email')}
  else{otpMode='demo';demoOtp=String(Math.floor(100000+Math.random()*900000));
   $('#otpDemoNote').innerHTML=`Demo OTP: <strong>${demoOtp}</strong> — email OTP is not configured yet, so no email was sent.`;
   toast('Demo OTP shown on screen')}
  btn.textContent='Resend OTP';$('#otpInput').value='';$('#otpInput').focus();
 }catch(e){toast(e.message);btn.textContent='Email me the OTP'}
 finally{btn.disabled=false}};
$('#verifyOtp').onclick=async()=>{const id=validIdentity();if(!id)return;
 if(!otpEmail||id.email!==otpEmail){toast('Tap “Email me the OTP” for this email first');return}
 const code=$('#otpInput').value.trim();
 if(!/^\d{6}$/.test(code)){toast('Enter the 6-digit OTP');$('#otpInput').focus();return}
 const btn=$('#verifyOtp');btn.disabled=true;btn.textContent='Verifying…';
 try{
  if(otpMode==='real'){
   const d=await api('/api/email-otp',{method:'POST',body:JSON.stringify({action:'verify',...id,token:code})});
   verificationToken=d.verification_token||'';
  }else{
   if(code!==demoOtp){toast('Wrong OTP — check the demo code above');return}
   verificationToken='';
  }
  verifiedPhone=id.phone;verifiedEmail=id.email;demoOtp='';otpEmail='';
  $('#otpEntry').classList.add('hidden');$('#verifiedNote').classList.remove('hidden');
  $('#verifiedNote').textContent=`✓ ${id.email} verified${otpMode==='demo'?' (demo)':''} · ${id.phone}`;
  toast('Email verified');await fetchLoyalty(id.phone);renderCart();
 }catch(e){toast(e.message)}
 finally{btn.disabled=false;btn.textContent='Verify'}};
$('#loyaltyPhone').addEventListener('input',()=>{const cur=normPhone($('#loyaltyPhone').value);
 if(cur!==verifiedPhone){const hadReward=loyaltyRedeem||cart.some(l=>l.loyalty_free);
  clearVerification();
  if(hadReward){loyaltyRedeem='';cart=cart.filter(l=>!l.loyalty_free);saveCart();toast('Reward removed — number changed')}}});
$('#customerEmail').addEventListener('input',()=>{const cur=normEmail($('#customerEmail').value);
 if(cur!==otpEmail){demoOtp='';otpEmail='';otpMode='';$('#otpEntry').classList.add('hidden')}
 if(cur!==verifiedEmail)clearVerification()});
$('#customerName').addEventListener('input',()=>{if(verifiedEmail)clearVerification()});
// Order type + pickup
const fmtTime=iso=>new Date(iso).toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'});
function pickupSlots(){const sel=$('#pickupTime');if(!sel)return;const now=new Date(),asap=new Date(now.getTime()+20*60000);
 let opts=[`<option value="${asap.toISOString()}">As soon as possible · ready in ~20 min (${fmtTime(asap)})</option>`];
 const slot=new Date(now);slot.setMinutes(Math.ceil((slot.getMinutes()+30)/30)*30,0,0);
 for(let i=0;i<6;i++){const t=new Date(slot.getTime()+i*30*60000);opts.push(`<option value="${t.toISOString()}">Pickup at ${fmtTime(t)}</option>`)}
 sel.innerHTML=opts.join('')}
function updatePaymentSummary(){const step=$('#paymentStep');if(!step||step.classList.contains('hidden'))return;
 $('#paymentSummary').textContent=`Takeaway for ${customerName()} · Pickup ${fmtTime($('#pickupTime').value)} · ${money(cartPayable())}`;
 $$('.payAmount').forEach(el=>el.textContent=money(cartPayable()))}
function setOrderType(t){orderType=t;$('#typeDine').classList.toggle('active',t==='dine_in');$('#typeTakeaway').classList.toggle('active',t==='takeaway');
 $('#dineFields').classList.toggle('hidden',t!=='dine_in');$('#takeawayFields').classList.toggle('hidden',t!=='takeaway');
 $('#paymentStep').classList.add('hidden');$('#placeOrder').classList.remove('hidden');
 $('#placeOrder').textContent=t==='takeaway'?'Continue to payment':'Place order';
 if(t==='takeaway')pickupSlots()}
$('#typeDine').onclick=()=>setOrderType('dine_in');
$('#typeTakeaway').onclick=()=>setOrderType('takeaway');
function renderReorder(){const box=$('#reorderBox');if(!box)return;let last=null;
 try{last=JSON.parse(localStorage.getItem('lastTakeaway')||'null')}catch{}
 if(!last||!Array.isArray(last.items)||!last.items.length){box.innerHTML='';return}
 const names=last.items.map(l=>{const d=state.dishes.find(x=>x.id==l.dish_id);return d?`${l.qty}× ${d.name}`:''}).filter(Boolean).join(', ');
 if(!names){box.innerHTML='';return}
 box.innerHTML=`<div class="reorder"><div><strong>Reorder last takeaway</strong><br><small class="muted">${esc(names)}</small></div><button type="button" id="reorderBtn">Reorder</button></div>`;
 $('#reorderBtn').onclick=()=>{const items=last.items.filter(l=>{const d=state.dishes.find(x=>x.id==l.dish_id);return d&&!d.sold_out&&d.published!==false})
  .map(l=>({dish_id:l.dish_id,qty:Math.max(1,Math.min(20,l.qty||1))}));
  if(!items.length){toast('Those dishes are not available right now');return}
  cart=items;
  loyaltyRedeem='';saveCart();setOrderType('takeaway');
  if(last.name)$('#customerName').value=last.name;
  if(last.phone&&!verifiedPhone)$('#loyaltyPhone').value=last.phone;
  if(last.email&&!verifiedEmail)$('#customerEmail').value=last.email;
  $('#orderStatus').innerHTML='';toast('Last takeaway added — verify email OTP to order')};}
function loyaltyAfterText(l){if(!l)return'';
 const bits=[];
 if(l.redeemed==='free')bits.push('🎁 Free dish redeemed — new loyalty cycle started.');
 if(l.redeemed==='mid')bits.push('🏷 10% off reward used.');
 if(l.visit_counted)bits.push(`⭐ Visit counted: ${l.visits} of 9${l.free_reward_available?' — free dish unlocked for your next visit!':` · ${l.visits_left} more for a free dish`}${l.mid_reward_available&&!l.redeemed?' · 10% off reward ready':''}`);
 else if(!l.redeemed&&l.reason)bits.push(`⭐ Loyalty: ${l.visits} of 9 visits (this order did not count — ${esc(l.reason)}).`);
 return bits.length?`<p class="loyalty-after">${bits.join('<br>')}</p>`:''}
function statusSteps(o){const labels=o.order_type==='takeaway'?['Order received','Preparing','Ready for pickup']:['Order received','Preparing','Served'];
 const idx={pending:0,accepted:1,preparing:1,ready:2,served:2,completed:2}[o.status]??0;
 return `<div class="status-steps">${labels.map((lb,i)=>`<div class="step ${i<idx?'done':i===idx?'now':''}"><i>${i<idx?'✓':i+1}</i>${lb}</div>`).join('')}</div>`}
function showOrder(o,loyalty){const isTake=o.order_type==='takeaway';
 $('#orderStatus').innerHTML=`<div class="panel order-done">
 ${isTake?`<p class="muted" style="margin:0">Show this code at pickup</p><div class="pickup-code">${esc(o.pickup_code||'')}</div>
 <p><strong>Takeaway</strong> · ${esc(o.customer_name||'')}${o.pickup_time?` · Ready by ${fmtTime(o.pickup_time)}`:''}<br>
 <span class="order-badge paid">Paid online${o.payment_status==='paid_demo'?' (demo)':''}</span> <strong>${money(o.total)}</strong></p>`
 :`<p><strong>Order #${o.id}</strong> · ${esc(o.table_name||'')} · <strong>${money(o.total)}</strong></p>`}
 ${statusSteps(o)}${loyaltyAfterText(loyalty)}
 ${o.tracking_token&&o.tracking_token!=='demo'?`<button onclick="trackOrder('${esc(o.tracking_token)}')">Refresh status</button>`:''}</div>`}
async function submitOrder(extra={}){if(submitting)throw new Error('Your order is already being placed');
 submitting=true;['placeOrder','payUpi','payCard'].forEach(id=>{const b=document.getElementById(id);if(b)b.disabled=true});
 try{const sel=$('#tableSelect');const sub=cartSubtotal();
 const payload={items:cart,order_type:orderType,
  customer_name:customerName(),customer_phone:verifiedPhone,customer_email:verifiedEmail,
  otp_verified:true,verification_token:verificationToken,loyalty_redeem:loyaltyRedeem,
  table_name:orderType==='takeaway'?'Takeaway':sel.value,
  table_token:orderType==='takeaway'?'':(sel.selectedOptions[0]?.dataset.token||''),...extra};
 const o=await api('/api/orders',{method:'POST',body:JSON.stringify(payload)});
 let loyalty=o.loyalty||null;
 if(!loyalty&&verifiedPhone)loyalty=applyLocalOrder(verifiedPhone,sub,loyaltyRedeem);
 if(orderType==='takeaway'){try{localStorage.setItem('lastTakeaway',JSON.stringify({
  items:cart.filter(l=>!l.loyalty_free),name:payload.customer_name,phone:verifiedPhone,email:verifiedEmail,savedAt:Date.now()}))}catch{}}
 cart=[];loyaltyRedeem='';if(loyalty)loyaltyStatus={...loyaltyStatus,...loyalty};
 saveCart();showOrder({...payload,...o},loyalty);
 $('#paymentStep').classList.add('hidden');$('#placeOrder').classList.remove('hidden');
 toast(orderType==='takeaway'?'Paid — takeaway order placed':'Order placed')}
 finally{submitting=false;['placeOrder','payUpi','payCard'].forEach(id=>{const b=document.getElementById(id);if(b)b.disabled=false})}}
function validateCheckout(){
 if(!cart.length){toast('Your cart is empty');return false}
 if(orderType==='dine_in'&&!$('#tableSelect').value){toast('Select your table first — so your order reaches the right table');const ts=$('#tableSelect');ts.scrollIntoView({behavior:'smooth',block:'center'});setTimeout(()=>ts.focus(),350);return false}
 const id=validIdentity(false);if(!id){$('#loyaltyBox').scrollIntoView({behavior:'smooth',block:'center'});return false}
 if(!verifiedPhone||!verifiedEmail||id.phone!==verifiedPhone||id.email!==verifiedEmail){
  toast('Verify your email OTP to order');
  $('#loyaltyBox').scrollIntoView({behavior:'smooth',block:'center'});return false}
 if(cart.some(l=>l.loyalty_free)&&loyaltyRedeem!=='free'){toast('Free dish reward is not active');return false}
 if(loyaltyRedeem==='free'&&!loyaltyStatus?.free_reward_available){toast('Free dish is not unlocked for this number');return false}
 if(loyaltyRedeem==='mid'&&!loyaltyStatus?.mid_reward_available){toast('10% off reward is not available for this number');return false}
 if(loyaltyRedeem==='mid'&&cartSubtotal()<299&&!confirm('This order is below ₹299, so it will not count as a visit, but your 10% off reward will be used. Continue?'))return false;
 if(orderType==='takeaway'){const pt=new Date($('#pickupTime').value).getTime();
  if(!Number.isFinite(pt)||pt<Date.now()+5*60000){pickupSlots();toast('Pickup times refreshed — please choose again');return false}}
 return true}
$('#placeOrder').onclick=async()=>{try{if(!validateCheckout())return;
 if(orderType==='dine_in'){await submitOrder();return}
 $('#placeOrder').classList.add('hidden');$('#paymentStep').classList.remove('hidden');updatePaymentSummary();
 $('#paymentStep').scrollIntoView({behavior:'smooth',block:'center'});
}catch(e){toast(e.message)}};
const payNow=async method=>{try{if(!validateCheckout())return;
 await submitOrder({pickup_time:$('#pickupTime').value,payment_status:'paid_demo',payment_method:method});
}catch(e){toast(e.message)}};
$('#payUpi').onclick=()=>payNow('upi_demo');
$('#payCard').onclick=()=>payNow('card_demo');
$('#payBack').onclick=()=>{$('#paymentStep').classList.add('hidden');$('#placeOrder').classList.remove('hidden')};
window.trackOrder=async token=>{try{const o=await api('/api/orders?token='+encodeURIComponent(token));
 showOrder(o,null)}catch(e){toast(e.message)}};
// Share
const appUrl=()=>location.origin+location.pathname;
async function shareLink(url=appUrl()){if(navigator.share){try{await navigator.share({title:'Mud Coffee 3D Menu',text:'See every dish in 3D before it reaches your table',url});return}catch{}}await navigator.clipboard.writeText(url);toast('Link copied')}
$('#shareBtn').onclick=()=>shareLink();
// Hidden admin: 5 taps or #admin
let taps=0,tapTimer;$('#logoBtn').onclick=()=>{taps++;clearTimeout(tapTimer);tapTimer=setTimeout(()=>taps=0,1600);if(taps>=5){taps=0;openAdminGate()}};
function openAdminGate(){if(adminToken)showAdmin();else{$('#adminLogin').classList.remove('hidden');document.body.style.overflow='hidden'}}
window.openAdminGate=openAdminGate;
if(location.hash==='#admin')setTimeout(openAdminGate,600);
$('#loginBtn').onclick=async()=>{try{const d=await api('/api/auth',{method:'POST',body:JSON.stringify({password:$('#adminPass').value})});adminToken=d.token;sessionStorage.setItem('adminToken',adminToken);closeSheets();showAdmin()}catch(e){$('#loginError').textContent=e.message}};
$('#logoutBtn').onclick=()=>{adminToken='';sessionStorage.removeItem('adminToken');$('#admin').classList.add('hidden');window.scrollTo(0,0)};
$('#backMenu').onclick=()=>{$('#admin').classList.add('hidden');window.scrollTo(0,0);load()};
async function showAdmin(){$('#admin').classList.remove('hidden');$('#shareUrl').value=appUrl();$('#admin').scrollIntoView();
 try{adminData=await api('/api/admin')}catch(e){adminData={orders:[],team:[],loyalty:[],analytics:{},error:e.message}}
 renderAdminTabs();renderAdmin()}
$('#shareAdminBtn').onclick=()=>shareLink();$('#nativeShare').onclick=()=>shareLink();
$('#copyLink').onclick=async()=>{await navigator.clipboard.writeText(appUrl());toast('Link copied')};
$('#copyAdminLink').onclick=async()=>{await navigator.clipboard.writeText(appUrl()+'#admin');toast('Admin link copied')};
const tabs=['Orders','Loyalty','Menu & 3D','Categories','Tables & QR','Team','Settings','Analytics'];
function renderAdminTabs(){$('#adminTabs').innerHTML=tabs.map(t=>`<button class="${adminTab===t?'active':''}" data-tab="${t}">${t}</button>`).join('');$$('#adminTabs button').forEach(b=>b.onclick=()=>{adminTab=b.dataset.tab;renderAdminTabs();renderAdmin()})}
async function adminAction(action,payload){const d=await api('/api/admin',{method:'POST',body:JSON.stringify({action,payload})});await load();try{adminData=await api('/api/admin')}catch{}renderAdmin();return d}
function field(label,name,val='',type='text'){return `<label>${label}<input name="${name}" type="${type}" value="${esc(val??'')}"></label>`}
function renderAdmin(){const b=$('#adminBody');if(adminData.error)b.innerHTML=`<div class="panel error">${esc(adminData.error)}</div>`;
 if(adminTab==='Orders'){b.innerHTML=`<div class="panel"><h3>Live Orders</h3><button onclick="showAdmin()">Refresh</button>${(adminData.orders||[]).map(o=>{const isTake=o.order_type==='takeaway'||o.pickup_code;
  return `<div class="listrow"><div><strong>#${o.id} · ${isTake?'🥡 Takeaway':'🍽 Dine-in · '+esc(o.table_name||'')}</strong> ${money(o.total)}
  ${isTake?`<br><span class="order-badge">${esc(o.pickup_code||'Takeaway')}</span> <span class="order-badge paid">Paid online${o.payment_status==='paid_demo'?' (demo)':''}</span>`:''}
  <br><small class="muted">${esc(o.customer_name||'')}${o.customer_phone?' · '+esc(o.customer_phone):''}${o.customer_email?' · '+esc(o.customer_email):''}${o.pickup_time?' · Pickup '+new Date(o.pickup_time).toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'}):''}</small>
  ${o.loyalty_note?`<br><small class="muted">⭐ ${esc(o.loyalty_note)}</small>`:''}
  <br><small class="muted">${(o.order_items||[]).map(i=>`${i.qty}× ${esc(i.dish_name)}`).join(', ')}</small></div>
  <select onchange="setStatus(${o.id},this.value)">${(isTake?['pending','accepted','preparing','ready','completed','cancelled']:['pending','accepted','preparing','served','cancelled']).map(st=>`<option ${o.status===st?'selected':''}>${st}</option>`).join('')}</select></div>`}).join('')||'<p class="muted">No orders yet.</p>'}</div>`}
 if(adminTab==='Loyalty'){const fd=freeDish();b.innerHTML=`<div class="panel"><h3>⭐ Loyalty</h3>
  <p class="muted">9 visits within 6 months → 10th visit free dish (up to cap). 4th visit → 10% off (max ₹100). One visit per day per number, minimum bill ₹299.</p>
  ${adminData.loyaltyError?`<p class="error">${esc(adminData.loyaltyError)}</p>`:''}
  <form id="loyaltySettingsForm"><div class="formgrid">
  <label>Free dish (owner's choice)<select name="loyalty_free_dish_id"><option value="">Auto (first pasta/mocktail)</option>${state.dishes.filter(d=>d.published!==false).map(d=>`<option value="${d.id}" ${state.settings.loyalty_free_dish_id==d.id?'selected':''}>${esc(d.name)} · ${money(d.price)}</option>`).join('')}</select></label>
  <label>Free dish cap ₹<input name="loyalty_cap" type="number" min="1" max="10000" step="1" value="${esc(state.settings.loyalty_cap??299)}"></label></div>
  <button class="primary">Save loyalty settings</button>
  <button type="button" onclick="resetLoyaltyDemo()">Reset demo customers</button></form>
  <p class="muted">Demo numbers: 9000000004 (4 visits, 10% off ready) · 9000000007 (7 visits) · 9000000009 (9 visits, free dish unlocked)${fd?` · Current free dish: <strong>${esc(fd.name)}</strong>`:''}</p></div>
  <div class="panel"><h3>Loyalty customers (${(adminData.loyalty||[]).length})</h3>${(adminData.loyalty||[]).map(c=>`<div class="listrow"><div><strong>${esc(c.customer_name||'Customer')}</strong> · ${esc(c.phone)}${c.customer_email?'<br><small class="muted">'+esc(c.customer_email)+'</small>':''}
  <br><small class="muted">${c.visits} of 9 visits · last visit ${esc(c.last_visit_on||'—')} · cycle from ${esc(c.cycle_started_on||'—')}</small>
  <br>${c.free_reward_available?'<span class="order-badge paid">🎁 Free dish ready</span>':''}${c.mid_reward_available?'<span class="order-badge">🏷 10% off ready</span>':''}</div>
  <button onclick="delLoyalty('${esc(c.phone)}')">Remove</button></div>`).join('')||'<p class="muted">No loyalty customers yet. They appear after their first order with a verified email OTP.</p>'}</div>`;
  $('#loyaltySettingsForm').onsubmit=async e=>{e.preventDefault();try{await adminAction('loyaltySettings',{data:Object.fromEntries(new FormData(e.target))});toast('Loyalty settings saved')}catch(err){toast(err.message)}}}

 if(adminTab==='Analytics'){const a=adminData.analytics||{};b.innerHTML=`<div class="stats"><div class="stat"><small>Orders</small><strong>${a.orders||0}</strong></div><div class="stat"><small>Revenue</small><strong>${money(a.revenue||0)}</strong></div><div class="stat"><small>Pending</small><strong>${a.pending||0}</strong></div><div class="stat"><small>Dishes</small><strong>${state.dishes.length}</strong></div></div>`}
 if(adminTab==='Menu & 3D'){const d=editing||{};b.innerHTML=`<div class="panel"><h3>${d.id?'Edit':'Add'} dish</h3><form id="dishForm"><div class="formgrid">
  ${field('Name','name',d.name)}${field('Price ₹','price',d.price,'number')}<label>Category<select name="category">${state.categories.map(c=>`<option ${d.category===c.name?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label>
  ${field('Serves','serves',d.serves)}${field('Portion size','portion_size',d.portion_size)}${field('Pieces','pieces',d.pieces)}${field('Dimensions','dimensions',d.dimensions)}
  ${field('Nutrition','nutrition',d.nutrition)}${field('Tags (comma)','tags',d.tags)}${field('Photo URL','photo_url',d.photo_url)}${field('GLB URL','model_url',d.model_url)}${field('USDZ URL (iPhone AR)','usdz_url',d.usdz_url)}<label>Model scale<input name="model_scale" type="number" step="0.01" min="0.05" max="5" value="${d.model_scale??1}"></label>
  </div><label>Description<textarea name="description">${esc(d.description||'')}</textarea></label>
  <div class="row"><label><input type="checkbox" name="veg" ${d.veg!==false?'checked':''}> Veg</label><label><input type="checkbox" name="published" ${d.published!==false?'checked':''}> Published</label><label><input type="checkbox" name="sold_out" ${d.sold_out?'checked':''}> Sold out</label></div>
  <div class="formgrid"><label>Upload photo<input type="file" id="photoFile" accept="image/*"></label><label>Upload GLB<input type="file" id="glbFile" accept=".glb"></label><label>Upload USDZ<input type="file" id="usdzFile" accept=".usdz"></label></div>
  <p class="guidance"><strong>3D model guidance:</strong> aim <strong>~5 MB</strong> per GLB (texture 2048, smart mesh simplify). Bigger files upload, but load slowly and can crash phones. Test scale on a real table — start 0.15 for plates.</p><p class="muted" id="uploadMsg"></p><button class="primary">Save dish</button> <button type="button" onclick="editing=null;renderAdmin()">Cancel</button></form></div>
  <div class="panel">${state.dishes.map(x=>`<div class="listrow"><div><strong>${esc(x.name)}</strong> · ${money(x.price)} · ${esc(x.category)} ${hasModel(x)?'· 3D':''}<br><small class="muted">${esc(portion(x))} ${x.published?'':'· Draft'} ${x.sold_out?'· Sold out':''}</small></div><div><button onclick="editDish(${x.id})">Edit</button> <button onclick="delItem('dish',${x.id})">Delete</button></div></div>`).join('')}</div>`;
  $('#dishForm').onsubmit=saveDish}
 if(adminTab==='Categories'){b.innerHTML=`<div class="panel"><h3>Categories</h3><form id="catForm" class="row"><input name="name" placeholder="New category" required><button class="primary">Add</button></form>${state.categories.map(c=>`<div class="listrow"><span>${esc(c.name)}</span><span><button onclick="renameCat(${c.id})">Rename</button> <button onclick="delItem('category',${c.id})">Delete</button></span></div>`).join('')}</div>`;
  $('#catForm').onsubmit=async e=>{e.preventDefault();await adminAction('save',{kind:'category',data:{name:new FormData(e.target).get('name'),sort:state.categories.length}});toast('Category added')}}
 if(adminTab==='Tables & QR'){b.innerHTML=`<div class="panel"><h3>Tables & QR</h3><form id="tableForm"><div class="formgrid">${field('Table name','name')}${field('Area','area')}${field('Seats','seats',2,'number')}</div><button class="primary">Add table</button></form></div>`+
  state.tables.map(t=>`<div class="panel"><h3>${esc(t.name)}</h3><p class="muted">${esc(t.area)} · ${t.seats} seats</p><div class="qr" id="qr-${t.id}"></div><div class="row"><button onclick="downloadQR(${t.id},'${esc(t.name)}')">Download QR PNG</button><button onclick="delItem('table',${t.id})">Delete</button></div></div>`).join('');
  state.tables.forEach(t=>{const el=document.getElementById('qr-'+t.id);if(el&&window.QRCode)new QRCode(el,{text:`${appUrl()}?table=${encodeURIComponent(t.token)}`,width:180,height:180})});
  $('#tableForm').onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));f.seats=Number(f.seats);await adminAction('save',{kind:'table',data:f});toast('Table added')}}
 if(adminTab==='Team'){b.innerHTML=`<div class="panel"><h3>Team</h3><p class="muted">Owner: everything · Manager: dishes, 3D, categories, orders · Staff: orders, status, tables. Share the Admin link + password only with trusted team.</p><form id="teamForm"><div class="formgrid">${field('Email','email','','email')}<label>Role<select name="role"><option>manager</option><option>staff</option><option>owner</option></select></label></div><button class="primary">Add member</button></form>${(adminData.team||[]).map(m=>`<div class="listrow"><span>${esc(m.email)} · ${esc(m.role)}</span><button onclick="delItem('team',${m.id})">Remove</button></div>`).join('')}</div>`;
  $('#teamForm').onsubmit=async e=>{e.preventDefault();await adminAction('save',{kind:'team',data:Object.fromEntries(new FormData(e.target))});toast('Team member added')}}
 if(adminTab==='Settings'){const s=state.settings;b.innerHTML=`<div class="panel"><h3>Settings</h3><form id="settingsForm"><div class="formgrid">${field('Café name','cafe_name',s.cafe_name)}${field('Tagline','tagline',s.tagline)}${field('Offer banner','offer_text',s.offer_text)}${field('Currency','currency',s.currency)}${field('Address','address',s.address)}${field('Logo URL','logo_url',s.logo_url)}${field('Menu link (for QR)','menu_link',s.menu_link||appUrl())}</div><button class="primary">Save settings</button></form>
  <p class="muted">Change admin password: generate a new SHA-256 hash and update ADMIN_PASSWORD_HASH in Vercel → Settings → Environment Variables, then redeploy. See README.</p></div>`;
  $('#settingsForm').onsubmit=async e=>{e.preventDefault();await adminAction('settings',{data:Object.fromEntries(new FormData(e.target))});toast('Settings saved')}}
}
window.delLoyalty=async phone=>{if(confirm('Remove loyalty customer '+phone+'?')){await adminAction('loyaltyDelete',{phone});toast('Removed')}};
window.resetLoyaltyDemo=async()=>{try{await adminAction('loyaltyDemoReset',{});toast('Demo customers reset')}catch(e){toast(e.message)}};
window.setStatus=async(id,status)=>{await adminAction('orderStatus',{id,status});toast('Order updated')};
window.editDish=id=>{editing=state.dishes.find(d=>d.id==id);renderAdmin();window.scrollTo(0,0)};
window.delItem=async(kind,id)=>{if(confirm('Delete this?')){await adminAction('delete',{kind,id});toast('Deleted')}};
window.renameCat=async id=>{const c=state.categories.find(x=>x.id==id);const name=prompt('Category name',c.name);if(name)await adminAction('save',{kind:'category',data:{id,name,sort:c.sort}})};
window.downloadQR=(id,name)=>{const img=document.querySelector(`#qr-${id} img`),canvas=document.querySelector(`#qr-${id} canvas`);const a=document.createElement('a');a.download=name.replace(/\s+/g,'-')+'-QR.png';a.href=canvas?canvas.toDataURL('image/png'):img.src;a.click()};
async function uploadFile(input){const f=input.files[0];if(!f)return null;$('#uploadMsg').textContent=`Uploading ${f.name} (${(f.size/1048576).toFixed(1)} MB)…`;
 const d=await api('/api/upload-url',{method:'POST',body:JSON.stringify({filename:f.name})});
 const r=await fetch(d.uploadUrl,{method:'PUT',headers:{'Content-Type':f.type||'application/octet-stream','x-upsert':'true'},body:f});
 if(!r.ok)throw new Error('Upload failed: '+await r.text());
 $('#uploadMsg').textContent=`Uploaded ${f.name}`;return d.publicUrl}
async function saveDish(e){e.preventDefault();try{const f=new FormData(e.target);const data=Object.fromEntries(f);
 data.price=Number(data.price);data.model_scale=Number(data.model_scale||1);data.veg=f.has('veg');data.published=f.has('published');data.sold_out=f.has('sold_out');if(editing?.id)data.id=editing.id;
 const p=await uploadFile($('#photoFile'));if(p)data.photo_url=p;const g=await uploadFile($('#glbFile'));if(g)data.model_url=g;const u=await uploadFile($('#usdzFile'));if(u)data.usdz_url=u;
 await adminAction('save',{kind:'dish',data});editing=null;toast('Dish saved — synced to laptop + mobile')}catch(err){toast(err.message)}}
let lastTap=0;document.addEventListener('touchend',e=>{const now=Date.now();if(now-lastTap<350&&!e.target.closest('model-viewer'))e.preventDefault();lastTap=now},{passive:false});document.addEventListener('dblclick',e=>{if(!e.target.closest('model-viewer'))e.preventDefault()});document.addEventListener('gesturestart',e=>e.preventDefault());
// Mobile nav / filter wiring
const vegBtn=$('#vegFilterBtn'),pillVeg=$('#pillVeg'),pillAll=$('#pillAll');
function syncVeg(){const on=$('#vegOnly').checked;if(vegBtn)vegBtn.classList.toggle('active',on);if(pillVeg)pillVeg.classList.toggle('active',on);if(pillAll)pillAll.classList.toggle('active',!on)}
if(vegBtn)vegBtn.onclick=()=>{$('#vegOnly').checked=!$('#vegOnly').checked;syncVeg();renderMenu()};
if(pillVeg)pillVeg.onclick=()=>{$('#vegOnly').checked=!$('#vegOnly').checked;syncVeg();renderMenu()};
if(pillAll)pillAll.onclick=()=>{$('#vegOnly').checked=false;cat='All';syncVeg();renderCats();renderMenu()};
$('#vegOnly').addEventListener('change',syncVeg);
const openMobileNav=()=>{$('#mobileNav').classList.remove('hidden');document.body.style.overflow='hidden'};
$('#hamBtn').onclick=openMobileNav;
$$('[data-close-link]').forEach(x=>x.onclick=closeSheets);
$('#mobilePlay').onclick=()=>{closeSheets();$('#playBtn').click()};
$('#mobileShare').onclick=()=>{closeSheets();shareLink()};
$('#mobileAdmin').onclick=()=>{closeSheets();openAdminGate()};
const tmEl=$('#tableMobile');if(tmEl)tmEl.onchange=()=>{setTable(tmEl.value);if(tmEl.value)toast(tmEl.value+' selected')};
$$('.bottomnav button').forEach(b=>b.onclick=()=>{const n=b.dataset.nav;
 if(n==='home')window.scrollTo({top:0,behavior:'smooth'});
 if(n==='search'){document.getElementById('menuSection').scrollIntoView({behavior:'smooth'});setTimeout(()=>$('#search').focus(),450)}
 if(n==='play')$('#playBtn').click();
 if(n==='cart')openCart();
 if(n==='more')openMobileNav();});
$('#cats').addEventListener('click',e=>{const b=e.target.closest('button[data-cat]');if(b)selectCat(b.dataset.cat)});
load();setInterval(()=>{const inAdmin=!$('#admin').classList.contains('hidden');const typing=document.activeElement&&['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName);const sheetOpen=$$('.sheet').some(x=>!x.classList.contains('hidden'));if(typing||sheetOpen)return;if(inAdmin&&adminTab!=='Orders')return;if(inAdmin)showAdmin();else load()},30000);
