/* Marketplace-backed identity and account UI for FlowvaEditor. No second editor account is created. */
(function () {
  'use strict';
  const API = window.FlowvaAPI, CFG = window.FLOWVA_CONFIG || {};
  if (!API?.auth) return;
  const $ = s => document.querySelector(s);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let user = null, mode = 'login', busy = false;
  const style = document.createElement('style');
  style.textContent = `
  .fva-auth-backdrop{position:fixed;inset:0;z-index:10050;background:rgba(17,17,46,.55);backdrop-filter:blur(8px);display:grid;place-items:center;padding:18px}
  .fva-auth-backdrop[hidden]{display:none}.fva-auth-card{width:min(440px,100%);background:#fff;border:1px solid #e7e7f0;border-radius:20px;padding:26px;box-shadow:0 24px 80px #17172e33;color:#17172e}
  .fva-auth-card header{display:flex;justify-content:space-between;align-items:flex-start;gap:16px}.fva-auth-card h2{font:700 25px Outfit,sans-serif;margin:4px 0}.fva-auth-card p{color:#6b6b82;font-size:13px;line-height:1.6}.fva-auth-card label{display:block;font-size:12px;font-weight:700;margin:14px 0 6px}.fva-auth-card input{width:100%;height:46px;border:1px solid #e7e7f0;border-radius:10px;background:#f7f7fb;padding:0 12px;color:#17172e;font:inherit;box-sizing:border-box}.fva-auth-card button{cursor:pointer}.fva-auth-submit{width:100%;height:46px;border:0;border-radius:10px;background:#4f46e5;color:#fff;font-weight:700;margin-top:18px}.fva-auth-switch{border:0;background:transparent;color:#4f46e5;font-weight:700}.fva-auth-close{border:0;background:#f1f1f8;border-radius:9px;width:34px;height:34px}.fva-auth-error{color:#b42318!important;min-height:18px}.fva-auth-user{display:flex;align-items:center;gap:9px;min-width:0}.fva-auth-user img{width:32px;height:32px;border-radius:50%;object-fit:cover}.fva-auth-user span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.fva-auth-avatar{width:32px;height:32px;border-radius:50%;display:grid;place-items:center;background:#eeeefe;color:#4f46e5;font-weight:800;overflow:hidden}.fva-auth-menu{position:fixed;z-index:10040;right:18px;top:70px;background:white;border:1px solid #e7e7f0;border-radius:14px;box-shadow:0 14px 40px #17172e22;padding:10px;min-width:220px}.fva-auth-menu[hidden]{display:none}.fva-auth-menu button{display:block;width:100%;text-align:left;padding:10px;border:0;background:white;border-radius:8px;color:#17172e}.fva-auth-menu button:hover{background:#f1f1f8}`;
  document.head.append(style);
  const modal = document.createElement('div');
  modal.className = 'fva-auth-backdrop'; modal.hidden = true;
  modal.innerHTML = '<section class="fva-auth-card" role="dialog" aria-modal="true" aria-labelledby="fvaAuthTitle"><header><div><small style="color:#4f46e5;font-weight:800;letter-spacing:.12em">FLOWVA MARKET ACCOUNT</small><h2 id="fvaAuthTitle">Welcome back</h2></div><button class="fva-auth-close" type="button" aria-label="Close">×</button></header><p id="fvaAuthIntro">Sign in with the same account you use on FlowvaMarket.</p><form id="fvaAuthForm"><div id="fvaNameWrap" hidden><label for="fvaName">Full name</label><input id="fvaName" name="name" autocomplete="name" minlength="2" maxlength="80"></div><label for="fvaEmail">Email address</label><input id="fvaEmail" name="email" type="email" autocomplete="email" required><label for="fvaPassword">Password</label><input id="fvaPassword" name="password" type="password" autocomplete="current-password" minlength="6" required><p class="fva-auth-error" id="fvaAuthError" role="alert"></p><button class="fva-auth-submit" id="fvaAuthSubmit" type="submit">Sign in</button></form><p style="text-align:center;margin-bottom:0"><span id="fvaAuthSwitchText">New to FlowvaMarket?</span> <button class="fva-auth-switch" id="fvaAuthSwitch" type="button">Create account</button></p><p style="font-size:11px;text-align:center">Your editor projects and account use your existing FlowvaMarket identity.</p></section>';
  document.body.append(modal);
  const menu = document.createElement('div'); menu.className='fva-auth-menu'; menu.hidden=true;
  menu.innerHTML='<button type="button" data-auth-menu="profile">View account</button><button type="button" data-auth-menu="wallet">Wallet & credits</button><button type="button" data-auth-menu="market">Open FlowvaMarket</button><button type="button" data-auth-menu="logout">Sign out</button>';
  document.body.append(menu);
  function openAuth(next='login', message='') { mode=next; renderAuth(); modal.hidden=false; menu.hidden=true; setTimeout(()=>$('#fvaEmail')?.focus(),30); }
  function closeAuth(){modal.hidden=true;}
  function renderAuth(){const signup=mode==='signup';$('#fvaAuthTitle').textContent=signup?'Create your Flowva account':'Welcome back';$('#fvaAuthIntro').textContent=signup?'Create one FlowvaMarket account to use across the marketplace and editor.':'Sign in with the same account you use on FlowvaMarket.';$('#fvaNameWrap').hidden=!signup;$('#fvaName').required=signup;$('#fvaPassword').autocomplete=signup?'new-password':'current-password';$('#fvaAuthSubmit').textContent=busy?'Please wait…':signup?'Create account':'Sign in';$('#fvaAuthSwitchText').textContent=signup?'Already have an account?':'New to FlowvaMarket?';$('#fvaAuthSwitch').textContent=signup?'Sign in':'Create account';$('#fvaAuthError').textContent='';}
  modal.querySelector('.fva-auth-close').onclick=closeAuth;
  modal.addEventListener('click',e=>{if(e.target===modal)closeAuth();});
  $('#fvaAuthSwitch').onclick=()=>{mode=mode==='login'?'signup':'login';renderAuth();};
  function avatarMarkup(u){const url=u?.avatarUrl||u?.avatar||'';return url?'<img src="'+esc(url)+'" alt="">':'<span class="fva-auth-avatar">'+esc((u?.name||u?.email||'U').trim().slice(0,1).toUpperCase())+'</span>';}
  function paintIdentity(u){
    user=u||null;
    const name=u?.name||u?.email||'Account';
    ['#profileName'].forEach(sel=>{const n=$(sel);if(n)n.textContent=user?name:'Sign in';});
    ['#profileAvatar','#topAvatar'].forEach(sel=>{const n=$(sel);if(n)n.innerHTML=avatarMarkup(user);});
    const label=$('#connectionLabel');if(label)label.textContent=user?(u.role==='CREATOR'?'Creator account':'FlowvaMarket account'):'Sign in to sync your workspace';
    document.querySelectorAll('[data-profile-open]').forEach(b=>{b.title=user?name:'Sign in to FlowvaMarket';if(b.id==='flowvaEditorAccountBtn')b.innerHTML=avatarMarkup(user);});
    const credits=$('#creditsLabel');if(credits&&!user)credits.textContent='Credits';
    if(user){ API.credits().then(data=>{const n=document.querySelector('#creditsLabel');if(n)n.textContent=String(data?.balance ?? 0)+' credits';const b=document.querySelector('#flowvaCreditsBtn span');if(b)b.textContent=String(data?.balance ?? 0)+' credits';}).catch(()=>{}); }
    window.FLOWVA_CURRENT_USER=user;
  }
  function showMenu(){if(!user){openAuth();return;}menu.hidden=!menu.hidden;}
  if (!document.querySelector('[data-profile-open]') && $('#topbar')) { const b=document.createElement('button'); b.type='button'; b.className='icon-btn'; b.id='flowvaEditorAccountBtn'; b.setAttribute('data-profile-open',''); b.setAttribute('aria-label','FlowvaMarket account'); b.innerHTML='<i data-lucide="user-round"></i>'; const anchor=$('#exportBtn'); $('#topbar').insertBefore(b,anchor||null); window.lucide?.createIcons?.(); }
  document.querySelectorAll('[data-profile-open]').forEach(b=>b.addEventListener('click',showMenu));
  document.querySelectorAll('[data-credits-open],#flowvaCreditsBtn').forEach(b=>b.addEventListener('click',()=>user?location.assign((CFG.MARKETPLACE_ORIGIN||'https://flowvamarket.com')+'/wallet'):openAuth()));
  menu.addEventListener('click',async e=>{const b=e.target.closest('[data-auth-menu]');if(!b)return;const a=b.dataset.authMenu;menu.hidden=true;if(a==='wallet')location.assign((CFG.MARKETPLACE_ORIGIN||'https://flowvamarket.com')+'/wallet');if(a==='market')location.assign(CFG.MARKETPLACE_ORIGIN||'https://flowvamarket.com');if(a==='profile')location.assign((CFG.MARKETPLACE_ORIGIN||'https://flowvamarket.com')+'/dashboard');if(a==='logout'){try{await API.auth.logout();}catch{}paintIdentity(null);openAuth('login','');}});
  $('#fvaAuthForm').onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;renderAuth();const email=$('#fvaEmail').value.trim(),password=$('#fvaPassword').value;try{
    if(mode==='signup'){const result=await API.auth.signup({name:$('#fvaName').value.trim(),email,password,country:'ghana'});if(!API.hasAccessToken()){closeAuth();openAuth('login');$('#fvaAuthError').textContent='Your FlowvaMarket account was created. If email verification is required, verify it before signing in.';return;}}
    else await API.auth.login(email,password);
    const me=await API.auth.me();paintIdentity(me);closeAuth();document.dispatchEvent(new CustomEvent('flowva:identity-ready',{detail:{user:me}}));
  }catch(err){$('#fvaAuthError').textContent=err.status===409?'An account with this email already exists. Please sign in instead.':err.message||'Could not sign in. Please try again.';}finally{busy=false;renderAuth();}};
  window.addEventListener('flowva:auth',e=>{paintIdentity(e.detail?.authenticated?e.detail.user:null);});
  window.addEventListener('flowva:auth-required',()=>{openAuth('login');});
  window.FlowvaAuthUI=Object.freeze({open:openAuth,close:closeAuth,user:()=>user,refresh:async()=>{try{const u=await API.auth.me();paintIdentity(u);return u;}catch{paintIdentity(null);return null;}}});
  // Restore the shared marketplace session from the backend's HttpOnly refresh cookie.
  (async()=>{try{const u=await API.auth.ensureSession();paintIdentity(await API.auth.me());document.dispatchEvent(new CustomEvent('flowva:identity-ready',{detail:{user:u}}));}catch{paintIdentity(null);}})();
})();