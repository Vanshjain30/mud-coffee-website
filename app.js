const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let favs=new Set(JSON.parse(sessionStorage.getItem('favs')||'[]'));let state={settings:{},categories:[],dishes:[],tables:[],demo:false},cat='All',cart=JSON.parse(sessionStorage.getItem('cart')||'[]'),adminToken=sessionStorage.getItem('adminToken')||'',adminData={orders:[],team:[],analytics:{}},adminTab='Orders',editing=null;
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
 const q=new URLSearchParams(location.search),tok=q.get('table');
 if(tok){const t=state.tables.find(x=>x.token===tok);if(t){$('#tableSelect').value=t.name;toast(`${t.name} selected`)}}
}
const catIcon=n=>/coffee|beverage|drink/i.test(n)?'☕':/pizza/i.test(n)?'🍕':/pasta/i.test(n)?'🍝':/dessert|sweet/i.test(n)?'🍰':/breakfast/i.test(n)?'🥑':/starter|snack/i.test(n)?'🍟':/main/i.test(n)?'🍽':'✦';
function renderCats(){const names=['All',...state.categories.map(c=>c.name)];$('#cats').innerHTML=names.map(n=>{const c=n==='All'?state.dishes.filter(d=>d.published!==false).length:state.dishes.filter(d=>d.published!==false&&d.category===n).length;return `<button type="button" class="${cat===n?'active':''}" data-cat="${esc(n)}" aria-pressed="${cat===n}"><span>${n==='All'?'▦':catIcon(n)} ${n==='All'?'<span class="cat-full">All Items</span><span class="cat-short">All</span>':esc(n)}</span><small>${c}</small></button>`}).join('')}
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
 let dishes=state.dishes.filter(d=>d.published!==false&&(!veg||d.veg)&&(cat==='All'||d.category===cat)&&(!q||`${d.name} ${d.category} ${d.description} ${d.tags}`.toLowerCase().includes(q)));
 if(cat!=='All'||q){$('#menu').innerHTML=`<h2 class="catTitle">${esc(q?'Results':cat)}</h2><div class="grid">${dishes.map(dishCard).join('')||'<div class="empty">No dishes found. Try another search.</div>'}</div>`;return}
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
window.addCart=id=>{const l=cart.find(x=>x.dish_id==id);l?l.qty++:cart.push({dish_id:id,qty:1});saveCart();toast('Added to order')};
window.changeQty=(id,d)=>{const l=cart.find(x=>x.dish_id==id);if(l){l.qty+=d;if(l.qty<1)cart=cart.filter(x=>x.dish_id!=id)}saveCart()};
function saveCart(){sessionStorage.setItem('cart',JSON.stringify(cart));renderCart()}
const qtyOf=id=>(cart.find(x=>x.dish_id==id)||{}).qty||0;
function renderCart(){const count=cart.reduce((s,x)=>s+x.qty,0);$('#cartCount').textContent=count;['cartBadge','bottomCartBadge'].forEach(id=>{const b=document.getElementById(id);if(b){b.textContent=count;b.classList.toggle('hidden',count===0)}});
 let total=0;$('#cartItems').innerHTML=cart.map(l=>{const d=state.dishes.find(x=>x.id==l.dish_id);if(!d)return'';total+=d.price*l.qty;return `<div class="cartline"><div><strong>${esc(d.name)}</strong><br><small class="muted">${esc(portion(d))} · ${money(d.price)}</small></div><div class="qty"><button onclick="changeQty(${d.id},-1)">−</button> ${l.qty} <button onclick="changeQty(${d.id},1)">+</button></div></div>`}).join('')||'<p class="muted">Your cart is empty.</p>';
 $('#cartTotal').textContent=money(total);const sc=$('#stickyCart');sc.classList.toggle('hidden',count===0);$('#stickyCartText').textContent=`${count} item${count>1?'s':''} · ${money(total)}`;
 const cur=$('#tableSelect').value;$('#tableSelect').innerHTML=state.tables.map(t=>`<option value="${esc(t.name)}" data-token="${esc(t.token)}">${esc(t.name)}${t.area?` · ${esc(t.area)}`:''}</option>`).join('')+'<option value="Takeaway">Takeaway</option>';if(cur)$('#tableSelect').value=cur;const th=$('#tableHeader');if(th){th.innerHTML='<option value="">Select Table</option>'+state.tables.map(t=>`<option value="${esc(t.name)}">${esc(t.name)}</option>`).join('')+'<option value="Takeaway">Takeaway</option>';th.value=$('#tableSelect').value||''}const tm=$('#tableMobile');if(tm){tm.innerHTML='<option value="">Select Table</option>'+state.tables.map(t=>`<option value="${esc(t.name)}">${esc(t.name)}</option>`).join('')+'<option value="Takeaway">Takeaway</option>';tm.value=$('#tableSelect').value||''}}
