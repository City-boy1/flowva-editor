/* FlowvaEditor preview surface: renders the current canvas without editor handles. */
(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const topbar = $('#topbar');
  const canvas = $('#c');
  if (!topbar || !canvas || $('#flowvaPreview')) return;
  const trigger = document.createElement('button');
  trigger.type = 'button'; trigger.id = 'flowvaPreviewOpen'; trigger.className = 'flowva-preview-open';
  trigger.innerHTML = '<i data-lucide="monitor-play"></i><span>Preview</span>';
  trigger.setAttribute('aria-label','Preview design');
  const exportButton = $('#exportBtn');
  if (exportButton) topbar.insertBefore(trigger, exportButton); else topbar.append(trigger);
  const modal = document.createElement('section');
  modal.id = 'flowvaPreview'; modal.className = 'flowva-preview'; modal.hidden = true;
  modal.innerHTML = '<header class="flowva-preview-head"><b>Preview</b><div class="flowva-preview-controls"><button type="button" data-preview-device="desktop" class="active">Desktop</button><button type="button" data-preview-device="tv">TV</button><button type="button" data-preview-device="phone">Phone</button><button type="button" data-preview-device="print">Print</button></div><button type="button" class="flowva-preview-close" aria-label="Close preview"><i data-lucide="x"></i></button></header><main class="flowva-preview-stage"><div class="flowva-preview-frame"><img alt="Design preview"></div></main><footer class="flowva-preview-foot"><span class="flowva-preview-dimensions"></span><button type="button" class="flowva-preview-export">Export</button></footer>';
  document.body.append(modal);
  const img = modal.querySelector('img'), frame = modal.querySelector('.flowva-preview-frame');
  function refresh(){
    try { img.src = canvas.toDataURL('image/png'); } catch { img.removeAttribute('src'); }
    modal.querySelector('.flowva-preview-dimensions').textContent = canvas.width+' × '+canvas.height+' px';
  }
  function open(){refresh();modal.hidden=false;document.body.classList.add('flowva-preview-open');window.lucide?.createIcons?.();}
  function close(){modal.hidden=true;document.body.classList.remove('flowva-preview-open');}
  trigger.addEventListener('click',open);
  modal.querySelector('.flowva-preview-close').addEventListener('click',close);
  modal.addEventListener('click',e=>{if(e.target===modal)close()});
  modal.querySelectorAll('[data-preview-device]').forEach(b=>b.addEventListener('click',()=>{
    modal.querySelectorAll('[data-preview-device]').forEach(x=>x.classList.toggle('active',x===b));
    frame.dataset.device=b.dataset.previewDevice;
  }));
  modal.querySelector('.flowva-preview-export').addEventListener('click',()=>$('#exportBtn')?.click());
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!modal.hidden)close()});
})();
