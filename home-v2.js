(function(){
'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const cfg=window.FLOWVA_CONFIG||{};
const routeNames={home:'/editor',projects:'/editor/projects',templates:'/editor/templates',library:'/editor/assets'};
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
 const button=$('[data-view="'+view+'"]');if(button)button.click();
 $$('.mobile-bottom-nav [data-view]').forEach(x=>x.classList.toggle('active',x.dataset.view===view));
}
function currentView(){const p=location.hash.replace(/^#/,'');return Object.keys(routeNames).find(k=>routeNames[k]===p)||'home'}
function syncView(){const view=currentView();const btn=$('.sidebar [data-view="'+view+'"]')||$('.mobile-bottom-nav [data-view="'+view+'"]');if(btn)btn.click();$$('.mobile-bottom-nav [data-view]').forEach(x=>x.classList.toggle('active',x.dataset.view===view))}
function openUtility(title,html){
 $('#utilityTitle').textContent=title;$('#utilityContent').innerHTML=html;$('#utilitySheet').hidden=false;document.body.classList.add('utility-open');window.lucide?.createIcons?.({attrs:{'stroke-width':1.8}});
}
function closeUtility(){$('#utilitySheet').hidden=true;document.body.classList.remove('utility-open')}
async function openDelva(){
 const target=new URL(cfg.EDITOR_PATH||'editor.html',location.href);
 target.searchParams.set('mode','delva');target.searchParams.set('preset','video');target.searchParams.set('fresh','1');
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
function openHelp(){openUtility('Help & support','<p class="utility-intro">Find help with FlowvaEditor and your creative workspace.</p>'+utilityAction('search','Search help articles','Find answers to common questions','faq')+utilityAction('sparkles','DELVA AI guide','Learn about script and video generation','delva-guide')+utilityAction('keyboard','Editor shortcuts','Keyboard and canvas controls','shortcuts')+utilityAction('message-circle','Contact support','Open Flowva support','support')+utilityAction('flag','Report a bug','Send a product issue report','bug'))}
function openSettings(){openUtility('Settings','<p class="utility-intro">Workspace preferences and account settings.</p>'+utilityAction('user-round','Profile','Manage account details','profile')+utilityAction('palette','Brand kit','Manage brand assets in the editor','brand')+utilityAction('bell','Notifications','Notification preferences','notifications')+utilityAction('wallet','Billing & credits','Wallet and billing settings','credits')+'<p class="utility-note">Account settings are managed by FlowvaMarket. Workspace-specific settings are available inside the editor.</p>')}
function openCredits(){openUtility('Credits wallet','<div class="utility-empty"><i data-lucide="wallet"></i><b>Credit balance unavailable</b><p>The current editor API does not expose a wallet balance or purchase-history endpoint. No balance is being estimated or displayed.</p><button class="button button-primary" type="button" data-utility-action="market">Open FlowvaMarket</button></div>')}
function openNotifications(){openUtility('Notifications','<div class="utility-empty"><i data-lucide="bell"></i><b>Notifications are not connected</b><p>The current editor API does not expose notification or unread-count endpoints yet.</p><button class="button button-secondary" type="button" data-utility-action="retry-notifications">Try again</button></div>')}
function search(){
 const input=$('#createCategorySearch'),q=(input?.value||'').trim(),kind=$('#homeSearchCategory')?.value||'all';
 if(!q){toast('Type what you are looking for.','warning');input?.focus();return}
 if(kind==='projects'||kind==='all'){const p=$('#projectSearch');if(p)p.value=q}
 if(kind==='templates'||kind==='all'){const p=$('#templateSearch');if(p)p.value=q}
 if(kind==='assets'||kind==='all'){const p=$('#assetSearch');if(p)p.value=q}
 if(kind==='projects')route('projects');else if(kind==='templates')route('templates');else if(kind==='assets')route('library');else{
  const hit=$$('.workspace-card').some(c=>c.textContent.toLowerCase().includes(q.toLowerCase()));
  if(hit){const cards=$$('.workspace-card');cards.forEach(c=>c.hidden=!c.textContent.toLowerCase().includes(q.toLowerCase()));$('#categorySearchEmpty').hidden=cards.some(c=>!c.hidden);$('#creationCategoryRow').scrollIntoView({behavior:'smooth',block:'center'})}
  else if(window.FlowvaAPI?.templates?.list){route('templates');toast('Showing available template results.','info')}
  else toast('No matching workspace or connected search source was found.','info');
 }
}
function runUtility(action){
 closeUtility();
 if(action==='credits')openCredits();
 else if(action==='notifications')openNotifications();
 else if(action==='help'||action==='faq'||action==='delva-guide'||action==='shortcuts'||action==='support'||action==='bug')openHelp();
 else if(action==='settings')openSettings();
 else if(action==='profile')openProfile();
 else if(action==='market')window.open(cfg.MARKETPLACE_ORIGIN||'https://flowvamarket.com','_blank','noopener');
 else if(action==='brand')toast('Brand assets can be managed from the editor Brand Kit panel.','info');
 else if(action==='logout'){
  const url=new URL('/logout',cfg.MARKETPLACE_ORIGIN||'https://flowvamarket.com');window.location.href=url.toString();
 }else if(action==='retry-notifications')toast('Notifications cannot be refreshed until the notification API is connected.','warning');
}
document.addEventListener('click',e=>{
 const view=e.target.closest('[data-view]');if(view){const v=view.dataset.view;if(v&&routeNames[v]){const hash='#'+routeNames[v];if(location.hash!==hash)history.pushState({view:v},'',hash);$$('.mobile-bottom-nav [data-view]').forEach(x=>x.classList.toggle('active',x.dataset.view===v))}}
 if(e.target.closest('[data-delva-open]')){e.preventDefault();openDelva()}
 if(e.target.closest('[data-profile-open]'))openProfile();
 if(e.target.closest('[data-help-open]'))openHelp();
 if(e.target.closest('[data-settings-open]'))openSettings();
 if(e.target.closest('[data-credits-open]'))openCredits();
 if(e.target.closest('[data-notifications-open]'))openNotifications();
 if(e.target.closest('[data-utility-close]')||e.target.id==='utilitySheet')closeUtility();
 const ua=e.target.closest('[data-utility-action]');if(ua)runUtility(ua.dataset.utilityAction);
 if(e.target.closest('[data-sell-template]')){toast('Creator onboarding is managed through your FlowvaMarket account.','info');window.open(cfg.MARKETPLACE_ORIGIN||'https://flowvamarket.com','_blank','noopener')}
 const tf=e.target.closest('[data-template-filter]');if(tf){$$('[data-template-filter]').forEach(x=>x.classList.toggle('active',x===tf));const term=tf.dataset.templateFilter;$$('#homeTemplateGrid .template-card').forEach(card=>card.hidden=term!=='all'&&!card.textContent.toLowerCase().includes(term==='flyers'?'flyer':term==='social'?'social':term==='letterheads'?'letterhead':term==='brochures'?'brochure':term));}
});
$('#createCategorySearchButton')?.addEventListener('click',search);
$('#createCategorySearch')?.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();search()}if(e.key==='Escape'){e.target.value='';$$('.workspace-card').forEach(c=>c.hidden=false)}});
$('#globalSearch')?.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('#createCategorySearch').value=e.target.value;search()}});
document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();const input=$('#globalSearch');input?.focus()}if(e.key==='Escape')closeUtility()});
window.addEventListener('popstate',syncView);
window.addEventListener('hashchange',syncView);
if(location.hash.startsWith('#/editor'))syncView();else history.replaceState({view:'home'},'','#/editor');
window.lucide?.createIcons?.({attrs:{'stroke-width':1.8}});
})();