function closeSheets(){$$('.sheet').forEach(s=>s.classList.add('hidden'));document.body.style.overflow=''}
$$('.sheet').forEach(sh=>sh.addEventListener('click',e=>{if(e.target===sh)closeSheets()}));
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeSheets()});
$$('[data-close]').forEach(b=>b.onclick=closeSheets);
$('#search').oninput=renderMenu;$('#vegOnly').onchange=renderMenu;const openCart=()=>{$('#cartDrawer').classList.remove('hidden');document.body.style.overflow='hidden';renderCart()};$('#cartBtn').onclick=openCart;$('#stickyCart').onclick=openCart;
const thEl=$('#tableHeader');if(thEl)thEl.onchange=()=>{if(thEl.value){$('#tableSelect').value=thEl.value;toast(thEl.value+' selected')}};
$('#placeOrder').onclick=async()=>{try{const sel=$('#tableSelect');const o=await api('/api/orders',{method:'POST',body:JSON.stringify({items:cart,table_name:sel.value,table_token:sel.selectedOptions[0]?.dataset.token||'',customer_name:$('#customerName').value})});
 cart=[];saveCart();$('#orderStatus').innerHTML=`<div class="panel">Order #${o.id} · ${esc(o.table_name||sel.value)} · <strong>${esc(o.status)}</strong> · ${money(o.total)}<br><button onclick="trackOrder('${esc(o.tracking_token)}')">Refresh status</button></div>`;toast('Order placed')}catch(e){toast(e.message)}};
window.trackOrder=async token=>{try{const o=await api('/api/orders?token='+encodeURIComponent(token));$('#orderStatus').innerHTML=`<div class="panel">Order #${o.id} · <strong>${esc(o.status)}</strong> · ${money(o.total)}<br><button onclick="trackOrder('${esc(token)}')">Refresh status</button></div>`}catch(e){toast(e.message)}};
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
 try{adminData=await api('/api/admin')}catch(e){adminData={orders:[],team:[],analytics:{},error:e.message}}
 renderAdminTabs();renderAdmin()}
$('#shareAdminBtn').onclick=()=>shareLink();$('#nativeShare').onclick=()=>shareLink();
$('#copyLink').onclick=async()=>{await navigator.clipboard.writeText(appUrl());toast('Link copied')};
$('#copyAdminLink').onclick=async()=>{await navigator.clipboard.writeText(appUrl()+'#admin');toast('Admin link copied')};
const tabs=['Orders','Menu & 3D','Categories','Tables & QR','Team','Settings','Analytics'];
function renderAdminTabs(){$('#adminTabs').innerHTML=tabs.map(t=>`<button class="${adminTab===t?'active':''}" data-tab="${t}">${t}</button>`).join('');$$('#adminTabs button').forEach(b=>b.onclick=()=>{adminTab=b.dataset.tab;renderAdminTabs();renderAdmin()})}
async function adminAction(action,payload){const d=await api('/api/admin',{method:'POST',body:JSON.stringify({action,payload})});await load();try{adminData=await api('/api/admin')}catch{}renderAdmin();return d}
function field(label,name,val='',type='text'){return `<label>${label}<input name="${name}" type="${type}" value="${esc(val??'')}"></label>`}
function renderAdmin(){const b=$('#adminBody');if(adminData.error)b.innerHTML=`<div class="panel error">${esc(adminData.error)}</div>`;
 if(adminTab==='Orders'){b.innerHTML=`<div class="panel"><h3>Live Orders</h3><button onclick="showAdmin()">Refresh</button>${(adminData.orders||[]).map(o=>`<div class="listrow"><div><strong>#${o.id} · ${esc(o.table_name)}</strong> ${money(o.total)}<br><small class="muted">${(o.order_items||[]).map(i=>`${i.qty}× ${esc(i.dish_name)}`).join(', ')}</small></div><select onchange="setStatus(${o.id},this.value)">${['pending','accepted','preparing','served','cancelled'].map(s=>`<option ${o.status===s?'selected':''}>${s}</option>`).join('')}</select></div>`).join('')||'<p class="muted">No orders yet.</p>'}</div>`}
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
const tmEl=$('#tableMobile');if(tmEl)tmEl.onchange=()=>{if(tmEl.value){$('#tableSelect').value=tmEl.value;const th2=$('#tableHeader');if(th2)th2.value=tmEl.value;toast(tmEl.value+' selected')}};
$$('.bottomnav button').forEach(b=>b.onclick=()=>{const n=b.dataset.nav;
 if(n==='home')window.scrollTo({top:0,behavior:'smooth'});
 if(n==='search'){document.getElementById('menuSection').scrollIntoView({behavior:'smooth'});setTimeout(()=>$('#search').focus(),450)}
 if(n==='play')$('#playBtn').click();
 if(n==='cart')openCart();
 if(n==='more')openMobileNav();});
$('#cats').addEventListener('click',e=>{const b=e.target.closest('button[data-cat]');if(b)selectCat(b.dataset.cat)});
load();setInterval(()=>{const inAdmin=!$('#admin').classList.contains('hidden');const typing=document.activeElement&&['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName);const sheetOpen=$$('.sheet').some(x=>!x.classList.contains('hidden'));if(typing||sheetOpen)return;if(inAdmin&&adminTab!=='Orders')return;if(inAdmin)showAdmin();else load()},30000);
