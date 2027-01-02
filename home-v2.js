(function(){
'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const cfg=window.FLOWVA_CONFIG||{};
const routeNames={home:'/editor',search:'/editor/search',projects:'/editor/projects',templates:'/editor/templates',library:'/editor/assets',settings:'/editor/settings'};
function toast(message,type='info'){
 const n=$('#toast');if(!n)return;
 n.querySelector('.toast-message').textContent=message;
 n.classList.remove('toast-error','toast-success','toast-info','toast-warning');
 n.classList.add(type==='error'?'toast-error':type==='success'?'toast-success':type==='warning'?'toast-warning':'toast-info','show');
 n.hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>{n.classList.remove('show');n.hidden=true},4000);
}
function route(view,replace=false){
 const path=routeNames[view]||routeNames.home;
 const hash='#'+path;
 if(location.hash!==hash){(replace?history.replaceState:history.pushState).call(history,{view},'',hash)}
 const button=$('[data-view="'+view+'"]');if(button)button.click();else{const node=$('#view-'+view);if(node){$$('.view').forEach(v=>v.classList.toggle('active',v===node));$('#breadcrumb').textContent='WORKSPACE / SETTINGS';$('#pageTitle').textContent='Settings';}}
 $('.mobile-bottom-nav [data-view]').forEach(x=>x.classList.toggle('active',x.dataset.view===view));syncHelpFab();
}
function currentView(){const p=location.hash.replace(/^#/,'').split('?')[0];return Object.keys(routeNames).find(k=>routeNames[k]===p)||'home'}
function syncHelpFab(){const node=$('#helpFab');if(node)node.style.display=$('#view-home')?.classList.contains('active')?'grid':'none'}
function syncView(){const view=currentView();const btn=$('.sidebar [data-view="'+view+'"]')||$('.mobile-bottom-nav [data-view="'+view+'"]');if(btn)btn.click();else if(view==='settings'){const node=$('#view-settings');$$('.view').forEach(v=>v.classList.toggle('active',v===node));$('#breadcrumb').textContent='WORKSPACE / SETTINGS';$('#pageTitle').textContent='Settings'}$$('.mobile-bottom-nav [data-view]').forEach(x=>x.classList.toggle('active',x.dataset.view===view));syncHelpFab()}
async function loadProfile(){
 if(!cfg.BACKEND_ENABLED||!window.FlowvaAPI?.me)return;
 try{
  const response=await FlowvaAPI.me();const raw=response?.data||{};const user=raw.user||raw.profile||raw;
  const name=String(user.name||user.fullName||user.displayName||user.username||'').trim();
  const email=String(user.email||'').trim();const avatar=String(user.avatarUrl||user.avatar||user.photoURL||'').trim();
  if(name){$('#profileName').textContent=name;const initials=name.split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();$('#profileAvatar').textContent=initials;$('#topAvatar').textContent=initials}
  if(email)$('#connectionLabel').textContent=email;
  if(avatar&&avatar.startsWith('https://')){['#profileAvatar','#topAvatar'].forEach(sel=>{const n=$(sel);if(n){n.textContent='';n.style.backgroundImage='url('+JSON.stringify(avatar)+')';n.style.backgroundSize='cover';n.style.backgroundPosition='center'}})}
 }catch(e){if(e.status===401||e.code==='AUTH_REQUIRED')$('#connectionLabel').textContent='Sign in to Flowva';else toast('Could not load account profile: '+e.message,'error');}
}
function openUtility(title,html){
 $('#utilityTitle').textContent=title;$('#utilityContent').innerHTML=html;$('#utilitySheet').hidden=false;document.body.classList.add('utility-open');window.lucide?.createIcons?.({attrs:{'stroke-width':1.8}});
}
function closeUtility(){$('#utilitySheet').hidden=true;document.body.classList.remove('utility-open')}
async function openDelva(){
 const target=new URL('delva/',location.href);
 target.searchParams.set('returnTo',location.href);
 const returnTo=target.toString();
 if(!cfg.BACKEND_ENABLED||!window.FlowvaAPI?.me){toast('Account verification is not available because the Flowva account API is not configured.','warning');return}
 try{await FlowvaAPI.me();location.href=returnTo}
 catch(e){
  if(e.status===401||e.code==='AUTH_REQUIRED'){
   const base=cfg.LOGIN_URL||cfg.MARKETPLACE_ORIGIN||location.origin;
   const signup=new URL('/signup',base);signup.searchParams.set('returnTo',returnTo);location.href=signup.toString();
  }else toast('Could not verify your Flowva account: '+e.message,'error');
 }
}
function utilityAction(icon,title,detail,action){return '<button class="utility-action" type="button" data-utility-action="'+action+'"><i data-lucide="'+icon+'"></i><span>'+title+'<small>'+detail+'</small></span></button>'}
function openProfile(){
 const signed=$('#profileName')?.textContent||'Account';
 openUtility('Account',utilityAction('user-round','Profile','View your Flowva account','profile')+utilityAction('wallet','Credits wallet','View balance and transactions','credits')+utilityAction('store','My marketplace','Open your marketplace account','market')+utilityAction('settings','Settings','Workspace and account preferences','settings')+utilityAction('circle-help','Help & support','Guides and contact support','help')+utilityAction('log-out','Log out','Sign out of your Flowva account','logout'));
}
function openHelp(){
 openUtility('Help & support','<label class="help-search-label" for="helpFaqSearch">Search FAQs</label><input id="helpFaqSearch" class="help-faq-search" type="search" placeholder="Search editor help…"><div id="helpFaqResults" class="help-faq-results"></div>'+utilityAction('sparkles','DELVA AI guide','Learn about script and video generation','delva-guide')+utilityAction('keyboard','Editor shortcuts','Keyboard and canvas controls','shortcuts')+utilityAction('message-circle','Contact support','Open Flowva support','support')+utilityAction('flag','Report a bug','Send a product issue report','bug'));
 const faqs=[['How do I create a design?','Choose New design, select a category and preset, then create your canvas.'],['Where are uploaded assets stored?','Uploads are saved in this browser’s local asset library. They are not yet uploaded to a cloud asset service.'],['How do I use DELVA AI?','Open DELVA AI, chat to prepare a script, choose a video style and generate when your account and generation service are available.'],['How do I find my projects?','Open Projects from the sidebar or the mobile navigation. Saved projects are loaded from the connected account API or local browser storage.']];
 const input=$('#helpFaqSearch'),results=$('#helpFaqResults');
 const draw=()=>{const q=input.value.trim().toLowerCase();const rows=faqs.filter(x=>(x[0]+' '+x[1]).toLowerCase().includes(q));results.innerHTML=rows.length?rows.map(x=>'<details class="help-faq"><summary>'+x[0]+'</summary><p>'+x[1]+'</p></details>').join(''):'<p class="utility-note">No matching FAQ. Try another search or contact support.</p>'};
 input.addEventListener('input',draw);draw();
}
function openSettings(){openUtility('Settings','<p class="utility-intro">Workspace preferences and account settings.</p>'+utilityAction('user-round','Profile','Manage account details','profile')+utilityAction('palette','Brand kit','Manage brand assets in the editor','brand')+utilityAction('bell','Notifications','Notification preferences','notifications')+utilityAction('wallet','Billing & credits','Wallet and billing settings','credits')+'<p class="utility-note">Account settings are managed by FlowvaMarket. Workspace-specific settings are available inside the editor.</p>')}
function openCredits(){openUtility('Credits wallet','<div class="utility-empty"><i data-lucide="wallet"></i><b>Credit balance unavailable</b><p>The current editor API does not expose a wallet balance or purchase-history endpoint. No balance is being estimated or displayed.</p><button class="button button-primary" type="button" data-utility-action="market">Open FlowvaMarket</button></div>')}
function openNotifications(){openUtility('Notifications','<div class="utility-empty"><i data-lucide="bell"></i><b>Notifications are not connected</b><p>The current editor API does not expose notification or unread-count endpoints yet.</p><button class="button button-secondary" type="button" data-utility-action="retry-notifications">Try again</button></div>')}
async function search(push=true){
 const input=$('#createCategorySearch'),q=(input?.value||'').trim(),kind=$('#homeSearchCategory')?.value||'all';
 if(!q){toast('Type what you are looking for.','warning');input?.focus();return}
 const params=new URLSearchParams({q,category:kind});
 if(push)history.pushState({view:'search'},'','#/editor/search?'+params.toString());
 $('.sidebar [data-view]').forEach(x=>x.classList.remove('active'));$('.mobile-bottom-nav [data-view]').forEach(x=>x.classList.remove('active'));
 const searchView=$('#view-search');$$('.view').forEach(v=>v.classList.toggle('active',v===searchView));
 $('#breadcrumb').textContent='WORKSPACE / SEARCH';$('#pageTitle').textContent='Search results';syncHelpFab();
 $('#searchResultsLabel').textContent='Results for “'+q+'”';
 $('#searchResults').innerHTML='<div class="search-loading"><i data-lucide="loader-circle"></i> Searching your workspace…</div>';
 const tabs=$$('.search-result-tabs [data-search-tab]');tabs.forEach(t=>t.classList.toggle('active',t.dataset.searchTab===kind));
 const safe=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const query=q.toLowerCase();let rows=[];
 try{
  if(kind==='all'||kind==='projects'){
   let data=[];
   if(cfg.BACKEND_ENABLED&&window.FlowvaAPI?.projects?.list){const r=await FlowvaAPI.projects.list();data=Array.isArray(r.data)?r.data:(r.data?.items||[])}
   else data=await FlowvaProjectEngine.listProjects();
   data.filter(x=>String(x.title||x.name||'').toLowerCase().includes(query)).forEach(x=>rows.push('<article class="search-result"><span class="search-result-icon"><i data-lucide="file-image"></i></span><span><b>'+safe(x.title||x.name)+'</b><small>Project</small></span><button class="button button-secondary" data-open="'+safe(x.id)+'">Open</button></article>'));
  }
  if(kind==='all'||kind==='templates'){
   if(cfg.BACKEND_ENABLED&&window.FlowvaAPI?.templates?.list){const r=await FlowvaAPI.templates.list();const data=Array.isArray(r.data)?r.data:(r.data?.items||[]);data.filter(x=>(String(x.title||x.name||'')+' '+String(x.description||'')+' '+String(x.category||'')).toLowerCase().includes(query)).forEach(x=>{const raw=x.productUrl||x.marketplaceUrl||x.url||'';let href='';try{const market=new URL(cfg.MARKETPLACE_ORIGIN||'https://flowvamarket.com');const candidate=new URL(raw,market);if(candidate.protocol==='https:'&&candidate.origin===market.origin)href=candidate.href}catch{};const title=String(x.title||x.name||'').trim();if(title)rows.push('<article class="search-result"><span class="search-result-icon"><i data-lucide="layout-template"></i></span><span><b>'+safe(title)+'</b><small>Marketplace template</small></span>'+(href?'<a class="button button-secondary" href="'+safe(href)+'" target="_blank" rel="noopener">View</a>':'<span class="search-unavailable">Preview unavailable</span>')+'</article>')})}
  }
  if(kind==='all'||kind==='assets'){
   const data=await FlowvaProjectEngine.listAssets();data.filter(x=>String(x.name||'').toLowerCase().includes(query)).forEach(x=>rows.push('<article class="search-result"><span class="search-result-icon"><i data-lucide="image"></i></span><span><b>'+safe(x.name)+'</b><small>Asset · '+safe(x.type||'File')+'</small></span><button class="button button-secondary" data-use-asset="'+safe(x.id)+'">Use</button></article>'));
  }
  $('#searchResults').innerHTML=rows.length?rows.join(''):'<div class="search-empty"><i data-lucide="search-x"></i><b>No matching results</b><p>Try another search term or category.</p></div>';
 }catch(e){toast('Search failed: '+e.message,'error');$('#searchResults').innerHTML='<div class="search-empty"><i data-lucide="alert-circle"></i><b>Search could not be completed</b><p>'+safe(e.message)+'</p><button class="button button-secondary" type="button" id="retryHomeSearch">Retry search</button></div>';$('#retryHomeSearch')?.addEventListener('click',()=>search(false))}
 window.lucide?.createIcons?.({attrs:{'stroke-width':1.8}});
}
function runUtility(action){
 closeUtility();
 if(action==='credits')openCredits();
 else if(action==='notifications')openNotifications();
 else if(action==='help')openHelp();
 else if(action==='faq')openUtility('Help articles','<p class="utility-intro">Browse the editor, projects, templates and asset library. Choose a workspace card to see its supported presets and tools.</p><p class="utility-note">For account, payment or marketplace questions, open FlowvaMarket support.</p>');
 else if(action==='delva-guide')openUtility('DELVA AI guide','<p class="utility-intro">Open DELVA AI to chat about your idea, prepare a script, choose Text-to-Video or Image-to-Video, then generate your animation. Generated work can be brought back into the editor when the DELVA workspace completes its handoff.</p>');
 else if(action==='shortcuts')openUtility('Editor shortcuts','<ul class="utility-shortcuts"><li><kbd>Ctrl / ⌘ + K</kbd> Focus search</li><li><kbd>Ctrl / ⌘ + S</kbd> Save in the editor</li><li><kbd>Space</kbd> Play or pause timeline</li><li><kbd>Esc</kbd> Close a dialog or sheet</li></ul>');
 else if(action==='support'||action==='bug'){toast('A support-ticket API is not connected here. Opening FlowvaMarket for account support.','warning');window.open(cfg.MARKETPLACE_ORIGIN||'https://flowvamarket.com','_blank','noopener');}
 else if(action==='settings')route('settings');
 else if(action==='profile')openProfile();
 else if(action==='market')window.open(cfg.MARKETPLACE_ORIGIN||'https://flowvamarket.com','_blank','noopener');
 else if(action==='brand')toast('Brand assets can be managed from the editor Brand Kit panel.','info');
 else if(action==='logout')toast('A logout endpoint is not exposed by the connected editor API. Open FlowvaMarket to manage your signed-in session.','warning');else if(action==='retry-notifications')toast('Notifications cannot be refreshed until the notification API is connected.','warning');
}
document.addEventListener('click',e=>{
 const view=e.target.closest('[data-view]');if(view){const v=view.dataset.view;if(v&&routeNames[v]){const hash='#'+routeNames[v];if(location.hash!==hash)history.pushState({view:v},'',hash);$$('.mobile-bottom-nav [data-view]').forEach(x=>x.classList.toggle('active',x.dataset.view===v));syncHelpFab()}}
 if(e.target.closest('[data-delva-open]')){e.preventDefault();openDelva()}
 if(e.target.closest('[data-profile-open]'))openProfile();
 if(e.target.closest('[data-help-open]'))openHelp();
 if(e.target.closest('[data-settings-open]'))route('settings');
 const setting=e.target.closest('[data-settings-action]');if(setting){const action=setting.dataset.settingsAction;if(action==='profile')openProfile();else if(action==='brand')toast('Brand Kit is available inside the editor workspace.','info');else if(action==='notifications')openNotifications();else if(action==='credits')openCredits();else if(action==='export'||action==='workspace'||action==='account')toast('These settings are not yet exposed by the connected editor API.','warning')}
 if(e.target.closest('[data-credits-open]'))openCredits();
 if(e.target.closest('[data-notifications-open]'))openNotifications();
 if(e.target.closest('[data-utility-close]')||e.target.id==='utilitySheet')closeUtility();
 const ua=e.target.closest('[data-utility-action]');if(ua)runUtility(ua.dataset.utilityAction);
 if(e.target.closest('[data-sell-template]')){toast('Creator onboarding is managed through your FlowvaMarket account.','info');window.open(cfg.MARKETPLACE_ORIGIN||'https://flowvamarket.com','_blank','noopener')}
 const tf=e.target.closest('[data-template-filter]');if(tf){$$('[data-template-filter]').forEach(x=>x.classList.toggle('active',x.dataset.templateFilter===tf.dataset.templateFilter));const term=tf.dataset.templateFilter,needle=term==='flyers'?'flyer':term==='social'?'social':term==='letterheads'?'letterhead':term==='brochures'?'brochure':term;['#homeTemplateGrid .template-card','#templateGrid .template-card'].forEach(sel=>$$(sel).forEach(card=>card.hidden=term!=='all'&&!card.textContent.toLowerCase().includes(needle)));}
 const st=e.target.closest('[data-search-tab]');if(st){$$('.search-result-tabs [data-search-tab]').forEach(x=>x.classList.toggle('active',x===st));$('#homeSearchCategory').value=st.dataset.searchTab;search(false)}
});
$('#createCategorySearchButton')?.addEventListener('click',search);
$('#createCategorySearch')?.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();search()}if(e.key==='Escape'){e.target.value='';$$('.workspace-card').forEach(c=>c.hidden=false)}});
$('#globalSearch')?.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('#createCategorySearch').value=e.target.value;search()}});
document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();const input=$('#globalSearch');input?.focus()}if(e.key==='Escape')closeUtility()});
window.addEventListener('popstate',()=>{if(currentView()==='search'){const params=new URLSearchParams(location.hash.split('?')[1]||'');$('#createCategorySearch').value=params.get('q')||'';search(false)}else syncView()});
window.addEventListener('hashchange',syncView);
if(location.hash.startsWith('#/editor/search')){const params=new URLSearchParams(location.hash.split('?')[1]||'');$('#createCategorySearch').value=params.get('q')||'';search(false)}else if(location.hash.startsWith('#/editor'))syncView();else history.replaceState({view:'home'},'','#/editor');
window.addEventListener('offline',()=>toast('You are offline. Changes that require Flowva services may not be available.','warning'));
window.addEventListener('online',()=>toast('Connection restored.','success'));
syncHelpFab();window.lucide?.createIcons?.({attrs:{'stroke-width':1.8}});loadProfile();
})();
