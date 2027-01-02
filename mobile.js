/* =====================================================================
   FlowvaEditor — mobile.js        (load AFTER editor.js)
   Adds phone/tablet behaviour:
     1. bottom-nav + slide-up sheets (open / close / swipe down)
     2. moves secondary top-bar controls into a ⋯ menu on small screens
     3. two-finger pinch-zoom + pan on the canvas
     4. bigger touch handles on selected objects
   It only talks to editor.js through window.FlowvaEditor.
   ===================================================================== */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const body = document.body;
  const icons = () => window.lucide && lucide.createIcons();
  const FE = () => window.FlowvaEditor || {};
  // Keep identical to the query in responsive.css.
  const MQ = window.matchMedia('(max-width:1023px), (max-height:520px) and (pointer:coarse)');
  const COARSE = window.matchMedia('(pointer:coarse)');

  /* 1. Bottom navigation and sheets. */
  let open = null;
  let leftPanel = 'templates';
  let fitTimer = 0;
  let fitFrame = 0;
  let viewportObserver = null;

  // True while the user is typing (canvas text or any form field). The on-screen keyboard
  // shrinks the visual viewport; re-fitting then rescales/moves the whole design under the
  // user's finger, so the layout must stay put until typing ends.
  function isTyping() {
    const c = FE().canvas, a = c && c.getActiveObject && c.getActiveObject();
    if (a && a.isEditing) return true;
    const el = document.activeElement;
    if (!el) return false;
    if (el.tagName === 'TEXTAREA' || el.isContentEditable) return true;
    // File pickers, sliders and buttons keep focus after use but are not typing; counting them
    // used to block every re-fit (e.g. after opening a .flowva file) and left the design shifted.
    return el.tagName === 'INPUT' && !/^(file|button|submit|reset|checkbox|radio|range|color|image)$/i.test(el.type || 'text');
  }

  function scheduleFit() {
    clearTimeout(fitTimer);
    cancelAnimationFrame(fitFrame);
    fitTimer = setTimeout(() => {
      fitFrame = requestAnimationFrame(() => {
        if (isTyping()) return;
        const f = FE();
        // Only an automatic (fitted) view is re-fitted. If the user zoomed/panned, keep their
        // zoom and scroll exactly; just re-measure so touches still land correctly.
        if (f.isFitted && !f.isFitted()) { if (f.canvas) f.canvas.calcOffset(); return; }
        if (f.fitZoom) f.fitZoom();
      });
    }, 120);
  }

  function syncNav() {
    $$('#rail .rail-btn').forEach(b => {
      const on = (open === 'left' && b.dataset.panel === leftPanel) ||
        (open === 'props' && b.dataset.sheet === 'props') ||
        (open === 'tl' && b.dataset.sheet === 'tl');
      b.classList.toggle('on', on);
    });
  }

  function setSheet(name) {
    open = name;
    ['left', 'props', 'tl'].forEach(n => body.classList.toggle('sheet-' + n, n === name));
    body.classList.toggle('sheet-open', !!name);
    const target = name === 'left' ? $('#flyout') : name === 'props' ? $('#props') : name === 'tl' ? $('#timeline') : null;
    ['#flyout','#props','#timeline'].forEach(selector => $(selector)?.style.removeProperty('--sheet-h'));
    if (target) target.dataset.sheetState = 'half';
    syncNav();
    scheduleFit();
  }

  function addBar(el) {
    if (!el || el.querySelector(':scope > .sheet-bar')) return;
    const bar = document.createElement('div');
    bar.className = 'sheet-bar';
    bar.innerHTML = '<span class="sheet-grip"></span><button class="sheet-close" aria-label="Close panel"><i data-lucide="x"></i></button>';
    el.insertBefore(bar, el.firstChild);
    bar.querySelector('.sheet-close').onclick = () => setSheet(null);
    let y0 = null;
    bar.addEventListener('pointerdown', e => {
      if (e.target.closest('.sheet-close')) return;
      y0 = e.clientY;
      bar.setPointerCapture(e.pointerId);
    });
    bar.addEventListener('pointermove', e => {
      if (y0 === null) return;
      const delta = e.clientY - y0;
      if (delta < -60) {
        el.style.setProperty('--sheet-h','82dvh');
        el.dataset.sheetState = 'full';
        y0 = null;
      } else if (delta > 60) {
        if (el.dataset.sheetState === 'full') {
          el.style.setProperty('--sheet-h','clamp(250px,44vh,440px)');
          el.dataset.sheetState = 'half';
        } else {
          y0 = null;
          setSheet(null);
        }
        y0 = null;
      }
    });
    ['pointerup', 'pointercancel'].forEach(ev => bar.addEventListener(ev, () => { y0 = null; }));
  }

  ['#flyout', '#props', '#timeline'].forEach(s => addBar($(s)));

  const rail = $('#rail');
  function navBtn(sheet, icon, label) {
    const b = document.createElement('button');
    b.className = 'rail-btn';
    b.dataset.sheet = sheet;
    b.innerHTML = `<i data-lucide="${icon}"></i><span>${label}</span>`;
    rail.appendChild(b);
    return b;
  }
  const btnEdit = navBtn('props', 'sliders-horizontal', 'Edit');
  const btnTimeline = navBtn('tl', 'film', 'Timeline');

  // Mobile canvas shortcuts use the existing editor panels; they do not create a second editor.
  const workspace = $('#workspace');
  const toolStrip = document.createElement('nav');
  toolStrip.id = 'mobileToolStrip';
  toolStrip.setAttribute('aria-label','Canvas tools');
  toolStrip.innerHTML = [
    ['Select','mouse-pointer','select'],['Text','type','text'],['Draw','pencil','elements'],
    ['Shapes','shapes','elements'],['Image','image','uploads'],['Video','film','uploads'],
    ['Audio','audio-lines','uploads'],['More','ellipsis','more']
  ].map(([label,icon,action]) => '<button type="button" data-mobile-tool="'+action+'" aria-label="'+label+'"><i data-lucide="'+icon+'"></i><span>'+label+'</span></button>').join('');
  workspace?.appendChild(toolStrip);
  toolStrip.addEventListener('click', event => {
    const button = event.target.closest('[data-mobile-tool]');
    if (!button) return;
    const action = button.dataset.mobileTool;
    if (action === 'select') { setSheet(null); FE().canvas?.calcOffset?.(); FE().canvas?.requestRenderAll?.(); return; }
    if (action === 'more') { moreBtn.click(); return; }
    if (action === 'text' || action === 'elements' || action === 'uploads') {
      const panel = rail.querySelector('[data-panel="'+action+'"]');
      if (panel) panel.click();
    }
  });

  // App navigation is separate from the editor's contextual tool/panel controls.
  const appNav = document.createElement('nav');
  appNav.id = 'mobileAppNav';
  appNav.setAttribute('aria-label','Flowva navigation');
  appNav.innerHTML = '<button type="button" data-app-nav="templates"><i data-lucide="layout-template"></i><span>Templates</span></button><button type="button" data-app-nav="text"><i data-lucide="type"></i><span>Text</span></button><button type="button" data-app-nav="shapes"><i data-lucide="shapes"></i><span>Shapes</span></button><button type="button" data-app-nav="uploads"><i data-lucide="cloud-upload"></i><span>Uploads</span></button><button type="button" data-app-nav="layers"><i data-lucide="layers"></i><span>Layers</span></button><button type="button" data-app-nav="apps"><i data-lucide="grid-2x2"></i><span>Apps</span></button><button type="button" data-app-nav="delva" class="delva-nav"><i data-lucide="sparkles"></i><span>DELVA</span></button>';
  document.body.appendChild(appNav);
  appNav.addEventListener('click', event => {
    const button = event.target.closest('[data-app-nav]');
    if (!button) return;
    const action = button.dataset.appNav;
    if (action === 'templates' || action === 'text' || action === 'uploads') rail.querySelector('[data-panel="'+action+'"]')?.click();
    if (action === 'shapes') rail.querySelector('[data-panel="elements"]')?.click();
    if (action === 'layers') { btnEdit.click(); setTimeout(() => $('#props [data-tab="layers"]')?.click(), 30); }
    if (action === 'apps') $('#flowvaAppsRail')?.click();
    if (action === 'delva') $('#flowvaDelvaRail')?.click();
  });

  function syncTimelineNav() {
    const enabled = body.classList.contains('timeline-enabled');
    btnTimeline.hidden = !enabled;
    if (!enabled && open === 'tl') setSheet(null);
  }
  syncTimelineNav();
  const timelineClassObserver = new MutationObserver(syncTimelineNav);
  timelineClassObserver.observe(body, { attributes: true, attributeFilter: ['class'] });

  rail.addEventListener('click', e => {
    if (!MQ.matches) return;
    const b = e.target.closest('.rail-btn');
    if (!b) return;
    if (b.dataset.panel) {
      if (open === 'left' && leftPanel === b.dataset.panel) setSheet(null);
      else {
        leftPanel = b.dataset.panel;
        setSheet('left');
      }
    } else if (b.dataset.sheet) {
      setSheet(open === b.dataset.sheet ? null : b.dataset.sheet);
    }
  });

  /* Letterhead tools sheet (editor.js) shares the bottom of the screen with the nav sheets: only one is open at a time,
     and the canvas is re-fitted whenever it opens or closes so the page is never hidden behind it. */
  const letterSheet = $('#letterSheet');
  if (letterSheet) {
    document.addEventListener('click', e => {
      if (MQ.matches && e.target.closest('[data-lh="sheet"], [data-lh="open-tools"]')) setSheet(null);
    }, true);
    rail.addEventListener('click', e => {
      if (MQ.matches && e.target.closest('.rail-btn')) letterSheet.hidden = true;
    }, true);
    new MutationObserver(() => { scheduleFit(); }).observe(letterSheet, { attributes: true, attributeFilter: ['hidden'] });
  }

  $('#flyout')?.addEventListener('click', e => {
    if (!MQ.matches || open !== 'left') return;
    if (e.target.closest('.tile, .tpl, .text-add')) setTimeout(() => setSheet(null), 120);
  });

  /* 2. Compact top bar and overflow menu. */
  const topbar = $('#topbar');
  const moreBtn = document.createElement('button');
  moreBtn.id = 'moreBtn';
  moreBtn.className = 'icon-btn';
  moreBtn.title = 'More';
  moreBtn.setAttribute('aria-label', 'More');
  moreBtn.innerHTML = '<i data-lucide="menu"></i>';
  topbar.insertBefore(moreBtn, $('.dropdown', topbar));

  const more = document.createElement('div');
  more.id = 'moreMenu';
  more.innerHTML = '<div id="mmName"></div><div id="mmSize"></div><div class="mm-zoom" id="mmZoom"></div><div class="mm-files" id="mmFiles"></div><div class="mm-panels"><button type="button" data-mm-panel="layers">Layers</button><button type="button" data-mm-panel="props">Properties</button><button type="button" data-mm-panel="tl">Timeline</button></div>';
  document.body.appendChild(more);

  // Each moved element has a comment placeholder so desktop order is restored exactly.
  const moves = [
    ['#sizeSelect', '#mmSize'],
    ['#btnZoomOut', '#mmZoom'], ['#zoomLabel', '#mmZoom'], ['#btnZoomIn', '#mmZoom'], ['#btnFit', '#mmZoom'],
    ['#btnNew', '#mmFiles', 'New design'], ['#btnOpenProject', '#mmFiles', 'Open project'], ['#btnCloudSave', '#mmFiles', 'Save to Flowva'], ['#btnPublishTemplate', '#mmFiles', 'Sell as Template'], ['#btnDownloadProject', '#mmFiles', 'Download project']
  ].map(([sel, target, label]) => {
    const el = $(sel);
    if (!el || !el.parentNode) return null;
    const ph = document.createComment(sel);
    el.parentNode.insertBefore(ph, el);
    if (label) el.dataset.label = label;
    return { el, ph, target };
  }).filter(Boolean);

  function layout() {
    moves.forEach(({ el, ph, target }) => {
      const destination = $(target);
      if (!destination) return;
      // Undo and Redo are not in `moves`: they always stay in the top bar on every screen size.
      if (MQ.matches) destination.appendChild(el);
      else if (ph.parentNode) ph.parentNode.insertBefore(el, ph.nextSibling);
    });
  }

  moreBtn.onclick = e => {
    e.stopPropagation();
    $('#exportMenu')?.classList.remove('open');
    more.classList.toggle('open');
  };
  document.addEventListener('click', e => {
    if (!e.target.closest('#moreMenu, #moreBtn')) more.classList.remove('open');
  });
  more.addEventListener('click', e => {
    if (e.target.closest('.mm-files button')) more.classList.remove('open');
  });
  more.addEventListener('click', e => {
    const action = e.target.closest('[data-mm-panel]');
    if (!action) return;
    more.classList.remove('open');
    if (action.dataset.mmPanel === 'layers' || action.dataset.mmPanel === 'props') {
      btnEdit.click();
      setTimeout(() => {
        const tab = $('#props [data-tab="'+action.dataset.mmPanel+'"]');
        tab?.click();
      }, 30);
    } else if (action.dataset.mmPanel === 'tl') btnTimeline.click();
  });
  $('#sizeSelect')?.addEventListener('change', () => more.classList.remove('open'));
  $('#exportBtn')?.addEventListener('click', () => more.classList.remove('open'));

  function onBreakpoint() {
    syncTimelineNav();
    layout();
    if (!MQ.matches) {
      setSheet(null);
      more.classList.remove('open');
    }
    icons();
    scheduleFit();
  }
  MQ.addEventListener ? MQ.addEventListener('change', onBreakpoint) : MQ.addListener(onBreakpoint);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && letterSheet && !letterSheet.hidden) letterSheet.hidden = true;
    else if (e.key === 'Escape' && (open || more.classList.contains('open'))) {
      setSheet(null);
      more.classList.remove('open');
    }
  });

  /* 2b. Keep Fabric's pointer mapping in sync with where the canvas really is.
     Fabric caches the canvas' position on the page and only refreshes it on zoom or window
     resize. Any other movement (scrolling/panning the workspace, returning from another
     app or tab, the browser toolbar showing/hiding) leaves that cache stale, so every touch
     lands in the wrong place: drag-selection boxes and handles appear away from the finger
     and objects get dragged unexpectedly. */
  function syncOffset() {
    const c = FE().canvas;
    if (c && c.calcOffset) c.calcOffset();
  }

  /* 3. Pinch zoom and two-finger pan. */
  const sc = $('#stageScroll');
  const stage = $('#stage');
  let pz = null;
  const dist = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  const mid = (a, b) => ({ x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 });

  sc.addEventListener('touchstart', e => {
    if (e.touches.length !== 2) return;
    const f = FE();
    if (!f.setZoom || !f.getZoom) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      const c = f.canvas;
      // The first finger may already have started dragging/resizing an object. Put it back
      // exactly where it was, otherwise every pinch that starts on an object nudges it.
      const t = c._currentTransform;
      if (t && t.target && t.original) { t.target.set(t.original); t.target.setCoords(); }
      c._currentTransform = null;
      c._groupSelector = null;
      c.renderTop && c.renderTop();
    } catch { /* Fabric internals vary by version. */ }
    const [a, b] = e.touches;
    pz = { d: dist(a, b), z: f.getZoom(), m: mid(a, b) };
  }, { capture: true, passive: false });

  sc.addEventListener('touchmove', e => {
    if (!pz || e.touches.length < 2) return;
    e.preventDefault();
    e.stopPropagation();
    const f = FE();
    const [a, b] = e.touches;
    const m = mid(a, b);
    const oldZ = f.getZoom();
    const r = stage.getBoundingClientRect();
    const cx = (pz.m.x - r.left) / oldZ;
    const cy = (pz.m.y - r.top) / oldZ;
    f.setZoom(pz.z * dist(a, b) / pz.d);
    const nz = f.getZoom();
    const r2 = stage.getBoundingClientRect();
    sc.scrollLeft += (r2.left + cx * nz) - m.x;
    sc.scrollTop += (r2.top + cy * nz) - m.y;
    syncOffset();            // setZoom measured the canvas BEFORE this scroll; measure again
    pz.m = m;
  }, { capture: true, passive: false });

  ['touchend', 'touchcancel'].forEach(ev => window.addEventListener(ev, e => {
    if (e.touches.length < 2) pz = null;
  }));

  /* 3b. Release stuck touch gestures.
     Fabric 5 ignores `touchcancel`. When the browser takes over a touch (scroll, palm,
     system gesture) Fabric never sees the finger lift, so its drag-selection rectangle
     (blue lines) and selection handles (rings) stay painted and the top layer is never
     cleared. Reset Fabric's gesture state whenever no finger is left on the screen. */
  function releaseCanvasGesture() {
    const c = FE().canvas;
    if (!c || !(c._groupSelector || c._currentTransform || c.mainTouchId != null)) return;
    c._groupSelector = null;
    c._currentTransform = null;
    c.mainTouchId = null;
    try { c._resetTransformEventData && c._resetTransformEventData(); } catch { /* version differences */ }
    // Detach the document listeners Fabric added on touchstart and restore its mousedown binding.
    try {
      document.removeEventListener('touchend', c._onTouchEnd);
      document.removeEventListener('touchmove', c._onMouseMove);
      const prefix = c._getEventPrefix ? c._getEventPrefix() : 'mouse';
      c.upperCanvasEl.addEventListener(prefix + 'down', c._onMouseDown);
    } catch { /* ignore */ }
    try { c.contextTopDirty = true; c.clearContext(c.contextTop); } catch { /* ignore */ }
    c.requestRenderAll();
  }
  // A new first finger means the previous gesture is over. If Fabric still thinks one is
  // running (its end event was lost), reset it BEFORE Fabric handles this touch; otherwise
  // the leftover drag keeps moving the selected object and smears handles across the canvas.
  window.addEventListener('touchstart', e => {
    if (e.touches.length === 1 && e.target === (FE().canvas || {}).upperCanvasEl) releaseCanvasGesture();
  }, { capture: true, passive: true });
  window.addEventListener('touchcancel', e => { if (!e.touches.length) releaseCanvasGesture(); }, { capture: true, passive: true });
  window.addEventListener('touchend', e => {
    // Fabric's own touchend handler runs first; anything still set afterwards is stuck.
    if (!e.touches.length) setTimeout(releaseCanvasGesture, 0);
  }, { passive: true });
  window.addEventListener('pointercancel', () => setTimeout(releaseCanvasGesture, 0), { passive: true });
  window.addEventListener('blur', releaseCanvasGesture);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseCanvasGesture(); });

  // Re-measure on every kind of movement, and always right before a touch/click is handled.
  sc.addEventListener('scroll', syncOffset, { passive: true });
  window.addEventListener('scroll', syncOffset, { passive: true, capture: true });
  window.addEventListener('resize', syncOffset, { passive: true });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncOffset, { passive: true });
    window.visualViewport.addEventListener('scroll', syncOffset, { passive: true });
  }
  ['touchstart', 'mousedown', 'pointerdown'].forEach(ev => window.addEventListener(ev, e => {
    const c = FE().canvas;
    if (c && e.target === c.upperCanvasEl) c.calcOffset();
  }, { capture: true, passive: true }));

  /* 3c. Leaving the app/tab and coming back.
     Remember the view (zoom + scroll) when the page is hidden. On return, clear any
     half-finished gesture, re-measure the canvas, and put the view back as it was; if the
     screen size changed meanwhile (toolbars, rotation) fit the design to the new size. */
  let savedView = null;
  const VIEW_KEY = 'flowva_view_v1';
  function rememberView() {
    const f = FE();
    if (!f.getZoom || !f.canvas) return;
    // Don't overwrite a good snapshot with one taken after the page already started hiding/resizing.
    if (savedView && savedView.at && Date.now() - savedView.at < 1500) return;
    savedView = { z: f.getZoom(), l: sc.scrollLeft, t: sc.scrollTop, w: sc.clientWidth, h: sc.clientHeight,
      fitted: f.isFitted ? f.isFitted() : false, cw: f.canvas.getWidth(), ch: f.canvas.getHeight(), at: Date.now() };
    // Also survives the browser discarding the tab while you are in another app.
    try { sessionStorage.setItem(VIEW_KEY, JSON.stringify(savedView)); } catch { /* storage unavailable */ }
  }
  function applyView(v) {
    const f = FE();
    if (!v || !f.setZoom) return;
    if (v.fitted) { f.fitZoom && f.fitZoom(); }
    else { f.setZoom(v.z); sc.scrollLeft = v.l; sc.scrollTop = v.t; }
    syncOffset();
    if (f.canvas) f.canvas.requestRenderAll();
  }
  // After the browser reloads the page (tab was discarded), put the same view back once the
  // recovered project is on screen, as long as it is the same design size.
  let pendingView = null;
  try { pendingView = JSON.parse(sessionStorage.getItem(VIEW_KEY) || 'null'); } catch { pendingView = null; }
  setTimeout(() => { pendingView = null; }, 20000);
  window.addEventListener('flowva:project-opened', () => {
    const v = pendingView, c = FE().canvas; pendingView = null;
    if (v && c && v.cw === c.getWidth() && v.ch === c.getHeight()) setTimeout(() => applyView(v), 150);
  });
  function restoreView() {
    releaseCanvasGesture();
    const f = FE(), c = f.canvas;
    syncOffset();
    const v = savedView; savedView = null;
    if (c) { try { c.contextTopDirty = true; c.clearContext(c.contextTop); } catch { /* ignore */ } c.requestRenderAll(); }
    if (!v || isTyping()) return;
    // Let the browser finish resizing for toolbars/keyboard, then put the view back exactly as
    // it was (same zoom, same scroll). Only a view that was auto-fitted is fitted again.
    // Applied twice because mobile browsers keep adjusting their toolbars for a moment.
    setTimeout(() => applyView(v), 250);
    setTimeout(() => applyView(v), 800);
  }
  document.addEventListener('visibilitychange', () => { document.hidden ? rememberView() : restoreView(); });
  window.addEventListener('pagehide', rememberView);
  window.addEventListener('pageshow', e => { if (e.persisted) restoreView(); });

  /* 4. Refit whenever the actual canvas viewport changes size. */
  function bindCanvas(c) {
    const mark = () => btnEdit.classList.toggle('has-sel', !!c.getActiveObject());
    ['selection:created', 'selection:updated', 'selection:cleared'].forEach(ev => c.on(ev, mark));
    c.on('after:render', () => {
      if (!COARSE.matches) return;
      const z = (parseFloat(stage.style.width) / c.getWidth()) || 1;
      fabric.Object.prototype.touchCornerSize = Math.min(120, 44 / z);
      fabric.Object.prototype.cornerSize = Math.min(70, Math.max(14, 20 / z));
    });

    // CSS sheets, browser chrome and orientation changes can resize the workspace
    // without a useful window.resize event. Observe the real scroll viewport.
    if ('ResizeObserver' in window) {
      viewportObserver = new ResizeObserver(() => scheduleFit());
      viewportObserver.observe(sc);
      viewportObserver.observe($('#workspace'));
    }
  }

  const wait = setInterval(() => {
    if (FE().canvas) {
      clearInterval(wait);
      bindCanvas(FE().canvas);
      layout();
      icons();
      scheduleFit();
    }
  }, 100);
  setTimeout(() => clearInterval(wait), 15000);

  // Mobile browser chrome / safe-area changes are exposed by VisualViewport.
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', scheduleFit, { passive: true });
  }
  window.addEventListener('orientationchange', () => setTimeout(scheduleFit, 180), { passive: true });

  // Catch up with any layout change that happened while a field/keyboard held the re-fit back.
  document.addEventListener('focusout', () => setTimeout(scheduleFit, 350), { passive: true });

  /* Start. */
  layout();
  icons();
  syncNav();
  scheduleFit();
  if (!window.FlowvaEditor) console.info('[mobile.js] waiting for FlowvaEditor…');
})();