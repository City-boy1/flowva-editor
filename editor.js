/* =====================================================================
   FlowvaEditor — editor.js
   One file, 12 sections. Read the numbered headings to find things.
   Engine: Fabric.js 5 (canvas) · Lottie-web · ag-psd · jsPDF · SortableJS
   ===================================================================== */
(() => {
'use strict';

/* Fabric 5.3.0 uses the invalid value 'alphabetical'; map it to the valid 'alphabetic'
   (silences the console warning, text rendering is unchanged) */
(() => {
  const d = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'textBaseline');
  if (!d || !d.set) return;
  Object.defineProperty(CanvasRenderingContext2D.prototype, 'textBaseline', {
    configurable: true, enumerable: d.enumerable, get: d.get,
    set(v) { d.set.call(this, v === 'alphabetical' ? 'alphabetic' : v); },
  });
})();

/* ---------------------------------------------------------------
   1. CONFIG — the only place you need to edit for deployment
---------------------------------------------------------------- */
const CONFIG = {
  // Exact origin of the marketplace site that embeds/opens this editor (from config.js).
  // Empty = standalone: no cross-window messages are sent or accepted.
  MARKETPLACE_ORIGIN: (window.FLOWVA_CONFIG && window.FLOWVA_CONFIG.MARKETPLACE_ORIGIN) || '',
  BACKEND_ENABLED: !!(window.FLOWVA_CONFIG && window.FLOWVA_CONFIG.BACKEND_ENABLED),

  AUTOSAVE_MS: 5000,       // auto-save every 5 seconds
  MAX_HISTORY: 40,         // undo steps
  ANIM_SECONDS: 0.6,       // length of the in/out animation
  FONTS: ['Inter','Lato','Open Sans','Cabin','Comfortaa','Comic Neue','EB Garamond','Didot','Lobster','Lobster Two','Amiri','DejaVu Sans','DejaVu Serif','DejaVu Sans Mono','Liberation Sans','Liberation Serif','Liberation Mono','Roboto Slab','GFS Neohellenic','Andika','Charis SIL','Gentium','GFS Artemisia','URW Bookman','URW Gothic','Nimbus Sans Narrow','Chancery'],
  SIZES: [
    ['Instagram Post · 1080×1080', 1080, 1080],
    ['Instagram Story · 1080×1920', 1080, 1920],
    ['Flyer A4 · 2480×3508', 2480, 3508],
    ['Poster Portrait · 1080×1350', 1080, 1350],
    ['YouTube Thumbnail · 1280×720', 1280, 720],
    ['Full HD Video · 1920×1080', 1920, 1080],
    ['Facebook Cover · 1640×624', 1640, 624],
    ['LinkedIn Post · 1200×627', 1200, 627],
  ],
};

const COLORS = { purple: '#6C5CE7', dark: '#2D3436', light: '#F8F9FA' };
const BLANK_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
// Custom properties we add to every object (saved in JSON, used by timeline/layers)
const PROPS = ['fvCredit','fvId','fvName','fvType','fvStart','fvEnd','fvAnim','fvLocked','fvFontData','fvShadowPreset',
               'fvBusinessCardSide','fvLayerVisible','fvOriginalImageWidth','fvOriginalImageHeight','fvCropScaleX','fvCropScaleY','fvCropAppliedScaleX','fvCropAppliedScaleY','fvImageMask','fvImageAdjustments','fvTextEffectPreset','fvTextEffectOriginalFill','fvTextEffectOriginalStroke','fvTextEffectOriginalStrokeWidth','fvTextEffectOriginalShadow','fvIsCanvasBackground','fvFramePlaceholder','fvFrameMask','fvFrameWidth','fvFrameHeight','fvPhotoFrameGroup','fvPhotoFrameKind','fvDuotone','fvFlyerBlock','fvPosterBlock','fvPosterLayeredSubject','fvPosterSubjectPlaceholder','fvQrConfig','fvQrVector','fvQrModuleCount','fvInvitationField',
               'lockMovementX','lockMovementY','lockRotation','lockScalingX','lockScalingY','hasControls'];

const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const round = (n, d = 0) => { const m = 10 ** d; return Math.round(n * m) / m; };
const uid = () => 'o' + Math.random().toString(36).slice(2, 9);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icons = () => window.lucide && lucide.createIcons();

function toast(msg, type = 'info') {
  const isError = type === 'error';
  Toastify({
    text: msg, duration: isError ? 0 : 3200, close: true, gravity: 'bottom', position: 'center',
    stopOnFocus: true,
    style: { background: isError ? '#d63031' : '#00b894', color: '#fff',
             borderRadius: '10px', fontFamily: 'Inter, sans-serif', fontSize: '13px',
             maxWidth: 'min(560px, calc(100vw - 28px))', width: 'max-content', whiteSpace: 'normal', overflowWrap: 'anywhere', padding: '10px 14px', lineHeight: '1.45' },
  }).showToast();
}
function showBusy(msg, pct) {
  $('#busy').classList.add('show'); $('#busyMsg').textContent = msg;
  $('#busyBar').style.width = (pct ?? 0) + '%';
}
const hideBusy = () => $('#busy').classList.remove('show');

/* ---------------------------------------------------------------
   2. STATE + CANVAS (the engine)
---------------------------------------------------------------- */
const S = {
  zoom: 1, dirty: false, restoring: false, clipboard: null,
  embedded: window.parent !== window || !!window.opener || new URLSearchParams(location.search).has('embed'),
  sourceUrl: new URLSearchParams(location.search).get('file_url'),
  brand: JSON.parse(localStorage.getItem('flowva_brand') || 'null') || { colors: [COLORS.purple, COLORS.dark, COLORS.light, '#fdcb6e', '#00b894'], logos: [] },
  uploads: [],
};
let activeBusinessCardSide = 'front';
let activeInvitationSide = 'front';
let qrDialogReturnFocus = null;
let exportStudioReturnFocus = null;
let invitationEventData = { type: 'Wedding', title: '', host: '', names: '', date: '', time: '', venue: '', address: '', dressCode: '', additional: '', rsvpEnabled: false, rsvpUrl: '' };
let editorReadyForEdits = false;
let hasUserChanges = false;
const media = {};        // fvId -> { type:'video'|'lottie', el, anim }
const audioTracks = [];  // { id, name, el, start, dur, node }
const tl = { t: 0, duration: 10, playing: false, preview: false, base: new Map(), pps: 80, last: 0, raf: 0, onEnd: null };

fabric.textureSize = 4096;
fabric.Object.prototype.set({
  transparentCorners: false, cornerColor: '#ffffff', cornerStrokeColor: COLORS.purple,
  borderColor: COLORS.purple, cornerStyle: 'circle', borderScaleFactor: 2, padding: 2,
});
const canvas = new fabric.Canvas('c', {
  width: 1080, height: 1080, backgroundColor: '#ffffff',
  preserveObjectStacking: true, stopContextMenu: true, fireRightClick: true,
  // Shift/Ctrl-click adds to a multi-selection; Alt-click selects an object beneath the top one.
  selectionKey: ['shiftKey', 'ctrlKey'], altSelectionKey: 'altKey',
});
const stage = $('#stage'), scroller = $('#stageScroll');

/* Keep object selection/editing from making the browser scroll the canvas.
   Fabric's IText focuses an invisible textarea when text editing starts; the
   browser may otherwise scroll its nested workspace to reveal that textarea. */
function installNoScrollFocus(el) {
  if (!el || el.__flowvaNoScrollFocus) return;
  const nativeFocus = el.focus.bind(el);
  el.focus = (options = {}) => {
    const pageX = window.scrollX, pageY = window.scrollY;
    const stageX = scroller.scrollLeft, stageY = scroller.scrollTop;
    const result = nativeFocus({ ...options, preventScroll: true });
    // Some browsers still move an ancestor when focusing Fabric's hidden input.
    requestAnimationFrame(() => {
      if (window.scrollX !== pageX || window.scrollY !== pageY) window.scrollTo(pageX, pageY);
      if (scroller.scrollLeft !== stageX) scroller.scrollLeft = stageX;
      if (scroller.scrollTop !== stageY) scroller.scrollTop = stageY;
    });
    return result;
  };
  el.__flowvaNoScrollFocus = true;
}
[canvas.upperCanvasEl, canvas.lowerCanvasEl].forEach(installNoScrollFocus);
if (fabric.IText && fabric.IText.prototype.initHiddenTextarea) {
  const initHiddenTextarea = fabric.IText.prototype.initHiddenTextarea;
  fabric.IText.prototype.initHiddenTextarea = function (...args) {
    const result = initHiddenTextarea.apply(this, args);
    installNoScrollFocus(this.hiddenTextarea);
    return result;
  };
}
// Selection/property-panel updates must never change the user's canvas viewport.
function preserveStageViewport() {
  const pageX = window.scrollX, pageY = window.scrollY;
  const left = scroller.scrollLeft, top = scroller.scrollTop;
  requestAnimationFrame(() => {
    if (window.scrollX !== pageX || window.scrollY !== pageY) window.scrollTo(pageX, pageY);
    if (scroller.scrollLeft !== left) scroller.scrollLeft = left;
    if (scroller.scrollTop !== top) scroller.scrollTop = top;
  });
}

/* ----- zoom: the canvas keeps its real pixel size; we only scale it with CSS ----- */
function setZoom(z) {
  S.zoom = clamp(z, 0.1, 3);
  const W = canvas.getWidth(), H = canvas.getHeight();
  stage.style.width = W * S.zoom + 'px';
  stage.style.height = H * S.zoom + 'px';
  canvas.wrapperEl.style.transformOrigin = '0 0';
  canvas.wrapperEl.style.transform = `scale(${S.zoom})`;
  fabric.Object.prototype.cornerSize = clamp(11 / S.zoom, 8, 44);
  fabric.Object.prototype.borderScaleFactor = clamp(1.6 / S.zoom, 1.6, 8);
  $('#zoomLabel').textContent = Math.round(S.zoom * 100) + '%';
  canvas.calcOffset(); canvas.requestRenderAll();
}
function fitZoom() {
  const pad = window.innerWidth <= 900 ? 24 : 90;      // less empty margin on phones
  const aw = scroller.clientWidth - pad, ah = scroller.clientHeight - pad;
  setZoom(Math.min(aw / canvas.getWidth(), ah / canvas.getHeight(), 1.5));
  S.fitZoom = S.zoom;                                  // remember what "fitted" looked like
}
// True while the view is still the automatic fit (not zoomed/pinched by the user). Automatic
// re-fits on resize/return must only touch a fitted view; a view the user set stays exactly as is.
function isFitted() { return S.fitZoom == null || Math.abs(S.zoom - S.fitZoom) < 0.004; }
// True only for fields where the user is really typing (not file pickers, sliders, buttons...).
function isTypingInField(el) {
  if (!el) return false;
  if (el.tagName === 'TEXTAREA' || el.isContentEditable) return true;
  if (el.tagName !== 'INPUT') return false;
  return !/^(file|button|submit|reset|checkbox|radio|range|color|image)$/i.test(el.type || 'text');
}
function resizeCanvas(w, h) {
  canvas.setWidth(w); canvas.setHeight(h);
  canvas.getObjects().forEach(o => o.setCoords());
  fitZoom(); syncSizeSelect();
  refreshWorkspaceContextLabel();
}

/* ---------------------------------------------------------------
   3. HELPERS: naming, locking, loading fonts/images
---------------------------------------------------------------- */
function defaultName(o) {
  if (o.fvName) return o.fvName;
  if (/text/.test(o.type)) return (o.text || 'Text').slice(0, 20);
  return ({ rect: 'Rectangle', circle: 'Circle', triangle: 'Triangle', image: 'Image', group: 'Group',
            path: 'Shape', polygon: 'Shape', line: 'Line' })[o.type] || 'Layer';
}
function typeIcon(o) {
  if (o.fvType === 'video') return 'film';
  if (o.fvType === 'lottie') return 'sparkles';
  if (/text/.test(o.type)) return 'type';
  if (o.type === 'image') return 'image';
  if (o.type === 'group') return 'group';
  return 'shapes';
}
function setLock(o, lock) {
  o.set({ fvLocked: lock, lockMovementX: lock, lockMovementY: lock, lockRotation: lock,
          lockScalingX: lock, lockScalingY: lock, hasControls: !lock });
}
const customFontFaces = new Map();
const customFontData = new Map();
const removedCustomFonts = new Set();
const localFontFaces = new Map();
// Explicit local paths avoid relying on a browser's CSS font-face matching heuristics.
// Lobster is served from the bundled Lobster Two regular file: the previous
// Lobster-Regular filename contained a differently named Lobster Two face.
const LOCAL_FONT_FILES = {
  'Inter': ['Inter-Regular.woff2', 'Inter-Bold.woff2'],
  'Lato': ['Lato-Regular.woff2', 'Lato-Bold.woff2'],
  'Open Sans': ['OpenSans-Regular.woff2', 'OpenSans-Bold.woff2'],
  'Cabin': ['Cabin-Regular.woff2', 'Cabin-Bold.woff2'],
  'Comfortaa': ['Comfortaa-Regular.woff2', 'Comfortaa-Bold.woff2'],
  'Comic Neue': ['ComicNeue-Regular.woff2', 'ComicNeue-Bold.woff2'],
  'EB Garamond': ['EBGaramond-Regular.woff2', 'EBGaramond-Bold.woff2'],
  'Didot': ['Didot-Regular.woff2', 'Didot-Bold.woff2'],
  'Lobster': ['LobsterTwo-Regular.woff2'],
  'Lobster Two': ['LobsterTwo-Regular.woff2', 'LobsterTwo-Bold.woff2'],
  'Amiri': ['Amiri-Regular.woff2', 'Amiri-Bold.woff2'],
  'DejaVu Sans': ['DejaVuSans-Regular.woff2', 'DejaVuSans-Bold.woff2'],
  'DejaVu Serif': ['DejaVuSerif-Regular.woff2', 'DejaVuSerif-Bold.woff2'],
  'DejaVu Sans Mono': ['DejaVuSansMono-Regular.woff2', 'DejaVuSansMono-Bold.woff2'],
  'Liberation Sans': ['LiberationSans-Regular.woff2', 'LiberationSans-Bold.woff2'],
  'Liberation Serif': ['LiberationSerif-Regular.woff2', 'LiberationSerif-Bold.woff2'],
  'Liberation Mono': ['LiberationMono-Regular.woff2', 'LiberationMono-Bold.woff2'],
  'Roboto Slab': ['RobotoSlab-Regular.woff2', 'RobotoSlab-Bold.woff2'],
  'GFS Neohellenic': ['GFSNeohellenic-Regular.woff2', 'GFSNeohellenic-Bold.woff2'],
  'Andika': ['Andika-Regular.woff2', 'Andika-Bold.woff2'],
  'Charis SIL': ['CharisSIL-Regular.woff2', 'CharisSIL-Bold.woff2'],
  'Gentium': ['Gentium-Regular.woff2', 'Gentium-Italic.woff2'],
  'GFS Artemisia': ['GFSArtemisia-Regular.woff2', 'GFSArtemisia-Bold.woff2'],
  'URW Bookman': ['URWBookman-Light.woff2', 'URWBookman-Demi.woff2'],
  'URW Gothic': ['URWGothic-Book.woff2', 'URWGothic-Demi.woff2'],
  'Nimbus Sans Narrow': ['NimbusSansNarrow-Regular.woff2', 'NimbusSansNarrow-Bold.woff2'],
  'Chancery': ['Z003-MediumItalic.woff2'],
};
async function loadFont(f) {
  if (customFontFaces.has(f)) return true;
  if (localFontFaces.has(f)) return localFontFaces.get(f);
  const files = LOCAL_FONT_FILES[f];
  if (!files || !('fonts' in document) || typeof FontFace === 'undefined') return false;
  const loading = (async () => {
    try {
      const faces = await Promise.all(files.map(async (file, index) => {
        const url = new URL(`assets/fonts/${file}`, document.baseURI).href;
        const face = new FontFace(f, `url("${url}")`, {
          weight: index === 1 && f !== 'Gentium' ? '700' : '400',
          style: f === 'Chancery' || (f === 'Gentium' && index === 1) ? 'italic' : 'normal',
        });
        await face.load(); document.fonts.add(face); return face;
      }));
      return faces.length > 0 && faces.every(face => face.status === 'loaded');
    } catch (error) {
      console.warn(`FlowvaEditor local font load failed: ${f}`, error);
      return false;
    }
  })();
  localFontFaces.set(f, loading);
  return loading;
}
function fontDataToBytes(data) {
  const binary = atob(data), bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}
async function registerEmbeddedFont(family, data) {
  if (!family || !data || customFontData.get(family) === data) return;
  const previous = customFontFaces.get(family);
  if (previous) document.fonts.delete(previous);
  const face = new FontFace(family, fontDataToBytes(data));
  await face.load(); document.fonts.add(face); customFontFaces.set(family, face); customFontData.set(family, data);
}
async function restoreEmbeddedFonts(objects = canvas.getObjects()) {
  const pending = new Map();
  const visit = obj => {
    if (obj?.fvFontData && obj.fontFamily) pending.set(obj.fontFamily, obj.fvFontData);
    if (obj?._objects) obj._objects.forEach(visit);
  };
  objects.forEach(visit);
  await Promise.all([...pending].map(([family, data]) => registerEmbeddedFont(family, data).catch(() => {})));
}

function collectTextObjects(object, output = []) {
  if (!object) return output;
  if (/text/.test(object.type)) output.push(object);
  if (Array.isArray(object._objects)) object._objects.forEach(child => collectTextObjects(child, output));
  return output;
}
function applyFontToSelection(family, data = '') {
  const active = canvas.getActiveObject();
  if (!active) { toast('Select a text object first'); return false; }
  const roots = active.type === 'activeSelection' ? active.getObjects() : [active];
  const textTargets = [...new Set(roots.flatMap(root => collectTextObjects(root)))];
  if (!textTargets.length) { toast('Select a text object to apply a font'); return false; }
  textTargets.forEach(obj => { obj.set('fontFamily', family); obj.fvFontData = data || obj.fvFontData || ''; obj.dirty = true; obj.initDimensions?.(); });
  canvas.requestRenderAll(); commit(); renderProps();
  return true;
}
function renderCustomFontLibrary() {
  const host = $('#customFontLibrary'); if (!host) return;
  const names = [...customFontData.keys()].filter(name => !removedCustomFonts.has(name));
  host.hidden = !names.length;
  host.innerHTML = names.length ? `<strong>Your uploaded fonts</strong><div class="custom-font-list">${names.map(name => `<span class="custom-font-item"><button type="button" class="custom-font-chip" data-custom-font="${esc(name)}" style="font-family:'${esc(name)}',sans-serif">${esc(name)}</button><button type="button" class="custom-font-remove" data-remove-custom-font="${esc(name)}" aria-label="Remove ${esc(name)} from uploaded fonts" title="Remove font">×</button></span>`).join('')}</div>` : '';
}
$('#customFontLibrary')?.addEventListener('click', e => {
  const remove = e.target.closest('[data-remove-custom-font]');
  if (remove) {
    const family = remove.dataset.removeCustomFont;
    removedCustomFonts.add(family);
    customFontData.delete(family);
    const isUsed = canvas.getObjects().some(root => collectTextObjects(root).some(obj => obj.fontFamily === family && obj.fvFontData));
    if (!isUsed && customFontFaces.has(family)) { document.fonts.delete(customFontFaces.get(family)); customFontFaces.delete(family); }
    commit(); renderCustomFontLibrary(); renderProps();
    toast(isUsed ? `${family} removed from the font list. Existing text keeps its embedded font.` : `${family} removed from uploaded fonts.`, 'ok');
    return;
  }
  const button=e.target.closest('[data-custom-font]'); if(button) applyFontChoice(button.dataset.customFont);
});
const loadImg = (url) => new Promise(res => fabric.Image.fromURL(url, img => res(img), { crossOrigin: 'anonymous' }));
const canvasToBlobURL = (c) => new Promise(r => c.toBlob(b => r(URL.createObjectURL(b))));
function toHex(v) {
  if (typeof v !== 'string' || !v) return COLORS.purple;
  if (/^#[0-9a-f]{6}$/i.test(v)) return v;
  try { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = '#000'; c.fillStyle = v;
        return /^#[0-9a-f]{6}$/i.test(c.fillStyle) ? c.fillStyle : COLORS.purple; } catch { return COLORS.purple; }
}
function placeCentered(o, fitRatio = 0.8) {
  const W = canvas.getWidth(), H = canvas.getHeight();
  const w = o.width * (o.scaleX || 1), h = o.height * (o.scaleY || 1);
  const k = Math.min(1, (W * fitRatio) / w, (H * fitRatio) / h);
  o.scale((o.scaleX || 1) * k);
  canvas.add(o); o.viewportCenter ? o.viewportCenter() : o.center(); o.setCoords();
  canvas.setActiveObject(o); canvas.requestRenderAll();
}

/* new objects get id, name and timeline defaults */
canvas.on('object:added', e => {
  const o = e.target;
  if (!o.fvId) o.fvId = uid();
  if (o.fvStart == null) o.fvStart = 0;
  if (o.fvEnd == null) o.fvEnd = tl.duration;
  if (!o.fvAnim) o.fvAnim = 'none';
  if (document.body.classList.contains('business-card-active') || document.body.classList.contains('invitation-active')) {
    // A user-created duplicate or paste belongs to the side currently being edited.
    // During project restore, preserve the side tag already stored in the file.
    if (!S.restoring) o.fvBusinessCardSide = document.body.classList.contains('invitation-active') ? activeInvitationSide : activeBusinessCardSide;
    else if (!o.fvBusinessCardSide) o.fvBusinessCardSide = 'front';
    if (o.fvLayerVisible == null) o.fvLayerVisible = true;
  }
  o.fvName = defaultName(o);
  commit();
});
canvas.on('object:removed', () => commit());
canvas.on('object:modified', e => {
  // Fabric scales textboxes by changing scaleX/scaleY while the pointer is moving.
  // Normalize once, after the gesture ends; mutating width/fontSize on every
  // object:scaling frame causes cumulative jumps and jitter during resizing.
  const o = e && e.target;
  if (o && o.type === 'textbox' && (o.scaleX !== 1 || o.scaleY !== 1)) {
    const sx = o.scaleX || 1, sy = o.scaleY || 1;
    o.set({ width: Math.max(1, o.width * sx), fontSize: Math.max(1, o.fontSize * sy), scaleX: 1, scaleY: 1 });
    o.setCoords();
    canvas.requestRenderAll();
  }
  commit();
});
canvas.on('text:changed', e => {
  if (!e.target) return;
  e.target.fvName = defaultName({ ...e.target, fvName: '', type: 'textbox', text: e.target.text });
  // Generated Invitation copy is still ordinary editable Fabric text. Mirror
  // its latest text into the matching structured field while the user types.
  if (e.target.fvInvitationField) syncInvitationFieldFromCanvas(e.target);
  commit();
});
canvas.on('text:editing:entered', preserveStageViewport);
canvas.on('text:editing:exited', preserveStageViewport);

/* ---------------------------------------------------------------
   4. HISTORY (undo / redo) + AUTOSAVE
---------------------------------------------------------------- */
const hist = { stack: [], idx: -1, timer: 0 };
// Set while a text piece of a grouped block is temporarily opened for typing (see
// beginGroupTextEdit). History snapshots are skipped meanwhile so Undo never lands on the
// half-open state; one clean snapshot is committed when the block is closed again.
let groupEdit = null;

function snapshot() {
  const json = canvas.toJSON(PROPS);
  json.objects.forEach(o => { if (o.fvType === 'video' || o.fvType === 'lottie') o.src = BLANK_PNG; });
  json.size = { w: canvas.getWidth(), h: canvas.getHeight() };
  json.duration = tl.duration;
  json.flowva = {
    schemaVersion: 1,
    workspaceId: activeWorkspaceContext?.workspaceId || 'graphic-design',
    presetId: activeWorkspaceContext?.presetId || null,
    ...(activeCreatePreset?.id === 'business-card' ? { businessCardActiveSide: activeBusinessCardSide } : {}),
    ...(activeCreatePreset?.id === 'invitation' ? { invitationActiveSide: activeInvitationSide, invitationEventData: { ...invitationEventData } } : {}),
    removedCustomFonts: [...removedCustomFonts],
  };
  return json;
}
// Auto-save is intentionally silent; there is no visible status label in the editor chrome.
function setSaveStatus() {}
function commit() {
  if (S.restoring) return;
  S.dirty = true;
  if (editorReadyForEdits && !S.restoring) hasUserChanges = true;
  setSaveStatus('Unsaved changes', 'pending');
  clearTimeout(hist.timer);
  if (hist.idleHandle && 'cancelIdleCallback' in window) cancelIdleCallback(hist.idleHandle);
  hist.timer = setTimeout(() => {
    const captureHistory = () => {
      hist.idleHandle = null;
      if (groupEdit) return;
      const s = JSON.stringify(snapshot());
      if (hist.stack[hist.idx] !== s) {
        hist.stack = hist.stack.slice(0, hist.idx + 1);
        hist.stack.push(s);
        if (hist.stack.length > CONFIG.MAX_HISTORY) hist.stack.shift();
        hist.idx = hist.stack.length - 1;
        S.dirty = true;
      }
      requestAnimationFrame(refreshUI);
    };
    // Canvas serialization can be expensive for projects with many images. Run it
    // during an idle window rather than inside the debounce timer's task.
    if ('requestIdleCallback' in window) hist.idleHandle = requestIdleCallback(captureHistory, { timeout: 1000 });
    else captureHistory();
  }, 120);
}
function refreshUI() {
  $('#btnUndo').disabled = hist.idx <= 0;
  $('#btnRedo').disabled = hist.idx >= hist.stack.length - 1;
  renderLayers(); renderTimeline();
}
/* Fabric draws an image using element.naturalWidth || element.width. A <video> has no
   naturalWidth and its width attribute is 0 unless set, so Fabric would draw a 0px slice
   (invisible video). Always give a video element its real pixel size before binding it. */
function sizeVideoEl(el) {
  if (el && el.tagName === 'VIDEO' && el.videoWidth && el.videoHeight) { el.width = el.videoWidth; el.height = el.videoHeight; }
  return el;
}
/* Decode a data: URL locally. fetch(data:) is blocked by the connect-src CSP. */
function dataUrlToBlob(dataUrl) {
  const comma = dataUrl.indexOf(','); if (comma < 0) throw new Error('Could not read the exported image.');
  const mime = (dataUrl.slice(5, comma).split(';')[0] || 'application/octet-stream').trim();
  const bin = atob(dataUrl.slice(comma + 1)), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}
function restore(json, done) {
  removedCustomFonts.clear();
  (json?.flowva?.removedCustomFonts || []).forEach(name => removedCustomFonts.add(name));
  if (json?.flowva?.businessCardActiveSide === 'front' || json?.flowva?.businessCardActiveSide === 'back') activeBusinessCardSide = json.flowva.businessCardActiveSide;
  if (json?.flowva?.invitationActiveSide === 'front' || json?.flowva?.invitationActiveSide === 'back') activeInvitationSide = json.flowva.invitationActiveSide;
  if (json?.flowva?.invitationEventData && typeof json.flowva.invitationEventData === 'object') invitationEventData = { ...invitationEventData, ...json.flowva.invitationEventData };
  S.restoring = true;
  canvas.discardActiveObject();
  canvas.loadFromJSON(json, async () => {
    // Fabric may finish enlivening the placeholder image after the reviver runs.
    // Rebind only now, when the newly loaded objects are actually on the canvas.
    // Doing this immediately after loadFromJSON() targets the OLD canvas objects,
    // which silently leaves the saved BLANK_PNG in place for restored videos.
    canvas.getObjects().filter(o => (o.fvType === 'video' || o.fvType === 'lottie') && !media[o.fvId])
      .forEach(o => canvas.remove(o));
    canvas.getObjects().forEach(obj => {
      const runtime = media[obj.fvId];
      if ((obj.fvType === 'video' || obj.fvType === 'lottie') && runtime?.el) {
        sizeVideoEl(runtime.el);
        obj.setElement(runtime.el, { width: obj.width, height: obj.height });
        obj.objectCaching = false;
        obj.dirty = true;
        obj.setCoords();
      }
    });
    try {
      await restoreEmbeddedFonts();
      canvas.getObjects().forEach(root => collectTextObjects(root).forEach(textObject => {
        if (textObject.fvFontData && textObject.fontFamily) { textObject.initDimensions?.(); textObject.dirty = true; textObject.setCoords(); }
      }));
    } catch (error) { console.warn('Could not restore one or more embedded fonts:', error); }
    renderCustomFontLibrary();
    if (json.size && (json.size.w !== canvas.getWidth() || json.size.h !== canvas.getHeight())) resizeCanvas(json.size.w, json.size.h);
    if (json.duration) { tl.duration = json.duration; $('#durInput').value = json.duration; }
    S.restoring = false;
    applyBusinessCardSideVisibility();
    canvas.requestRenderAll(); refreshUI(); renderProps(); renderBusinessCardSideControls(); done && done();
  }, (o, obj) => {
    if ((obj.fvType === 'video' || obj.fvType === 'lottie') && media[obj.fvId]) {
      sizeVideoEl(media[obj.fvId].el);
      obj.setElement(media[obj.fvId].el, { width: o.width, height: o.height });
      obj.objectCaching = false;
    }
  });
  // Do not rebind here: loadFromJSON is asynchronous. The completed-load
  // callback above performs the final media-element binding.
}
function undo() { if (hist.idx > 0) { hist.idx--; restore(JSON.parse(hist.stack[hist.idx])); } }
function redo() { if (hist.idx < hist.stack.length - 1) { hist.idx++; restore(JSON.parse(hist.stack[hist.idx])); } }
function resetHistory() { hist.stack = []; hist.idx = -1; commit(); hasUserChanges = false; }

/* Snapshot that survives a page reload: embed canvas images AND the Uploads
   panel assets. Temporary blob: URLs are valid only for the current page. */
async function portableSnapshot(includeMedia = false) {
  const json = snapshot();
  const toData = blob => new Promise((resolve, reject) => {
    const fr = new FileReader(); fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(fr.error || new Error('Could not preserve an image in this project.'));
    fr.readAsDataURL(blob);
  });
  const dataUrlCache = new Map();
  const rasterizeImageSource = source => new Promise((resolve, reject) => {
    // Blob URLs are intentionally excluded from connect-src by this app's CSP,
    // so fetch(blob:) is blocked. Loading them as an image is permitted by
    // img-src and lets us embed the bytes without weakening the security policy.
    const image = new Image();
    image.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = image.naturalWidth || image.width;
        c.height = image.naturalHeight || image.height;
        if (!c.width || !c.height) throw new Error('Image has no dimensions.');
        c.getContext('2d').drawImage(image, 0, 0);
        const data = c.toDataURL('image/png');
        if (!data || data === 'data:,') throw new Error('Image could not be encoded.');
        resolve(data);
      } catch (error) { reject(error); }
    };
    image.onerror = () => reject(new Error('The image could not be loaded.'));
    image.src = source;
  });
  const sourceToDataUrl = async (source, liveObject, label = 'image') => {
    if (typeof source === 'string' && source.startsWith('data:')) return source;
    if (source && dataUrlCache.has(source)) return dataUrlCache.get(source);
    try {
      if (!source) throw new Error('The source URL is missing.');
      let data;
      if (typeof source === 'string' && source.startsWith('blob:')) {
        data = await rasterizeImageSource(source);
      } else {
        const response = await fetch(source);
        if (!response.ok) throw new Error(`Browser returned HTTP ${response.status}.`);
        data = await toData(await response.blob());
      }
      dataUrlCache.set(source, data);
      return data;
    } catch (error) {
      // Fall back to the live Fabric image element for CORS-safe local images.
      try {
        const el = liveObject?._element || liveObject?._originalElement;
        if (!el) throw error;
        const c = document.createElement('canvas');
        c.width = el.naturalWidth || el.videoWidth || el.width;
        c.height = el.naturalHeight || el.videoHeight || el.height;
        if (!c.width || !c.height) throw error;
        c.getContext('2d').drawImage(el, 0, 0);
        const data = c.toDataURL('image/png');
        if (!data || data === 'data:,') throw error;
        if (source) dataUrlCache.set(source, data);
        return data;
      } catch {
        throw new Error(`An ${label} in this design could not be embedded for saving. Re-add it and try again.`);
      }
    }
  };
  // Walk Fabric groups recursively. A flat index-only mapping misses images
  // nested inside grouped building blocks and other compound objects.
  const embedCanvasImages = async (savedObjects, liveObjects) => {
    for (let i = 0; i < (savedObjects || []).length; i++) {
      const saved = savedObjects[i], live = liveObjects?.[i];
      if (!saved || !live) continue;
      if (saved.type === 'image') {
        const source = live.getSrc?.() || live._element?.currentSrc || live._element?.src || live._originalElement?.src || saved.src;
        saved.src = await sourceToDataUrl(source, live, 'image');
      }
      if (Array.isArray(saved.objects) && typeof live.getObjects === 'function') {
        await embedCanvasImages(saved.objects, live.getObjects());
      }
    }
  };
  await embedCanvasImages(json.objects, canvas.getObjects());

  // The Uploads panel is project content too. Preserve its source files so the
  // user can reuse them after reopening, not merely the copies placed on canvas.
  json.uploads = [];
  for (const upload of (S.uploads || [])) {
    if (!upload?.url) continue;
    json.uploads.push({
      name: upload.name || 'Uploaded image',
      data: await sourceToDataUrl(upload.url, null, 'uploaded image'),
    });
  }

  json.name = $('#projectName').value;
  if (includeMedia) {
    const toDataUri = async (source, sourceBlob, label) => {
      if (sourceBlob instanceof Blob && sourceBlob.size) return await toData(sourceBlob);
      if (typeof source === 'string' && source.startsWith('data:')) return source;
      if (!source) throw new Error(`Missing ${label || 'media'} source. Re-add it and retry .flowva.`);
      try { const response = await fetch(source); if (!response.ok) throw new Error(`Browser returned HTTP ${response.status}.`); const blob = await response.blob(); if (!blob.size) throw new Error('The source file is empty.'); return await toData(blob); }
      catch (error) { throw new Error(`Could not read ${label || 'media'} (${error?.message || 'source unavailable'}). Re-add it and retry .flowva.`); }
    };
    json.media = { objects: [], audio: [] };
    const activeMediaIds = new Set(canvas.getObjects().filter(o => o.fvType === 'video' || o.fvType === 'lottie').map(o => o.fvId));
    for (const [id, item] of Object.entries(media)) {
      if (!activeMediaIds.has(id)) continue;
      if (item.type === 'video') json.media.objects.push({ id, type: 'video', name: item.name || 'Video', mime: item.mime || (item.el?.currentSrc?.match(/\.webm/i) ? 'video/webm' : 'video/mp4'), data: await toDataUri(item.src || item.el?.currentSrc || item.el?.src, item.sourceBlob, item.name || 'video') });
      else if (item.type === 'lottie') json.media.objects.push({ id, type: 'lottie', name: item.name || 'Animation', animationData: item.animationData });
    }
    for (const track of audioTracks) json.media.audio.push({ id: track.id, name: track.name, start: track.start || 0, dur: track.dur || 10, mime: track.mime || (track.el?.currentSrc?.match(/\.ogg/i) ? 'audio/ogg' : 'audio/mpeg'), data: await toDataUri(track.src || track.el?.currentSrc || track.el?.src, track.sourceBlob, track.name || 'audio') });
  }
  return json;
}

function projectMediaSaveBlocker() {
  const activeMediaObjects = canvas.getObjects().filter(o => o.fvType === 'video' || o.fvType === 'lottie');
  const videoCount = activeMediaObjects.filter(o => o.fvType === 'video' && media[o.fvId]).length;
  const lottieCount = activeMediaObjects.filter(o => o.fvType === 'lottie' && media[o.fvId]).length;
  const audioCount = audioTracks.length;
  if (!videoCount && !lottieCount && !audioCount) return '';
  const parts = [];
  if (videoCount) parts.push(`${videoCount} video${videoCount === 1 ? '' : 's'}`);
  if (audioCount) parts.push(`${audioCount} audio track${audioCount === 1 ? '' : 's'}`);
  if (lottieCount) parts.push(`${lottieCount} Lottie animation${lottieCount === 1 ? '' : 's'}`);
  return `This design has ${parts.join(', ')}. Use Download .flowva to keep its media editable; browser Save cannot store these tracks.`;
}
let warnedAutosave = false;
let autosaving = false;
// Manual Save and Auto-save intentionally share this exact persistence path.
// The only optional difference is whether a visual thumbnail is refreshed.
async function persistBrowserProject(payload, refreshThumbnail = false) {
  if (!window.FlowvaProjectEngine?.saveProject || !window.FlowvaProjectEngine?.createProject) {
    throw new Error('Local project storage is unavailable in this browser.');
  }
  if (!workspaceProjectId) {
    const record = await FlowvaProjectEngine.createProject(payload.name || 'Untitled design');
    workspaceProjectId = record.id;
    const nextUrl = new URL(location.href);
    nextUrl.searchParams.set('project_id', workspaceProjectId);
    history.replaceState({}, '', nextUrl.pathname + nextUrl.search + nextUrl.hash);
  }
  await FlowvaProjectEngine.saveProject(workspaceProjectId, payload, refreshThumbnail ? makeThumbnail() : undefined);
  return workspaceProjectId;
}
async function autosave() {
  if (!S.dirty || autosaving) return;
  const mediaWarning = projectMediaSaveBlocker();
  if (mediaWarning) {
    setSaveStatus('Download .flowva to save media', 'warning');
    if (!warnedAutosave) { warnedAutosave = true; toast('This design includes video or audio. Download .flowva to preserve those tracks.', 'error'); }
    return;
  }
  autosaving = true;
  const revision = hist.idx;
  const projectName = $('#projectName').value;
  setSaveStatus('Saving…', 'saving');
  try {
    const snapshotData = await portableSnapshot();
    let saved = false;
    let recoveryError = null;
    if (window.FlowvaProjectEngine?.saveRecovery) {
      try { await FlowvaProjectEngine.saveRecovery(snapshotData); saved = true; }
      catch (error) { recoveryError = error; console.warn('IndexedDB recovery save failed; trying browser storage:', error); }
    }
    // localStorage holds only ~5 MB and designs with embedded images exceed that, so it is just a
    // fallback for when IndexedDB failed. Writing a huge copy every 5 seconds only produced
    // QuotaExceededError and wasted time on the main thread.
    if (!saved) {
      try { localStorage.setItem('flowva_autosave_v1', JSON.stringify(snapshotData)); saved = true; }
      catch (error) { console.warn('Local browser recovery save failed:', error); }
    } else {
      // Drop any old, now-stale fallback copy so it can never be restored over newer work.
      try { localStorage.removeItem('flowva_autosave_v1'); } catch { /* ignore */ }
    }
    // Save to the same Projects record and with the same serializer as manual Save.
    try { await persistBrowserProject(snapshotData, true); saved = true; }
    catch (error) { console.warn('Project record auto-save failed:', error); throw error; }
    if (!saved) throw recoveryError || new Error('Browser storage is unavailable or full.');
    if (hist.idx === revision && $('#projectName').value === projectName) {
      S.dirty = false;
      hasUserChanges = false;
      setSaveStatus('Saved in this browser', 'saved');
    } else setSaveStatus('New changes pending', 'pending');
    warnedAutosave = false;
  } catch (error) {
    setSaveStatus('Auto-save failed', 'error');
    if (!warnedAutosave) { warnedAutosave = true; toast('Auto-save failed. Check browser storage or download a .flowva backup.', 'error'); }
    console.warn('FlowvaEditor autosave failed:', error);
  } finally { autosaving = false; }
}
setInterval(autosave, CONFIG.AUTOSAVE_MS);
// Save opportunistically when the tab is backgrounded. The periodic save is the
// primary path; unload events cannot reliably await IndexedDB work.
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && S.dirty) autosave(); });
// If the user leaves before the background save completes (or storage failed),
// let the browser show its native leave-page confirmation.
window.addEventListener('beforeunload', event => {
  if (!S.dirty || !hasUserChanges) return;
  event.preventDefault();
  event.returnValue = '';
});

async function saveWorkingProject() {
  const mediaWarning = projectMediaSaveBlocker();
  if (mediaWarning) { toast(mediaWarning, 'error'); return; }
  try {
    const payload = await portableSnapshot();
    await persistBrowserProject(payload, true);
    if (window.FlowvaProjectEngine?.saveRecovery) { try { await FlowvaProjectEngine.saveRecovery(payload); } catch (recoveryError) { console.warn('Recovery copy could not be updated:', recoveryError); } }
    S.dirty = false;
    setSaveStatus('Saved in this browser', 'saved');
    toast('Saved to Projects on this device.', 'ok');
  } catch (error) { toast(error.message || 'Could not save this project.', 'error'); }
}

async function saveProjectFile() {
  try {
    const snapshot = await portableSnapshot(true);
    const packaged = window.FlowvaProjectEngine ? await window.FlowvaProjectEngine.packageProject(snapshot) : snapshot;
    download(new Blob([JSON.stringify(packaged)], { type: 'application/vnd.flowva.project+json' }), safeName() + '.flowva');
    // The downloaded .flowva file is the portable source of truth for media-heavy
    // work. Do not duplicate potentially huge media into IndexedDB Projects.
    S.dirty = false;
    setSaveStatus('Project downloaded', 'saved');
    toast('.flowva downloaded. Keep the file to reopen and continue editing.', 'ok');
  } catch (error) { toast(error.message || 'Could not create project file.', 'error'); }
}
function makeThumbnail() {
  // Must never touch the selection: this runs from auto-save every few seconds, and
  // deselecting here used to kick the user out of text editing mid-typing (the text box
  // then ended up empty and unselectable). toDataURL() renders only the artwork, never the
  // selection handles, so there is nothing to hide.
  try {
    return canvas.toDataURL({ format: 'jpeg', quality: 0.72, multiplier: Math.min(1, 480 / Math.max(canvas.getWidth(), canvas.getHeight())) });
  } catch { return ''; }
}
let workspaceProjectId = new URLSearchParams(location.search).get('project_id');
async function saveToWorkspace() {
  const mediaWarning = projectMediaSaveBlocker();
  if (mediaWarning) { toast(mediaWarning, 'error'); return; }
  if (!window.FlowvaAPI) return toast('Workspace API is unavailable', 'error');
  try {
    const payload = await portableSnapshot();
    const data = { title: $('#projectName').value || 'Untitled design', payload, thumbnail: makeThumbnail() };
    const result = workspaceProjectId
      ? await FlowvaAPI.projects.update(workspaceProjectId, data)
      : await FlowvaAPI.projects.create(data);
    workspaceProjectId = result.data.id;
    if (window.FlowvaProjectEngine?.saveRecovery) await FlowvaProjectEngine.saveRecovery(payload);
    S.dirty = false;
    setSaveStatus('Saved to workspace', 'saved');
    toast('Saved to your Flowva workspace', 'ok');
  } catch (e) { toast(e.message || 'Workspace save failed', 'error'); }
}

async function openProject(json) {
  if (!json || !Array.isArray(json.objects)) return toast('That is not a Flowva project file', 'error');
  const expiredImageRefs = json.objects.some(o => o?.type === 'image' && typeof o.src === 'string' && o.src.startsWith('blob:'));
  endPreview();
  try {
    await hydrateProjectMedia(json);
    // Rebuild the Uploads panel from the embedded project assets. Older projects
    // without an uploads manifest simply open with an empty Uploads panel.
    (S.uploads || []).forEach(item => { if (item?.url?.startsWith('blob:')) { try { URL.revokeObjectURL(item.url); } catch {} } });
    S.uploads = [];
    for (const item of (json.uploads || [])) {
      if (!item?.data || !item.data.startsWith('data:')) continue;
      const comma = item.data.indexOf(',');
      if (comma < 0) continue;
      const mime = (item.data.slice(5, comma).split(';')[0] || 'image/png').trim();
      const binary = atob(item.data.slice(comma + 1));
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
      imageObjectUrls.add(url);
      S.uploads.push({ name: item.name || 'Uploaded image', url });
    }
    renderUploads();
    if (json?.flowva?.businessCardActiveSide === 'front' || json?.flowva?.businessCardActiveSide === 'back') activeBusinessCardSide = json.flowva.businessCardActiveSide;
    else activeBusinessCardSide = 'front';
    if (json?.flowva?.invitationActiveSide === 'front' || json?.flowva?.invitationActiveSide === 'back') activeInvitationSide = json.flowva.invitationActiveSide;
    else activeInvitationSide = 'front';
    applyProjectWorkspaceContext(json);
    restore(json, () => {
      if (json.name) $('#projectName').value = json.name;
      applyWorkspaceContext(activeWorkspaceContext.workspaceId, activeWorkspaceContext.presetId);
      fitZoom(); resetHistory();
      window.dispatchEvent(new CustomEvent('flowva:project-opened'));
      if (expiredImageRefs) toast('This older project contains expired temporary image links. Re-add those images from your device or Asset Library, then Save to preserve them.', 'error');
      else toast('Project opened with its editable media sources.', 'ok');
    });
  } catch (error) { toast(error.message || 'Could not restore this project media.', 'error'); }
}
async function hydrateProjectMedia(project) {
  const manifest = project.media;
  const loadedMedia = {}, loadedAudio = [], stagedUrls = [];
  const makeObjectUrl = async data => {
    // Decode data: URLs locally. fetch(data:) is blocked by the app's intentional
    // connect-src policy and is unnecessary for data already inside the .flowva file.
    if (typeof data !== 'string' || !data.startsWith('data:')) throw new Error('An embedded media source is invalid.');
    const comma = data.indexOf(','); if (comma < 0) throw new Error('An embedded media source is malformed.');
    const header = data.slice(5, comma), body = data.slice(comma + 1), isBase64 = /;base64(?:;|$)/i.test(header);
    const mime = (header.split(';')[0] || 'application/octet-stream').trim();
    try {
      let parts;
      if (isBase64) {
        // Decode in small slices and yield between them so large media files do not
        // monopolise the main thread. Chunk size is divisible by four for base64.
        parts = []; const chunkSize = 4 * 256 * 1024;
        for (let offset = 0; offset < body.length; offset += chunkSize) {
          const binary = atob(body.slice(offset, Math.min(offset + chunkSize, body.length)));
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
          parts.push(bytes);
          if (offset + chunkSize < body.length) await new Promise(resolve => setTimeout(resolve, 0));
        }
      } else parts = [new TextEncoder().encode(decodeURIComponent(body))];
      const blob = new Blob(parts, { type: mime });
      if (!blob.size) throw new Error('An embedded media source is empty.');
      return { url: URL.createObjectURL(blob), blob };
    } catch (error) {
      if (error?.message === 'An embedded media source is empty.') throw error;
      throw new Error('Could not decode an embedded media source.');
    }
  };
  try {
    for (const item of (manifest?.objects || [])) {
      if (!item?.id || !item.type) throw new Error('This project has an invalid media entry.');
      if (item.type === 'video') {
        if (!item.data) throw new Error(`The video source for ${item.name || 'a video'} is missing.`);
        const embedded = await makeObjectUrl(item.data), url = embedded.url, v = document.createElement('video'); stagedUrls.push(url);
        v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto';
        const ready = new Promise((resolve, reject) => { v.onloadeddata = resolve; v.onerror = () => reject(new Error(`Could not decode ${item.name || 'a video'} in this browser.`)); });
        v.src = url; v.load(); await ready;
        // Prime a real decoded frame before Fabric binds the element to its image object.
        try { if (v.duration > 0) { v.currentTime = Math.min(0.04, v.duration / 2); await new Promise(resolve => { v.onseeked = resolve; setTimeout(resolve, 350); }); } } catch {}
        v.pause(); v.onseeked = null; sizeVideoEl(v);
        loadedMedia[item.id] = { type: 'video', el: v, src: url, sourceBlob: embedded.blob, name: item.name, mime: item.mime };
      } else if (item.type === 'lottie') {
        if (!item.animationData) throw new Error(`The animation data for ${item.name || 'a Lottie animation'} is missing.`);
        const data = JSON.parse(JSON.stringify(item.animationData)), c = document.createElement('canvas'); c.width = data.w || 500; c.height = data.h || 500;
        const anim = lottie.loadAnimation({ renderer: 'canvas', loop: true, autoplay: true, animationData: JSON.parse(JSON.stringify(data)), rendererSettings: { context: c.getContext('2d'), clearCanvas: true } });
        loadedMedia[item.id] = { type: 'lottie', el: c, anim, animationData: data, name: item.name };
      }
    }
    for (const item of (manifest?.audio || [])) {
      if (!item?.id || !item.data) throw new Error('This project contains an audio track with a missing source file.');
      const embedded = await makeObjectUrl(item.data), url = embedded.url, el = new Audio(); stagedUrls.push(url); el.preload = 'auto';
      const ready = new Promise((resolve, reject) => { el.onloadedmetadata = resolve; el.onerror = () => reject(new Error(`Could not decode ${item.name || 'an audio track'} in this browser.`)); });
      el.src = url; el.load(); await ready;
      loadedAudio.push({ id: item.id, name: item.name || 'Audio', el, src: url, sourceBlob: embedded.blob, mime: item.mime, start: Number(item.start) || 0, dur: Number(item.dur) || el.duration || 10, node: null });
    }
  } catch (error) {
    Object.values(loadedMedia).forEach(m => { try { m.el?.pause?.(); m.anim?.destroy?.(); if (m.src?.startsWith('blob:')) URL.revokeObjectURL(m.src); } catch {} });
    loadedAudio.forEach(a => { try { a.el?.pause?.(); } catch {} });
    stagedUrls.forEach(url => { try { URL.revokeObjectURL(url); } catch {} });
    throw error;
  }
  // Replace the current runtime media only after every source in the new project loaded.
  Object.values(media).forEach(m => { try { m.el?.pause?.(); m.anim?.destroy?.(); if (m.src?.startsWith('blob:')) URL.revokeObjectURL(m.src); } catch {} });
  for (const key of Object.keys(media)) delete media[key];
  Object.assign(media, loadedMedia);
  audioTracks.splice(0).forEach(a => { try { a.el?.pause?.(); if (a.src?.startsWith('blob:')) URL.revokeObjectURL(a.src); } catch {} });
  audioTracks.push(...loadedAudio);
  if (Object.values(media).some(m => m.type === 'lottie')) startRenderLoop();
  renderTimeline();
}

/* ---------------------------------------------------------------
   5. LEFT PANELS: templates, shapes, text, uploads, brand kit
---------------------------------------------------------------- */
/* --- rail switching --- */
$$('.rail-btn').forEach(b => b.onclick = () => {
  $$('.rail-btn').forEach(x => x.classList.toggle('active', x === b));
  $$('#flyout .panel').forEach(p => p.classList.toggle('active', p.dataset.panel === b.dataset.panel));
  if (b.dataset.panel === 'uploads') renderEditorAssetLibrary();
});
async function renderEditorAssetLibrary() {
  const host = $('#editorAssetLibrary'); if (!host || !window.FlowvaProjectEngine) return;
  try {
    const items = await FlowvaProjectEngine.listAssets();
    if (!items.length) { host.innerHTML = '<p class="hint">Your browser Asset Library is empty. Add files from the workspace homepage or upload them above.</p>'; return; }
    host.innerHTML = items.slice(0, 30).map(a => {
      const type = a.type || '', icon = type.startsWith('image/') ? 'image' : type.startsWith('video/') ? 'film' : type.startsWith('audio/') ? 'audio-lines' : 'file';
      const supported = type.startsWith('image/') || type.startsWith('video/') || type.startsWith('audio/') || /\.(json|lottie)$/i.test(a.name || '');
      return `<div class="editor-asset-row"><i data-lucide="${icon}"></i><span title="${esc(a.name)}">${esc(a.name)}</span>${supported ? `<button class="mini-action" data-editor-asset="${esc(a.id)}">Add</button>` : '<small>Stored</small>'}</div>`;
    }).join('') + (items.length > 30 ? '<p class="hint">Showing 30 assets. Manage the full library from the workspace homepage.</p>' : '');
    icons();
  } catch (error) { host.innerHTML = `<p class="hint">Could not load Asset Library: ${esc(error.message)}</p>`; }
}
$('#editorAssetLibrary')?.addEventListener('click', async e => {
  const button = e.target.closest('[data-editor-asset]'); if (!button) return;
  button.disabled = true;
  try {
    const asset = await FlowvaProjectEngine.getAsset(button.dataset.editorAsset);
    if (!asset?.blob) throw new Error('This asset is no longer available in browser storage.');
    await handleFile(new File([asset.blob], asset.name, { type: asset.type || asset.blob.type }));
  } catch (error) { toast(error.message || 'Could not add this asset.', 'error'); }
  finally { button.disabled = false; }
});


/* --- shapes --- */
const starPoints = (n, R, r) => Array.from({ length: n * 2 }, (_, i) => {
  const a = (Math.PI / n) * i - Math.PI / 2, d = i % 2 ? r : R; return { x: R + Math.cos(a) * d, y: R + Math.sin(a) * d }; });
const polygonPoints = (sides, width = 360, height = 320, rotation = -Math.PI / 2) =>
  Array.from({ length: sides }, (_, i) => ({ x: width / 2 + Math.cos(rotation + Math.PI * 2 * i / sides) * width / 2,
    y: height / 2 + Math.sin(rotation + Math.PI * 2 * i / sides) * height / 2 }));
const SHAPES = {
  'Rectangle': ['square', () => new fabric.Rect({ width: 420, height: 300, fill: COLORS.purple })],
  'Rounded rectangle': ['rectangle-horizontal', () => new fabric.Rect({ width: 420, height: 300, rx: 42, ry: 42, fill: COLORS.purple })],
  'Square': ['square', () => new fabric.Rect({ width: 320, height: 320, fill: COLORS.purple })],
  'Circle': ['circle', () => new fabric.Circle({ radius: 180, fill: COLORS.purple })],
  'Ellipse': ['circle', () => new fabric.Ellipse({ rx: 220, ry: 135, fill: COLORS.purple })],
  'Triangle': ['triangle', () => new fabric.Triangle({ width: 360, height: 320, fill: COLORS.purple })],
  'Diamond': ['diamond', () => new fabric.Polygon(polygonPoints(4, 340, 340, 0), { fill: COLORS.purple })],
  'Pentagon': ['pentagon', () => new fabric.Polygon(polygonPoints(5), { fill: COLORS.purple })],
  'Hexagon': ['hexagon', () => new fabric.Polygon(polygonPoints(6), { fill: COLORS.purple })],
  'Octagon': ['octagon', () => new fabric.Polygon(polygonPoints(8), { fill: COLORS.purple })],
  'Star': ['star', () => new fabric.Polygon(starPoints(5, 200, 85), { fill: '#fdcb6e' })],
  'Burst': ['sparkles', () => new fabric.Polygon(starPoints(12, 210, 145), { fill: '#fdcb6e' })],
  'Parallelogram': ['slash', () => new fabric.Polygon([{x:75,y:0},{x:360,y:0},{x:285,y:300},{x:0,y:300}], { fill: COLORS.purple })],
  'Trapezoid': ['trapezoid', () => new fabric.Polygon([{x:80,y:0},{x:280,y:0},{x:360,y:300},{x:0,y:300}], { fill: COLORS.purple })],
  'Arrow': ['arrow-right', () => new fabric.Polygon([{x:0,y:90},{x:220,y:90},{x:220,y:0},{x:360,y:150},{x:220,y:300},{x:220,y:210},{x:0,y:210}], { fill: COLORS.dark })],
  'Plus': ['plus', () => new fabric.Polygon([{x:120,y:0},{x:240,y:0},{x:240,y:120},{x:360,y:120},{x:360,y:240},{x:240,y:240},{x:240,y:360},{x:120,y:360},{x:120,y:240},{x:0,y:240},{x:0,y:120},{x:120,y:120}], { fill: COLORS.purple })],
  'Heart': ['heart', () => new fabric.Path('M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z', { fill: '#ff4d8d', scaleX: 14, scaleY: 14 })],
  'Line': ['minus', () => new fabric.Line([0, 0, 420, 0], { stroke: COLORS.dark, strokeWidth: 10, strokeLineCap: 'round' })],
};
$('#shapeGrid').innerHTML = Object.entries(SHAPES).map(([n, [ic]]) => { const iconMarkup = n === 'Trapezoid' ? '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M7 4h10l5 16H2L7 4Z"/></svg>' : `<i data-lucide="${ic}"></i>`; return `<button class="tile" data-shape="${esc(n)}" title="${esc(n)}" aria-label="Add ${esc(n)}">${iconMarkup}</button>`; }).join('');
$('#shapeGrid').onclick = e => { const b = e.target.closest('[data-shape]'); if (b) { endPreview(); $$('#shapeGrid [data-shape]').forEach(x => x.classList.toggle('selected', x === b)); const o = SHAPES[b.dataset.shape][1](); o.fvName = b.dataset.shape; placeCentered(o, 0.5); } };

/* --- gradient backgrounds --- */
const GRADS = [['#6C5CE7', '#a29bfe'], ['#fd79a8', '#fdcb6e'], ['#00cec9', '#6C5CE7'], ['#2D3436', '#6C5CE7'], ['#ff7675', '#fab1a0'], ['#0984e3', '#74b9ff']];
const gradient = (w, h, c1, c2) => new fabric.Gradient({ type: 'linear', coords: { x1: 0, y1: 0, x2: w, y2: h }, colorStops: [{ offset: 0, color: c1 }, { offset: 1, color: c2 }] });
$('#gradGrid').innerHTML = GRADS.map((g, i) => `<button class="tile" data-grad="${i}" style="background:linear-gradient(135deg,${g[0]},${g[1]})"></button>`).join('');
function setFlyerCanvasGradient(fill, name = 'Gradient background') {
  // Keep one dedicated gradient layer at the very back. New artwork is always
  // added above it, and repeated gradient clicks replace rather than stack.
  canvas.getObjects().filter(o => o.fvIsCanvasBackground).forEach(o => canvas.remove(o));
  const bg = new fabric.Rect({
    left: 0, top: 0, width: canvas.getWidth(), height: canvas.getHeight(), fill,
    selectable: true, evented: true, objectCaching: false,
    fvName: name, fvIsCanvasBackground: true,
  });
  canvas.add(bg); canvas.sendToBack(bg); canvas.setActiveObject(bg);
  canvas.requestRenderAll(); commit(); renderLayers(); renderProps();
}
$('#gradGrid').onclick = e => {
  const b = e.target.closest('[data-grad]'); if (!b) return; endPreview();
  const [c1, c2] = GRADS[b.dataset.grad], W = canvas.getWidth(), H = canvas.getHeight();
  setFlyerCanvasGradient(gradient(W, H, c1, c2));
};

/* --- custom gradient studio: editable 2–5 stop linear/radial fills --- */
const gradientStopsEl = $('#gradientStops');
let customGradientStops = [
  { color: '#6C5CE7', offset: 0 },
  { color: '#A29BFE', offset: 50 },
  { color: '#00CEC9', offset: 100 },
];
function gradientPreviewCSS() {
  const stops = customGradientStops.slice().sort((a, b) => a.offset - b.offset)
    .map(s => `${s.color} ${s.offset}%`).join(', ');
  return `${$('#customGradientType').value === 'radial' ? 'radial-gradient(circle' : `linear-gradient(${$('#customGradientAngle').value}deg`}, ${stops})`;
}
function renderGradientStops() {
  gradientStopsEl.innerHTML = customGradientStops.map((stop, i) => `
    <div class="gradient-stop" data-stop-index="${i}">
      <label class="gradient-stop-color" title="Stop ${i + 1} colour">
        <input type="color" data-stop-color="${i}" value="${stop.color}" aria-label="Gradient stop ${i + 1} colour">
      </label>
      <label class="gradient-stop-position"><span>Position</span>
        <input type="range" data-stop-offset="${i}" min="0" max="100" value="${stop.offset}" aria-label="Stop ${i + 1} position">
        <output>${stop.offset}%</output>
      </label>
      <button type="button" class="icon-btn gradient-stop-remove" data-remove-stop="${i}" title="Remove stop" aria-label="Remove gradient stop" ${customGradientStops.length <= 2 ? 'disabled' : ''}>×</button>
    </div>`).join('');
  updateGradientPreview();
}
function updateGradientPreview() {
  const angle = $('#customGradientAngle').value;
  $('#gradientAngleValue').textContent = `${angle}°`;
  $('#gradientAngleWrap').hidden = $('#customGradientType').value === 'radial';
  $('#customGradientPreview').style.background = gradientPreviewCSS();
}
function createCustomFabricGradient(width, height) {
  const type = $('#customGradientType').value;
  const angle = Number($('#customGradientAngle').value) * Math.PI / 180;
  const radius = Math.sqrt(width * width + height * height) / 2;
  const cx = width / 2, cy = height / 2;
  const coords = type === 'radial'
    ? { x1: cx, y1: cy, r1: 0, x2: cx, y2: cy, r2: radius }
    : { x1: cx - Math.cos(angle) * radius, y1: cy - Math.sin(angle) * radius,
        x2: cx + Math.cos(angle) * radius, y2: cy + Math.sin(angle) * radius };
  return new fabric.Gradient({
    type, coords,
    colorStops: customGradientStops.slice().sort((a, b) => a.offset - b.offset)
      .map(stop => ({ offset: stop.offset / 100, color: stop.color }))
  });
}
function applyCustomGradient(toCanvas) {
  endPreview();
  const target = canvas.getActiveObject();
  if (!toCanvas && !target) { toast('Select an object to apply the gradient', 'error'); return; }
  if (toCanvas) {
    const W = canvas.getWidth(), H = canvas.getHeight();
    setFlyerCanvasGradient(createCustomFabricGradient(W, H), 'Custom gradient background');
  } else {
    const targets = target.type === 'activeSelection' ? target.getObjects() : [target];
    targets.forEach(obj => {
      const w = Math.max(1, obj.width || obj.getScaledWidth() || 1);
      const h = Math.max(1, obj.height || obj.getScaledHeight() || 1);
      obj.set('fill', createCustomFabricGradient(w, h));
      obj.dirty = true;
    });
    canvas.requestRenderAll();
  }
  canvas.requestRenderAll(); commit(); renderProps(); renderLayers();
  toast(toCanvas ? 'Gradient background added' : 'Gradient applied');
}
gradientStopsEl.addEventListener('input', e => {
  const colorIndex = e.target.dataset.stopColor;
  const offsetIndex = e.target.dataset.stopOffset;
  if (colorIndex !== undefined) customGradientStops[Number(colorIndex)].color = e.target.value;
  if (offsetIndex !== undefined) {
    const i = Number(offsetIndex), value = Number(e.target.value);
    customGradientStops[i].offset = value;
    const output = e.target.closest('.gradient-stop-position')?.querySelector('output');
    if (output) output.textContent = `${value}%`;
  }
  updateGradientPreview();
});
gradientStopsEl.addEventListener('click', e => {
  const b = e.target.closest('[data-remove-stop]');
  if (!b || customGradientStops.length <= 2) return;
  customGradientStops.splice(Number(b.dataset.removeStop), 1); renderGradientStops();
});
$('#addGradientStop').onclick = () => {
  if (customGradientStops.length >= 5) { toast('A gradient can have up to 5 stops'); return; }
  const sorted = customGradientStops.slice().sort((a, b) => a.offset - b.offset);
  const left = sorted[sorted.length - 2], right = sorted[sorted.length - 1];
  customGradientStops.push({ color: '#FFFFFF', offset: Math.round((left.offset + right.offset) / 2) });
  renderGradientStops();
};
$('#resetGradientStops').onclick = () => {
  customGradientStops = [{ color: '#6C5CE7', offset: 0 }, { color: '#A29BFE', offset: 50 }, { color: '#00CEC9', offset: 100 }];
  $('#customGradientType').value = 'linear'; $('#customGradientAngle').value = 135; renderGradientStops();
};
$('#randomGradient').onclick = () => {
  const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
  const count = rand(2, 5), baseHue = rand(0, 359);
  const hueToHex = (h, sat, light) => {
    const s = sat / 100, l = light / 100, k = n => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const channel = n => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))));
    return `#${[channel(0), channel(8), channel(4)].map(v => v.toString(16).padStart(2, '0')).join('')}`;
  };
  customGradientStops = Array.from({ length: count }, (_, i) => {
    const hue = (baseHue + Math.round(i * rand(22, 58)) + rand(-12, 12) + 360) % 360;
    const sat = rand(58, 88), light = rand(46, 68);
    return { color: hueToHex(hue, sat, light), offset: Math.round(i * 100 / (count - 1)) };
  });
  $('#customGradientType').value = Math.random() < 0.28 ? 'radial' : 'linear';
  $('#customGradientAngle').value = rand(0, 360);
  renderGradientStops();
};
$('#customGradientType').onchange = updateGradientPreview;
$('#customGradientAngle').oninput = updateGradientPreview;
$('#applyGradientToSelection').onclick = () => applyCustomGradient(false);
$('#applyGradientToCanvas').onclick = () => applyCustomGradient(true);
renderGradientStops();

/* --- One shared vector icon library: style is selected once, icons are not duplicated. --- */
const ICONS=['phone','email','location','instagram','linkedin','facebook','whatsapp','tiktok','youtube','pinterest','telegram','discord','spotify','xSocial','globe','calendar','clock','ticket','music','camera','image','video','shopping','truck','coffee','cake','pizza','gift','tag','car','plane','bus','hotel','home','building','map','user','users','briefcase','wallet','card','award','trophy','shield','leaf','flower','headphones','microphone','play','download','link','sparkles','zap','palette','book','graduationCap','stethoscope','dumbbell','paw','baby','sun','moon','cloud','check','arrow','search','settings','wrench','star','qr'];
function renderDesignIconGrid(filter=''){
  const host=$('#iconGrid');if(!host||!window.FLOWVA_ICON_ART_READY)return;
  const mode=$('#designIconStyle')?.value||'line',accent=$('#designIconColor')?.value||'#6C5CE7';
  host.innerHTML=ICONS.filter(name=>name.includes(filter.trim().toLowerCase())).map(name=>`<button class="flyer-decor-tile" type="button" data-icon="${name}" title="Add ${name}"><span class="design-icon-preview">${flyerIconSvg(name,mode,accent)}</span><span>${name.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./,c=>c.toUpperCase())}</span></button>`).join('')||'<p class="hint">No matching icons.</p>';
}
$('#iconGrid')?.addEventListener('click',async e=>{
  const b=e.target.closest('[data-icon]');if(!b)return;
  try{await addFlyerVectorIcon(b.dataset.icon,$('#designIconStyle')?.value||'line');}
  catch(err){console.error(err);toast('Could not add that icon.','error');}
});
$('#designIconSearch')?.addEventListener('input',e=>renderDesignIconGrid(e.target.value));
$('#designIconStyle')?.addEventListener('change',()=>renderDesignIconGrid($('#designIconSearch')?.value||''));
$('#designIconColor')?.addEventListener('input',()=>renderDesignIconGrid($('#designIconSearch')?.value||''));
/* --- emoji stickers --- */
$('#emojiGrid').innerHTML = ['🔥','✨','🎉','💥','❤️','👍','⭐','🛍️','🎁','📣','🏆','💯'].map(x => `<button class="tile sticker" data-emoji="${x}">${x}</button>`).join('');
$('#emojiGrid').onclick = e => { const b = e.target.closest('[data-emoji]'); if (!b) return; endPreview();
  const t = new fabric.Textbox(b.dataset.emoji, { fontSize: 200, width: 300, textAlign: 'center', fvName: 'Sticker' }); placeCentered(t, 0.5); };

/* --- Flyer-specific starter blocks. Shared design tools below work in every preset. --- */
function addFlyerComponent(kind) {
  if (activeCreatePreset?.id !== 'flyer') return toast('These starter blocks are available in the Flyer preset.');
  const W=canvas.getWidth(), H=canvas.getHeight(), s=Math.min(W/1080,H/1350);
  const x=W*.08, width=W*.84, made=[];
  const px=n=>Math.max(1,n*s);
  const rect=(left,top,w,h,fill,rx=18,stroke=null)=>new fabric.Rect({left,top,width:w,height:h,rx:px(rx),ry:px(rx),fill,stroke,strokeWidth:stroke?px(2):0,objectCaching:false});
  const text=(value,left,top,w,size,fill='#202033',weight='normal',align='left',extra={})=>new fabric.Textbox(value,{left,top,width:w,fontFamily:'Inter',fontSize:px(size),fill,fontWeight:weight,textAlign:align,lineHeight:1.08,splitByGrapheme:false,objectCaching:false,...extra});
  const add=(...objects)=>made.push(...objects);
  const purple='#6C5CE7', ink='#211D35', muted='#596579', white='#FFFFFF';
  const cardY=H*.22, cardH=H*.27;
  switch(kind){
    case 'headline':
      add(rect(x,H*.13,width,H*.23,ink,24),
        rect(x+px(28),H*.155,px(10),H*.18,'#FF5C8A',5),
        text('YOUR BIG MOMENT',x+px(58),H*.16,width-px(90),24,'#D9D2FF','bold'),
        text('Make it\nunforgettable',x+px(58),H*.195,width-px(90),68,white,'bold'),
        text('A clear, confident line that tells people what matters.',x+px(58),H*.30,width-px(90),24,'#F2F0FA'));
      break;
    case 'event':
      add(rect(x,cardY,width,cardH,'#FFFFFF',22,'#E2E0EA'),rect(x,cardY,px(14),cardH,purple,7),
        text('SAVE THE DATE',x+px(34),cardY+px(24),width-px(68),22,purple,'bold'),
        text('EVENT NAME',x+px(34),cardY+px(62),width-px(68),54,ink,'bold'),
        text('SAT 20 JUNE   ·   10 AM – 4 PM',x+px(34),cardY+px(132),width-px(68),25,ink,'bold'),
        text('VENUE NAME · CITY / LOCATION',x+px(34),cardY+px(178),width-px(68),22,muted),
        rect(x+px(34),cardY+cardH-px(62),width-px(68),px(42),purple,12),
        text('REGISTER / GET TICKETS',x+px(34),cardY+cardH-px(54),width-px(68),21,white,'bold','center'));
      break;
    case 'product':
      add(rect(x,cardY,width,cardH,'#F6F4FF',22,'#E4DFFF'),
        rect(x+px(24),cardY+px(24),width*.34,cardH-px(48),'#E5DFFF',16),
        text('ADD PRODUCT\nPHOTO',x+px(34),cardY+cardH*.39,width*.30,22,'#655A94','bold','center'),
        text('FEATURED',x+width*.42,cardY+px(28),width*.52,21,purple,'bold'),
        text('Product name',x+width*.42,cardY+px(68),width*.52,42,ink,'bold'),
        text('A short benefit-led description that makes the value clear.',x+width*.42,cardY+px(122),width*.52,22,muted),
        text('GHS 250',x+width*.42,cardY+cardH-px(72),width*.52,38,purple,'bold'),
        text('SHOP NOW  →',x+width*.42,cardY+cardH-px(34),width*.52,18,ink,'bold'));
      break;
    case 'sale':
      add(rect(x,H*.24,width,H*.28,'#241A3A',24),
        text('LIMITED-TIME OFFER',x+px(30),H*.265,width-px(60),22,'#FFD6E6','bold'),
        text('UP TO',x+px(30),H*.315,width-px(60),30,white,'bold'),
        text('50% OFF',x+px(30),H*.35,width-px(60),88,'#FF6B9D','bold'),
        text('Selected items · While stocks last',x+px(30),H*.455,width-px(60),22,white),
        rect(x+width-px(180),H*.27,px(142),px(54),'#FFCF5C',16),
        text('SHOP NOW',x+width-px(178),H*.282,px(138),19,'#362443','bold','center'));
      break;
    case 'menu':
      add(rect(x,cardY,width,cardH,'#FFF9EF',22,'#EEDFC7'),
        text('TODAY’S SPECIAL',x+px(28),cardY+px(22),width-px(56),21,'#A15D26','bold'),
        text('Signature dish',x+px(28),cardY+px(62),width*.66,46,'#3B2A20','bold'),
        text('Freshly prepared · Made with care',x+px(28),cardY+px(120),width*.68,22,'#705D4E'),
        rect(x+px(28),cardY+cardH-px(65),width-px(56),px(2),'#E8C99D',1),
        text('GHS 85',x+px(28),cardY+cardH-px(55),width*.48,36,'#A15D26','bold'),
        text('ORDER NOW',x+width*.57,cardY+cardH-px(49),width*.35,19,'#3B2A20','bold','right'));
      break;
    case 'property':
      add(rect(x,cardY,width,cardH,'#102F3A',22),
        text('PROPERTY FOR SALE',x+px(28),cardY+px(24),width-px(56),21,'#A8E1D8','bold'),
        text('Modern 3-bedroom\nhome',x+px(28),cardY+px(60),width*.68,47,white,'bold'),
        text('LOCATION · NEIGHBOURHOOD',x+px(28),cardY+px(166),width-px(56),19,'#D7E6E7','bold'),
        text('GHS 1,250,000',x+px(28),cardY+cardH-px(66),width*.62,34,'#FFD27A','bold'),
        rect(x+width-px(178),cardY+cardH-px(58),px(148),px(38),'#D6F1EB',10),
        text('VIEW HOME',x+width-px(175),cardY+cardH-px(51),px(142),17,'#123B43','bold','center'));
      break;
    case 'service':
      add(rect(x,cardY,width,cardH,'#F0F3FF',22),
        rect(x+px(24),cardY+px(24),px(62),px(6),purple,3),
        text('PROFESSIONAL SERVICE',x+px(24),cardY+px(42),width-px(48),21,purple,'bold'),
        text('Service headline',x+px(24),cardY+px(82),width-px(48),48,ink,'bold'),
        text('Explain the result customers can expect in one concise sentence.',x+px(24),cardY+px(142),width-px(48),22,muted),
        rect(x+px(24),cardY+cardH-px(62),width-px(48),px(40),ink,12),
        text('BOOK A CONSULTATION',x+px(24),cardY+cardH-px(54),width-px(48),20,white,'bold','center'));
      break;
    case 'contact':
      add(rect(x,H*.82,width,H*.105,ink,18),
        text('CONTACT / BOOKING',x+px(24),H*.835,width-px(48),19,'#D9D2FF','bold'),
        text('+233 00 000 0000   ·   hello@yourbrand.com',x+px(24),H*.865,width-px(48),23,white,'bold'),
        text('@yourbrand   ·   yourwebsite.com',x+px(24),H*.895,width-px(48),18,'#E5E2F0'));
      break;
    default:return;
  }
  endPreview();
  made.forEach((obj,i)=>{obj.fvName=`Flyer ${kind} ${i+1}`;});
  // A starter block is a persistent Group, not a temporary ActiveSelection.
  // This keeps its pieces moving together after the user clicks elsewhere.
  const block = made.length > 1
    ? new fabric.Group(made, { subTargetCheck:true, interactive:true, objectCaching:false })
    : made[0];
  if (!block) return;
  block.fvName = `Flyer ${kind} block`; block.fvFlyerBlock = true;
  canvas.add(block); canvas.setActiveObject(block);
  canvas.requestRenderAll();commit();renderProps();renderLayers();
  toast('Starter block added. Edit its text and position on the canvas.','ok');
}
$('#designToolkit')?.addEventListener('click', e => {
  const button = e.target.closest('[data-flyer-component]');
  if (button) addFlyerComponent(button.dataset.flyerComponent);
});

/* --- Invitation event details and local QR objects. No RSVP collection service is provided. --- */
const invitationFieldIds = {
  type: 'invitationEventType', title: 'invitationEventTitle', host: 'invitationEventHost', names: 'invitationEventNames',
  date: 'invitationEventDate', time: 'invitationEventTime', venue: 'invitationEventVenue', address: 'invitationEventAddress',
  dressCode: 'invitationEventDress', additional: 'invitationEventAdditional', rsvpEnabled: 'invitationRsvpEnabled', rsvpUrl: 'invitationRsvpUrl'
};
function syncInvitationForm() {
  Object.entries(invitationFieldIds).forEach(([key, id]) => {
    const node = $('#' + id); if (!node) return;
    if (document.activeElement === node) return;
    if (node.type === 'checkbox') node.checked = !!invitationEventData[key];
    else node.value = invitationEventData[key] || '';
  });
  const enabled = !!invitationEventData.rsvpEnabled;
  const url = $('#invitationRsvpUrl'); if (url) url.disabled = !enabled;
}
function syncInvitationFieldFromCanvas(obj) {
  const key = obj?.fvInvitationField;
  if (!key || !Object.prototype.hasOwnProperty.call(invitationFieldIds, key)) return;
  let value = String(obj.text ?? '');
  if (key === 'dressCode') value = value.replace(/^DRESS\s+CODE\s*[·•:-]\s*/i, '');
  invitationEventData[key] = value;
  const field = $('#' + invitationFieldIds[key]);
  if (field && document.activeElement !== field) field.value = value;
}
function readInvitationForm() {
  Object.entries(invitationFieldIds).forEach(([key, id]) => {
    const node = $('#' + id); if (!node) return;
    invitationEventData[key] = node.type === 'checkbox' ? node.checked : node.value.trim();
  });
  const url = $('#invitationRsvpUrl'); if (url) url.disabled = !invitationEventData.rsvpEnabled;
  commit();
  return invitationEventData;
}
Object.values(invitationFieldIds).forEach(id => {
  const node = $('#' + id); if (!node) return;
  node.addEventListener('input', () => {
    if (node.type === 'checkbox') return;
    readInvitationForm();
  });
  node.addEventListener('change', readInvitationForm);
});
syncInvitationForm();
function invitationTheme(type) {
  const themes = {
    Wedding: { ink:'#30263B', muted:'#817486', accent:'#B77B83', soft:'#FBF2F0', paper:'#FFFCF9', line:'#E9D9D8', font:'Georgia' },
    Birthday: { ink:'#33264D', muted:'#786B8D', accent:'#F06C78', soft:'#FFF0E9', paper:'#FFFBF8', line:'#F3D7CF', font:'Inter' },
    Graduation: { ink:'#182B49', muted:'#66758C', accent:'#C79A3B', soft:'#F5F0E3', paper:'#FFFEFA', line:'#E8DFC9', font:'Georgia' },
    Engagement: { ink:'#402B3B', muted:'#8B7181', accent:'#C77C9A', soft:'#F9EEF3', paper:'#FFFBFD', line:'#EEDCE5', font:'Georgia' },
    'Baby shower': { ink:'#304B4A', muted:'#728985', accent:'#D79C83', soft:'#F1F7F3', paper:'#FCFFFC', line:'#DCE9E2', font:'Georgia' },
    Anniversary: { ink:'#482B36', muted:'#8A6C73', accent:'#B58A54', soft:'#F7F0E9', paper:'#FFFCF8', line:'#EADFD3', font:'Georgia' },
    'Corporate event': { ink:'#1D3042', muted:'#647586', accent:'#398A91', soft:'#EDF5F5', paper:'#FFFFFF', line:'#D8E5E7', font:'Inter' },
    'Other event': { ink:'#302B49', muted:'#77718D', accent:'#7565C7', soft:'#F2F0FC', paper:'#FDFCFF', line:'#E2DFF2', font:'Inter' }
  };
  return themes[type] || themes['Other event'];
}
function addInvitationComposition(kind) {
  if (activeCreatePreset?.id !== 'invitation') return toast('These starter blocks are available in the Invitation preset.');
  const data = readInvitationForm();
  const W = canvas.getWidth(), H = canvas.getHeight();
  const scale = Math.min(W / 1240, H / 1754);
  const px = n => Math.max(1, n * scale);
  const theme = invitationTheme(data.type);
  const made = [];
  const left = W * .075, width = W * .85;
  const addText = (value, x, y, w, size, options={}) => {
    const obj = new fabric.Textbox(String(value), {
      left:x, top:y, width:w, fontFamily:options.font || theme.font,
      fontSize:px(size), fill:options.fill || theme.ink, fontWeight:options.weight || 'normal',
      textAlign:options.align || 'center', lineHeight:1.16, splitByGrapheme:false,
      objectCaching:false, fontStyle:options.italic ? 'italic' : 'normal',
      charSpacing:options.spacing || 0, ...options.extra
    });
    if (options.field) obj.fvInvitationField = options.field;
    made.push(obj); return obj;
  };
  const addRect = (x,y,w,h,fill,stroke=null,r=18) => made.push(new fabric.Rect({
    left:x, top:y, width:w, height:h, rx:px(r), ry:px(r), fill,
    stroke:stroke || undefined, strokeWidth:stroke ? px(2) : 0, objectCaching:false
  }));
  const addLine = (x,y,w,fill=theme.line,h=2) => made.push(new fabric.Rect({left:x,top:y,width:w,height:px(h),fill,objectCaching:false}));
  const addDot = (x,y,r,fill) => made.push(new fabric.Circle({left:x,top:y,radius:px(r),fill,objectCaching:false}));
  const blank = value => value || '';

  if (kind === 'opening') {
    const top = H * .14;
    addRect(W*.045, top-px(22), W*.91, H*.34, theme.paper, theme.line, 24);
    addDot(W*.5-px(5), top-px(4), 5, theme.accent);
    addText(data.host || 'TOGETHER WITH THEIR FAMILIES', left, top+px(26), width, 18, {fill:theme.muted,weight:'bold',spacing:90,font:'Inter',field:'host'});
    addText(data.title || 'YOU ARE INVITED', left+px(24), top+px(86), width-px(48), 25, {fill:theme.accent,weight:'bold',font:'Inter',spacing:65,field:'title'});
    addText(data.names || 'Your names here', left+px(20), top+px(145), width-px(40), 58, {font:theme.font,italic:true,field:'names'});
    addLine(W*.36, top+px(235), W*.28, theme.accent, 3);
    addText(`PLEASE JOIN US FOR ${String(data.type || 'OUR SPECIAL EVENT').toUpperCase()}`, left+px(30), top+px(270), width-px(60), 17, {fill:theme.muted,weight:'bold',font:'Inter',spacing:35});
  } else if (kind === 'details') {
    const top = H * .36, cardH = H * .32, inner = left+px(42), innerW = width-px(84);
    addRect(left, top, width, cardH, theme.soft, theme.line, 22);
    addText('THE DETAILS', inner, top+px(24), innerW, 17, {fill:theme.accent,weight:'bold',font:'Inter',spacing:100});
    addLine(W*.38, top+px(62), W*.24, theme.accent, 2);
    const date = data.date || 'Add event date';
    addText(date, inner, top+px(88), innerW, 31, {weight:'bold',field:'date'});
    const time = data.time || 'Add event time';
    addText(time, inner, top+px(135), innerW, 21, {fill:theme.muted,field:'time'});
    addLine(inner+px(22), top+px(181), innerW-px(44), theme.line, 2);
    addText(data.venue || 'Add venue name', inner, top+px(204), innerW, 25, {weight:'bold',field:'venue'});
    if (data.address) addText(data.address, inner, top+px(246), innerW, 17, {fill:theme.muted,field:'address'});
    if (data.dressCode) addText(`DRESS CODE  ·  ${data.dressCode}`, inner, top+px(data.address ? 284 : 254), innerW, 15, {fill:theme.accent,weight:'bold',font:'Inter',field:'dressCode'});
    if (data.additional) addText(data.additional, inner, top+px(320), innerW, 15, {fill:theme.muted,field:'additional'});
  } else if (kind === 'rsvp') {
    const top = H * .70, cardH = H * .16;
    addRect(left+px(20), top, width-px(40), cardH, theme.soft, theme.line, 20);
    addText('WE WOULD LOVE TO CELEBRATE WITH YOU', left+px(48), top+px(22), width-px(96), 17, {fill:theme.accent,weight:'bold',font:'Inter',spacing:25});
    addText(data.rsvpEnabled ? 'KINDLY REPLY' : 'RSVP', left+px(48), top+px(60), width-px(96), 28, {weight:'bold'});
    const reply = data.rsvpEnabled && data.rsvpUrl ? data.rsvpUrl : (data.rsvpEnabled ? 'Add your RSVP link in the Invitation panel' : 'Enable RSVP and add your response link in the Invitation panel');
    addText(reply, left+px(48), top+px(105), width-px(96), 15, {fill:theme.muted,font:'Inter',field:'rsvpUrl'});
  } else return;

  endPreview();
  const group = new fabric.Group(made, {subTargetCheck:true,interactive:true,objectCaching:false});
  group.fvName = `Invitation ${kind} design block`;
  group.fvInvitationBlock = true;
  group.fvInvitationKind = kind;
  canvas.add(group); canvas.setActiveObject(group);
  canvas.requestRenderAll(); commit(); renderProps(); renderLayers();
  toast(`${kind === 'opening' ? 'Invitation opening' : kind === 'details' ? 'Event details' : 'RSVP'} design added. Double-click to edit its text, then move or resize it.`, 'ok');
}
$('#addInvitationEventDetails')?.addEventListener('click', () => addInvitationComposition('details'));
$('#invitationRsvpEnabled')?.addEventListener('change', () => {
  readInvitationForm();
  if (!invitationEventData.rsvpEnabled) toast('RSVP is disabled. Your invitation can still be completed and exported.', 'info');
});

function qrColorLuminance(hex) {
  const rgb = String(hex).match(/^#([0-9a-f]{6})$/i);
  if (!rgb) return 0;
  const values = rgb[1].match(/.{2}/g).map(v => parseInt(v, 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  return .2126 * values[0] + .7152 * values[1] + .0722 * values[2];
}
function qrContrast(foreground, background) {
  const a = qrColorLuminance(foreground), b = qrColorLuminance(background);
  return { ratio: (Math.max(a, b) + .05) / (Math.min(a, b) + .05), darkOnLight: a < b };
}
function validateQrConfig(config) {
  const value = String(config?.url || '').trim();
  if (!value || value.length > 2000) throw new Error('Enter a destination URL (maximum 2,000 characters).');
  let parsed;
  try { parsed = new URL(value); } catch { throw new Error('Enter a valid destination URL, including https:// where appropriate.'); }
  if (!['http:', 'https:', 'mailto:', 'tel:'].includes(parsed.protocol)) throw new Error('Use an http, https, mailto or tel destination.');
  const contrast = qrContrast(config.foreground || '#111111', config.background || '#ffffff');
  if (!contrast.darkOnLight || contrast.ratio < 4.5) throw new Error('QR colours need a dark foreground, light background and at least 4.5:1 contrast.');
  if (!['L','M','Q','H'].includes(config.correction)) throw new Error('Choose a supported error-correction level.');
  return value;
}
function makeQrMatrix(config) {
  if (typeof QRCode !== 'function') throw new Error('The QR generator could not load. Check the connection and reload FlowvaEditor.');
  const value = validateQrConfig(config);
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:-10000px;width:512px;height:512px;overflow:hidden';
  document.body.appendChild(host);
  try {
    const correction = QRCode.CorrectLevel[config.correction];
    const generator = new QRCode(host, { text: value, width: 512, height: 512, colorDark: config.foreground, colorLight: config.background, correctLevel: correction });
    const matrix = generator._oQRCode;
    if (!matrix || typeof matrix.getModuleCount !== 'function' || typeof matrix.isDark !== 'function') throw new Error('The QR library did not return a readable QR matrix.');
    return { matrix, count: matrix.getModuleCount() };
  } finally { host.remove(); }
}
function makeQrCanvas(config) {
  const { matrix, count } = makeQrMatrix(config);
  const quietZone = 4, modulePixels = 16;
  const output = document.createElement('canvas');
  output.width = output.height = (count + quietZone * 2) * modulePixels;
  const ctx = output.getContext('2d', { alpha: false });
  ctx.fillStyle = config.background; ctx.fillRect(0, 0, output.width, output.height);
  ctx.fillStyle = config.foreground;
  for (let row = 0; row < count; row++) for (let col = 0; col < count; col++) {
    if (matrix.isDark(row, col)) ctx.fillRect((col + quietZone) * modulePixels, (row + quietZone) * modulePixels, modulePixels, modulePixels);
  }
  return output;
}
function makeQrVectorGroup(config) {
  const { matrix, count } = makeQrMatrix(config);
  const quietZone = 4, side = count + quietZone * 2;
  const commands = [];
  for (let row = 0; row < count; row++) for (let col = 0; col < count; col++) {
    if (matrix.isDark(row, col)) {
      const x = col + quietZone, y = row + quietZone;
      commands.push(`M${x} ${y}h1v1h-1z`);
    }
  }
  const background = new fabric.Rect({ left: 0, top: 0, width: side, height: side, fill: config.background, strokeWidth: 0, selectable: false, evented: false, objectCaching: false });
  const modules = new fabric.Path(commands.join(' '), { left: quietZone, top: quietZone, fill: config.foreground, strokeWidth: 0, selectable: false, evented: false, objectCaching: false });
  const group = new fabric.Group([background, modules], { originX: 'center', originY: 'center', subTargetCheck: false, interactive: false, objectCaching: false });
  group.fvQrConfig = { ...config };
  group.fvQrVector = true;
  group.fvQrModuleCount = count;
  group.fvName = 'QR code';
  return group;
}

function updateQrPreview() {
  const url = $('#qrUrl')?.value.trim() || '';
  const config = { url, foreground: $('#qrForeground')?.value || '#111111', background: $('#qrBackground')?.value || '#ffffff', correction: $('#qrCorrection')?.value || 'M' };
  const status = $('#qrStatus'), insert = $('#insertQr'), preview = $('#qrPreview'), test = $('#qrTest');
  if (!preview || !status || !insert) return;
  preview.innerHTML = ''; insert.disabled = true; test.hidden = true;
  try {
    const canvasEl = makeQrCanvas(config);
    const display = document.createElement('canvas'); display.width = display.height = 220;
    display.getContext('2d').drawImage(canvasEl, 0, 0, 220, 220);
    preview.appendChild(display);
    const contrast = qrContrast(config.foreground, config.background);
    status.textContent = `Colour contrast ${contrast.ratio.toFixed(1)}:1 · ${config.correction} error correction · locally generated`;
    status.classList.remove('is-error'); insert.disabled = false;
    const parsed = new URL(url);
    if (['http:', 'https:'].includes(parsed.protocol)) { test.href = parsed.href; test.hidden = false; }
  } catch (error) {
    status.textContent = error.message || 'Could not generate this QR code.';
    status.classList.add('is-error');
  }
}
function openQrDialog(config = null, invoker = null) {
  const dialog = $('#qrDialog'); if (!dialog) return;
  // Remember only a control outside the dialog. Never restore focus to Insert.
  const active = invoker || document.activeElement;
  qrDialogReturnFocus = active instanceof HTMLElement && !dialog.contains(active) ? active : $('#openQrTool');
  const isInvitation = activeCreatePreset?.id === 'invitation';
  const enabled = isInvitation && $('#invitationRsvpEnabled')?.checked;
  const rsvpUrl = enabled ? ($('#invitationRsvpUrl')?.value.trim() || '') : '';
  $('#qrUrl').value = config?.url || rsvpUrl || '';
  $('#qrForeground').value = config?.foreground || '#111111';
  $('#qrBackground').value = config?.background || '#ffffff';
  $('#qrCorrection').value = config?.correction || 'M';
  dialog.inert = false;
  dialog.hidden = false;
  dialog.setAttribute('aria-hidden', 'false');
  updateQrPreview(); $('#qrUrl').focus();
}
function closeQrDialog() {
  const dialog = $('#qrDialog'); if (!dialog || dialog.hidden) return;
  // Move focus out before hiding the dialog from assistive technology.
  const candidate = qrDialogReturnFocus;
  const returnTarget = candidate?.isConnected && !dialog.contains(candidate)
    ? candidate : $('#openQrTool');
  if (dialog.contains(document.activeElement)) returnTarget?.focus({ preventScroll: true });
  dialog.inert = true;
  dialog.setAttribute('aria-hidden', 'true');
  dialog.hidden = true;
  qrDialogReturnFocus = null;
}
['qrUrl','qrForeground','qrBackground','qrCorrection'].forEach(id => {
  $('#' + id)?.addEventListener('input', updateQrPreview);
  $('#' + id)?.addEventListener('change', updateQrPreview);
});
$('#openQrTool')?.addEventListener('click', e => openQrDialog(null, e.currentTarget));
$('#closeQr')?.addEventListener('click', closeQrDialog);
$('#cancelQr')?.addEventListener('click', closeQrDialog);
$('#qrDialog')?.addEventListener('click', e => { if (e.target.id === 'qrDialog') closeQrDialog(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#qrDialog')?.hidden) closeQrDialog(); });
$('#insertQr')?.addEventListener('click', () => {
  try {
    const config = { url: $('#qrUrl').value.trim(), foreground: $('#qrForeground').value, background: $('#qrBackground').value, correction: $('#qrCorrection').value };
    const obj = makeQrVectorGroup(config);
    const target = Math.min(canvas.getWidth(), canvas.getHeight()) * .24;
    const factor = target / Math.max(obj.width, obj.height);
    obj.set({ scaleX: factor, scaleY: factor, left: canvas.getWidth() / 2, top: canvas.getHeight() / 2 });
    endPreview(); canvas.add(obj); obj.fvName = 'QR code'; canvas.setActiveObject(obj); canvas.requestRenderAll(); commit(); renderProps(); renderLayers();
    closeQrDialog(); toast('Vector QR inserted as an editable grouped object. Resize, reposition and configure it in Properties.', 'ok');
  } catch (error) { toast(error.message || 'Could not insert this QR code.', 'error'); }
});
async function regenerateSelectedQr() {
  const obj = canvas.getActiveObject(); if (!obj?.fvQrConfig) return;
  const controls = $('#propsPanel');
  const config = {
    url: controls.querySelector('[data-qr-prop="url"]')?.value.trim() || '',
    foreground: controls.querySelector('[data-qr-prop="foreground"]')?.value || '#111111',
    background: controls.querySelector('[data-qr-prop="background"]')?.value || '#ffffff',
    correction: controls.querySelector('[data-qr-prop="correction"]')?.value || 'M'
  };
  try {
    if ((obj.type === 'group' && obj.fvQrVector) || obj.type === 'image') {
      // Rebuilding also upgrades QR images saved by the earlier raster implementation.
      const next = makeQrVectorGroup(config);
      const center = obj.getCenterPoint();
      const width = obj.getScaledWidth(), height = obj.getScaledHeight();
      next.set({ left: center.x, top: center.y, scaleX: width / next.width, scaleY: height / next.height, angle: obj.angle || 0, opacity: obj.opacity ?? 1 });
      ['fvId','fvName','fvStart','fvEnd','fvAnim','fvBusinessCardSide','fvLayerVisible','fvLocked'].forEach(key => { if (obj[key] != null) next[key] = obj[key]; });
      canvas.remove(obj); canvas.add(next); next.fvName = obj.fvName || 'QR code'; canvas.setActiveObject(next);
    } else {
      throw new Error('This saved QR object format is not supported.');
    }
    canvas.requestRenderAll(); commit(); renderProps(); renderLayers();
  } catch (error) { toast(error.message || 'Could not update this QR code.', 'error'); renderProps(); }
}
$('#propsPanel')?.addEventListener('click', e => {
  if (e.target.closest('[data-qr-update]')) regenerateSelectedQr();
  const edit = e.target.closest('[data-qr-edit]'); if (edit) openQrDialog(canvas.getActiveObject()?.fvQrConfig || null, edit);
});

/* --- Invitation-only starter blocks. These are independent of the Flyer blocks. --- */
function addInvitationComponent(kind) {
  addInvitationComposition(kind);
}
$('#designToolkit')?.addEventListener('click', e => {
  const button = e.target.closest('[data-invitation-component]');
  if (button) addInvitationComponent(button.dataset.invitationComponent);
});

/* Poster-only art-direction starters. Layered Depth uses a replaceable center-image placeholder. */
let posterLayeredSubjectIndex = null;
let posterLayeredSubject = null;
let posterLayeredPlaceholder = null;

function openPosterSubjectPicker() {
  if (activeCreatePreset?.id !== 'poster') return toast('Switch to the Poster preset first.');
  // Reconnect the replace action to the saved canvas object after a project is reopened.
  if (!Number.isInteger(posterLayeredSubjectIndex)) {
    const objects=canvas.getObjects();
    posterLayeredSubject=objects.find(o=>o.fvPosterLayeredSubject)||null;
    posterLayeredPlaceholder=objects.find(o=>o.fvPosterSubjectPlaceholder)||null;
    const target=posterLayeredSubject||posterLayeredPlaceholder;
    if(target)posterLayeredSubjectIndex=objects.indexOf(target);
  }
  if (!Number.isInteger(posterLayeredSubjectIndex)) return toast('Add the Layered Depth composition first.');
  $('#posterSubjectInput')?.click();
}
$('#posterAddSubject')?.addEventListener('click', openPosterSubjectPicker);
$('#posterSubjectInput')?.addEventListener('change', async e => {
  const file=e.target.files?.[0]; e.target.value='';
  if(file) await addPosterLayeredSubject(file);
});

function posterSubjectPlacement(img) {
  const W=canvas.getWidth(), H=canvas.getHeight();
  const width=Number(img.fvOriginalImageWidth)||img.width||1;
  const height=Number(img.fvOriginalImageHeight)||img.height||1;
  // Contain the complete image in the central subject area. Never crop or remove its background.
  const maxW=W*.64, maxH=H*.49;
  const scale=Math.min(maxW/width,maxH/height);
  const displayW=width*scale, displayH=height*scale;
  const centerX=W*.5, centerY=H*.515;
  img.set({
    left:centerX-displayW/2, top:centerY-displayH/2,
    width,height,scaleX:scale,scaleY:scale,
    originX:'left',originY:'top',
    objectCaching:false,
    shadow:new fabric.Shadow({color:'rgba(0,0,0,.34)',blur:Math.max(12,W*.018),offsetX:0,offsetY:Math.max(5,H*.008)})
  });
  img.setCoords();
}

async function addPosterLayeredSubject(file) {
  if(activeCreatePreset?.id!=='poster'||!Number.isInteger(posterLayeredSubjectIndex))return toast('Add the Layered Depth composition first.');
  if(!file.type?.startsWith('image/'))return toast('Choose an image file for the center artwork.','error');
  if(file.size>50*1024*1024)return toast('Images must be 50 MB or smaller.','error');

  const url=URL.createObjectURL(file); imageObjectUrls.add(url);
  try {
    const img=await loadImg(url);
    if(!img?.width||!img?.height)throw new Error('The selected image could not be decoded.');

    // Replacing an existing subject keeps its current layer slot. First upload replaces the stand-in.
    const currentIndex=posterLayeredSubject&&canvas.getObjects().includes(posterLayeredSubject)
      ? canvas.getObjects().indexOf(posterLayeredSubject)
      : posterLayeredPlaceholder&&canvas.getObjects().includes(posterLayeredPlaceholder)
        ? canvas.getObjects().indexOf(posterLayeredPlaceholder)
        : posterLayeredSubjectIndex;

    if(posterLayeredSubject&&canvas.getObjects().includes(posterLayeredSubject))canvas.remove(posterLayeredSubject);
    if(posterLayeredPlaceholder&&canvas.getObjects().includes(posterLayeredPlaceholder))canvas.remove(posterLayeredPlaceholder);

    img.fvName=(file.name||'Center image').replace(/\.[^.]+$/,'');
    img.fvOriginalImageWidth=img.width; img.fvOriginalImageHeight=img.height;
    img.fvImageMask='none'; img.fvImageAdjustments={...DEFAULT_IMAGE_ADJUSTMENTS}; img.fvPosterLayeredSubject=true;
    posterSubjectPlacement(img);

    const insertIndex=Math.max(0,Math.min(currentIndex,canvas.getObjects().length));
    canvas.insertAt(img,insertIndex,false);
    posterLayeredSubject=img;
    posterLayeredPlaceholder=null;
    posterLayeredSubjectIndex=insertIndex;

    // Keep the original upload available in the Uploads tab as well as on the canvas.
    S.uploads.unshift({name:file.name||'Center image',url});
    renderUploads();
    canvas.setActiveObject(img); canvas.requestRenderAll(); commit(); renderProps(); renderLayers();
    toast('Center image added. Its background is preserved; remove it manually only if you want.','ok');
  } catch(error) {
    console.error('Poster center image upload failed:',error);
    imageObjectUrls.delete(url); URL.revokeObjectURL(url);
    toast(error.message||'Could not add the center image.','error');
  }
}

function createPosterSubjectPlaceholder(W,H,px) {
  const cx=W*.5, cy=H*.515, fw=W*.60, fh=H*.49;
  const plate=new fabric.Rect({
    left:cx,top:cy,width:fw,height:fh,originX:'center',originY:'center',
    rx:px(22),ry:px(22),fill:'rgba(118,87,255,.12)',
    stroke:'rgba(215,255,63,.82)',strokeWidth:px(3),
    strokeDashArray:[px(12),px(8)],objectCaching:false
  });
  const glow=new fabric.Ellipse({
    left:cx,top:cy+fh*.03,rx:fw*.31,ry:fh*.37,
    originX:'center',originY:'center',fill:'rgba(118,87,255,.22)',objectCaching:false
  });
  const shoulders=new fabric.Ellipse({
    left:cx,top:cy+fh*.25,rx:fw*.205,ry:fh*.22,
    originX:'center',originY:'center',fill:'#7657FF',stroke:'rgba(255,255,255,.3)',strokeWidth:px(2),objectCaching:false
  });
  const head=new fabric.Circle({
    left:cx,top:cy-fh*.13,radius:fw*.105,
    originX:'center',originY:'center',fill:'#F2B38E',stroke:'rgba(255,255,255,.45)',strokeWidth:px(2),objectCaching:false
  });
  const label=new fabric.Textbox('REPLACE WITH YOUR IMAGE',{
    left:cx-fw*.42,top:cy+fh*.39,width:fw*.84,
    fontFamily:'Inter',fontSize:px(16),fontWeight:'bold',
    textAlign:'center',fill:'#F7F4FF',charSpacing:35,objectCaching:false
  });
  const group=new fabric.Group([plate,glow,shoulders,head,label],{objectCaching:false,subTargetCheck:true,interactive:true});
  group.fvPosterSubjectPlaceholder=true;
  group.fvName='Center image · replace this stand-in';
  return group;
}

function addPosterComposition(kind) {
  if (activeCreatePreset?.id !== 'poster') return toast('These art directions are available in the Poster preset.');
  if(kind==='layered') {
    if(posterLayeredSubject&&canvas.getObjects().includes(posterLayeredSubject))canvas.remove(posterLayeredSubject);
    if(posterLayeredPlaceholder&&canvas.getObjects().includes(posterLayeredPlaceholder))canvas.remove(posterLayeredPlaceholder);
    posterLayeredSubject=null;posterLayeredPlaceholder=null;posterLayeredSubjectIndex=null;
  }
  const W=canvas.getWidth(), H=canvas.getHeight(), s=Math.min(W/1080,H/1350), made=[];
  const px=n=>Math.max(1,n*s);
  const rect=(left,top,w,h,fill,rx=0,stroke=null,extra={})=>new fabric.Rect({left,top,width:w,height:h,rx:px(rx),ry:px(rx),fill,stroke,strokeWidth:stroke?px(2):0,objectCaching:false,...extra});
  const txt=(value,left,top,w,size,fill='#202033',weight='normal',align='left',extra={})=>new fabric.Textbox(value,{left,top,width:w,fontFamily:'Inter',fontSize:px(size),fill,fontWeight:weight,textAlign:align,lineHeight:1.02,splitByGrapheme:false,objectCaching:false,...extra});
  const grad=(colors,x1=0,y1=0,x2=W,y2=H)=>new fabric.Gradient({type:'linear',coords:{x1,y1,x2,y2},colorStops:colors.map(([offset,color])=>({offset,color}))});
  const line=(left,top,w,h,fill)=>rect(left,top,w,h,fill,0);
  const add=(...objects)=>made.push(...objects);
  const ink='#171923', paper='#F4F1E9', violet='#7657FF', acid='#D7FF3F', orange='#FF5A36', white='#FFFFFF';
  let layeredHeadline=null;
  switch(kind){
    case 'atmospheric': {
      add(rect(0,0,W,H,grad([[0,'#10172F'],[.42,'#5D36A7'],[.72,'#D94D78'],[1,'#FF9A5A']])));
      add(rect(0,0,W,H,grad([[0,'rgba(5,8,22,.84)'],[.30,'rgba(5,8,22,.08)'],[.66,'rgba(5,8,22,.04)'],[1,'rgba(5,8,22,.82)']],0,0,0,H)));
      add(new fabric.Circle({left:W*.56,top:H*.14,radius:W*.25,fill:'rgba(255,255,255,.07)',stroke:'rgba(255,255,255,.22)',strokeWidth:px(2),objectCaching:false}));
      add(new fabric.Circle({left:W*.64,top:H*.22,radius:W*.16,fill:'rgba(255,255,255,.025)',stroke:'rgba(255,255,255,.18)',strokeWidth:px(1),objectCaching:false}));
      add(txt('FLOWVA PRESENTS  /  LIVE EXPERIENCE',W*.075,H*.085,W*.85,18,'#F7D8FF','bold'));
      add(line(W*.075,H*.145,W*.14,px(4),acid));
      add(txt('OWN THE\nNIGHT.',W*.07,H*.265,W*.86,132,white,900,'left',{fontFamily:'DejaVu Sans',lineHeight:.84,charSpacing:-35,shadow:new fabric.Shadow({color:'rgba(0,0,0,.24)',blur:px(18),offsetX:0,offsetY:px(8)})}));
      add(txt('SOUND  ·  LIGHT  ·  CULTURE',W*.08,H*.49,W*.82,22,acid,'bold'));
      add(txt('SATURDAY 18 JULY  /  8 PM\nTHE GRAND ARENA  ·  YOUR CITY',W*.08,H*.78,W*.72,22,white,'bold','left',{lineHeight:1.35}));
      add(txt('GET ACCESS  ↗',W*.08,H*.91,W*.5,20,white,'bold'));
      break;
    }
    case 'swiss': {
      add(rect(0,0,W,H,paper));
      const gx=W*.075, gy=H*.07, gw=W*.85, gh=H*.86;
      for(let i=0;i<=6;i++) add(line(gx+i*gw/6,gy,px(1),gh,'rgba(23,25,35,.14)'));
      for(let i=0;i<=10;i++) add(line(gx,gy+i*gh/10,gw,px(1),'rgba(23,25,35,.12)'));
      add(rect(gx,gy,gw*.17,H*.105,orange));
      add(txt('DESIGN\nIS A VERB',gx+px(14),gy+px(12),gw*.15,19,white,900,'left',{fontFamily:'DejaVu Sans',lineHeight:.9}));
      add(rect(gx+gw*.76,gy+H*.14,gw*.24,H*.12,acid));
      add(txt('NO.  001\nPOSTER SERIES',gx+gw*.77,gy+H*.155,gw*.22,15,ink,'bold','center',{lineHeight:1.2}));
      add(txt('FORM\nFOLLOWS\nFEELING',gx+px(4),H*.30,gw*.92,104,ink,900,'left',{fontFamily:'DejaVu Sans',lineHeight:.82,charSpacing:-55}));
      add(rect(gx+gw*.72,H*.57,gw*.28,H*.16,'#2545D8'));
      add(txt('MAKE IT\nMATTER.',gx+gw*.735,H*.59,gw*.25,26,white,900,'left',{fontFamily:'DejaVu Sans',lineHeight:.92}));
      add(line(gx,H*.79,gw,px(3),ink));
      add(txt('INDEPENDENT IDEAS  /  VISUAL CULTURE',gx,H*.815,gw*.65,16,ink,'bold'));
      add(txt('EXHIBITION  ·  2027',gx,H*.86,gw*.55,15,'#55545A','normal'));
      add(txt('CITY / VENUE  —  12 MAY',gx+gw*.55,H*.86,gw*.45,15,ink,'bold','right'));
      break;
    }
    case 'layered': {
      // Three editable planes: atmospheric background, oversized headline, replaceable center artwork, foreground details.
      add(rect(0,0,W,H,grad([[0,'#10111C'],[.48,'#24213E'],[1,'#11131E']])));
      add(new fabric.Circle({left:W*.20,top:H*.15,radius:W*.30,fill:'rgba(118,87,255,.20)',stroke:'rgba(215,255,63,.18)',strokeWidth:px(2),objectCaching:false}));
      add(new fabric.Circle({left:W*.66,top:H*.37,radius:W*.18,fill:'rgba(255,90,54,.10)',stroke:'rgba(255,255,255,.12)',strokeWidth:px(1),objectCaching:false}));
      add(txt('FLOWVA  /  VISUAL STORY',W*.075,H*.075,W*.85,16,acid,'bold'));
      layeredHeadline=txt('BREAK\nTHE RULES',W*.045,H*.255,W*.91,132,'rgba(255,255,255,.97)',900,'center',{fontFamily:'DejaVu Sans',lineHeight:.80,charSpacing:-58,shadow:new fabric.Shadow({color:'rgba(0,0,0,.32)',blur:px(16),offsetX:0,offsetY:px(7)})});
      add(layeredHeadline);
      // The stand-in occupies the exact center-image layer. Replacing it preserves this z-position.
      posterLayeredSubjectIndex=canvas.getObjects().length+made.length;
      posterLayeredPlaceholder=createPosterSubjectPlaceholder(W,H,px);
      add(posterLayeredPlaceholder);
      add(line(W*.075,H*.805,W*.85,px(2),'rgba(255,255,255,.55)'));
      add(txt('YOUR NAME / CAMPAIGN',W*.075,H*.835,W*.56,18,white,'bold'));
      add(txt('ISSUE 01  ·  2027',W*.64,H*.835,W*.285,16,acid,'bold','right'));
      add(txt('Replace the center artwork with any image. Background removal is optional.',W*.075,H*.91,W*.85,13,'#D3D0E4','normal','center'));
      break;
    }
    case 'gallery': {
      add(rect(0,0,W,H,'#EAE4D8'));
      add(rect(W*.065,H*.055,W*.87,H*.72,'#171717',0));
      add(rect(W*.078,H*.068,W*.844,H*.694,'#FFFDF8',0));
      add(rect(W*.105,H*.095,W*.79,H*.61,grad([[0,'#D9E5DF'],[.48,'#A8B9B0'],[1,'#647A73']],W*.105,H*.095,W*.895,H*.705)));
      add(new fabric.Circle({left:W*.22,top:H*.19,radius:W*.16,fill:'#E7B66E',objectCaching:false}));
      add(new fabric.Path(`M 0 ${H*.28} Q ${W*.25} ${H*.04} ${W*.48} ${H*.28} T ${W*.80} ${H*.25} L ${W*.80} ${H*.61} L 0 ${H*.61} Z`,{left:W*.105,top:0,fill:'#324D49',stroke:null,objectCaching:false}));
      add(new fabric.Rect({left:W*.52,top:H*.18,width:W*.15,height:H*.43,fill:'#D66E50',angle:7,objectCaching:false}));
      add(txt('FORM / STUDY  NO. 04',W*.105,H*.79,W*.55,15,'#70685E','bold'));
      add(txt('EXHIBITION PRINT',W*.62,H*.79,W*.27,14,'#70685E','bold','right'));
      add(txt('A QUIETER\nKIND OF BOLD',W*.105,H*.825,W*.78,43,'#24231F',900,'left',{fontFamily:'DejaVu Sans',lineHeight:.9}));
      add(txt('ARTIST NAME  ·  GALLERY / CITY  ·  2027',W*.105,H*.94,W*.79,13,'#70685E','bold'));
      break;
    }
    default: return;
  }
  endPreview();
  made.forEach((obj,i)=>{obj.fvName=`Poster ${kind} ${i+1}`;});
  if(kind==='layered') {
    // Every depth plane is a normal editable canvas object; the center stand-in is replaceable.
    made.forEach(obj=>canvas.add(obj));
    if(posterLayeredSubject&&canvas.getObjects().includes(posterLayeredSubject))canvas.remove(posterLayeredSubject);
    posterLayeredSubject=null;
    $('#posterLayeredActions').hidden=false;
    canvas.setActiveObject(posterLayeredPlaceholder||layeredHeadline);
    canvas.requestRenderAll();commit();renderProps();renderLayers();
    toast('Layered Depth added. Replace the center stand-in with your own image when ready.','ok');
    return;
  }
  $('#posterLayeredActions').hidden=true;
  posterLayeredSubjectIndex=null; posterLayeredSubject=null; posterLayeredPlaceholder=null;
  const block=new fabric.Group(made,{subTargetCheck:true,interactive:true,objectCaching:false});
  if(!block)return;
  block.fvName=`Poster ${kind} composition`;block.fvPosterBlock=true;
  canvas.add(block);canvas.setActiveObject(block);canvas.requestRenderAll();commit();renderProps();renderLayers();
  toast('Poster art direction added. Edit pieces or replace the artwork with your own image.','ok');
}
$('#designToolkit')?.addEventListener('click',e=>{
  const button=e.target.closest('[data-poster-composition]');
  if(button)addPosterComposition(button.dataset.posterComposition);
});

/* Flyer decorative vector library. These are real Fabric paths, not flattened images,
   so the user can recolour, resize, rotate, layer and edit them like other shapes. */
const FLYER_DECOR = {
  'Fine curve': ['activity', 'M 20 220 C 180 20 360 20 520 180 S 820 330 980 80', 'stroke'],
  'S curve': ['waves', 'M 20 70 C 240 70 250 280 500 280 S 760 70 980 70', 'stroke'],
  'Double wave': ['waves', 'M 20 110 C 220 0 320 220 520 110 S 800 0 980 110 M 20 190 C 220 80 320 300 520 190 S 800 80 980 190', 'stroke'],
  'Flowing wave': ['waves', 'M 0 170 C 220 20 330 20 520 150 S 800 280 1000 90 L 1000 300 L 0 300 Z', 'fill'],
  'Layered waves': ['layers', 'M 0 150 C 220 20 340 30 520 145 S 820 260 1000 100 L 1000 300 L 0 300 Z', 'fill'],
  'Diagonal swoosh': ['move-up-right', 'M 0 220 C 220 190 420 120 1000 0 L 1000 115 C 560 210 300 280 0 300 Z', 'fill'],
  'Curved ribbon': ['ribbon', 'M 0 55 C 260 0 650 0 1000 70 L 1000 170 C 650 100 260 100 0 155 Z', 'fill'],
  'Arch outline': ['door-open', 'M 80 300 L 80 170 C 80 -20 920 -20 920 170 L 920 300', 'stroke'],
  'Soft arch': ['door-open', 'M 0 300 L 0 170 C 0 -10 1000 -10 1000 170 L 1000 300 Z', 'fill'],
  'Corner flourish': ['corner-up-left', 'M 30 300 C 30 120 120 30 300 30 M 30 190 C 30 100 100 30 190 30', 'stroke'],
  'Orbit loops': ['orbit', 'M 80 150 C 80 40 920 40 920 150 C 920 260 80 260 80 150 Z M 200 150 C 200 85 800 85 800 150 C 800 215 200 215 200 150 Z', 'stroke'],
  'Organic blob': ['blob', 'M 500 15 C 690 0 850 70 920 190 C 1010 350 800 320 650 285 C 480 390 300 310 170 270 C 20 220 70 80 220 55 C 330 5 400 25 500 15 Z', 'fill'],
  'Burst outline': ['sparkles', 'M 500 0 L 555 110 L 680 40 L 650 175 L 800 180 L 690 270 L 790 370 L 640 350 L 600 500 L 500 390 L 400 500 L 360 350 L 210 370 L 310 270 L 200 180 L 350 175 L 320 40 L 445 110 Z', 'stroke'],
  'Scallop edge': ['cloud', 'M 0 160 Q 100 20 200 160 T 400 160 T 600 160 T 800 160 T 1000 160 L 1000 300 L 0 300 Z', 'fill'],
  'Wavy underline': ['minus', 'M 20 130 Q 140 20 260 130 T 500 130 T 740 130 T 980 130', 'stroke'],
  'Side accent': ['panel-left', 'M 0 0 C 180 80 180 220 0 300 L 0 0 Z', 'fill'],
  'Zigzag ribbon': ['activity', 'M 0 80 L 220 80 L 300 220 L 500 40 L 700 250 L 820 110 L 1000 110 L 1000 190 L 850 190 L 700 330 L 500 140 L 320 320 L 180 160 L 0 160 Z', 'fill'],
  'Loop curve': ['refresh-cw', 'M 120 300 C 40 180 130 30 300 60 C 430 85 450 240 600 240 C 760 240 780 40 930 60', 'stroke'],
  'Wave band': ['waves', 'M 0 130 C 160 20 330 20 500 130 S 840 240 1000 130 L 1000 230 C 840 340 660 340 500 230 S 160 120 0 230 Z', 'fill'],
  'Circle orbit': ['orbit', 'M 500 20 C 770 20 950 100 950 250 C 950 400 770 480 500 480 C 230 480 50 400 50 250 C 50 100 230 20 500 20 Z M 500 105 C 690 105 820 160 820 250 C 820 340 690 395 500 395 C 310 395 180 340 180 250 C 180 160 310 105 500 105 Z', 'stroke'],
};
const flyerDecorGrid = $('#flyerDecorGrid');
if (flyerDecorGrid) {
  flyerDecorGrid.innerHTML = Object.entries(FLYER_DECOR).map(([name, [icon, pathData, kind]]) => {
    const preview = `<svg viewBox="0 0 1000 500" aria-hidden="true" focusable="false"><path d="${esc(pathData)}" fill="${kind==='stroke'?'none':'#6C5CE7'}" stroke="${kind==='stroke'?'#6C5CE7':'#4B3BAA'}" stroke-width="${kind==='stroke'?'18':'5'}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    return `<button type="button" class="flyer-decor-tile flyer-shape-tile" data-flyer-decor="${esc(name)}" title="Add ${esc(name)}"><span class="flyer-shape-preview">${preview}</span><span>${esc(name)}</span></button>`;
  }).join('');
  icons();
  flyerDecorGrid.addEventListener('click', e => {
    const button = e.target.closest('[data-flyer-decor]'); if (!button) return;
    const [name, pathData, kind] = [button.dataset.flyerDecor, ...FLYER_DECOR[button.dataset.flyerDecor].slice(1)];
    const scale = Math.min(canvas.getWidth() / 1500, canvas.getHeight() / 2400, 1.25);
    const isStroke = kind === 'stroke';
    const obj = new fabric.Path(pathData, {
      left: canvas.getWidth() * .12, top: canvas.getHeight() * .18,
      scaleX: scale, scaleY: scale,
      fill: isStroke ? 'rgba(0,0,0,0)' : '#6C5CE7',
      stroke: isStroke ? '#6C5CE7' : null,
      strokeWidth: isStroke ? 22 : 0,
      strokeLineCap: 'round', strokeLineJoin: 'round',
      objectCaching: false, transparentCorners: false,
    });
    obj.fvName = `Design ${name}`;
    endPreview(); placeCentered(obj, .5); canvas.setActiveObject(obj);
    canvas.requestRenderAll(); commit(); renderProps();
    toast(`${name} added as an editable vector. Change its colour and position in Properties.`, 'ok');
  });
}

/* Flyer extended design studio: frame overlays, procedural textures, text treatments and accents. */
const FLYER_PALETTE = ['#6C5CE7', '#FF5C8A', '#00AFA0', '#F59E0B', '#202033'];
function flyerAddObjects(objects, name) {
  endPreview();
  objects.forEach((obj, i) => { obj.fvName = `Design ${name}${objects.length > 1 ? ` ${i + 1}` : ''}`; canvas.add(obj); });
  if (objects.length > 1) canvas.setActiveObject(new fabric.ActiveSelection(objects, { canvas }));
  else if (objects[0]) canvas.setActiveObject(objects[0]);
  canvas.requestRenderAll(); commit(); renderProps(); renderLayers();
}
function flyerSvgData(svg) { return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`; }
async function flyerAddSvg(svg, name, widthRatio = .78, heightRatio = .3, opacity = 1) {
  // loadImg already resolves to a Fabric.Image. Do not wrap that Fabric.Image
  // in a second fabric.Image (which causes the SVG texture to render blank).
  const obj = await loadImg(flyerSvgData(svg));
  if (!obj || !obj.width) throw new Error('Texture artwork could not be loaded.');
  const scale = Math.min(canvas.getWidth() * widthRatio / obj.width, canvas.getHeight() * heightRatio / obj.height);
  obj.set({ objectCaching:false, selectable:true, evented:true, opacity });
  obj.scale(scale);
  obj.set({ left:(canvas.getWidth()-obj.getScaledWidth())/2, top:(canvas.getHeight()-obj.getScaledHeight())/2 });
  obj.setCoords(); obj.fvName = `Design ${name}`;
  flyerAddObjects([obj], name);
  return obj;
}

function flyerRect(left, top, width, height, options = {}) {
  return new fabric.Rect({ left, top, width, height, fill: 'rgba(0,0,0,0)', stroke: '#6C5CE7', strokeWidth: Math.max(3, canvas.getWidth() / 620), ...options, objectCaching: false });
}
function flyerFrameMask(kind,width,height){
  const base={left:0,top:0,originX:'center',originY:'center',objectCaching:false,fill:'#000',stroke:null};
  if(kind==='frame-rounded')return new fabric.Rect({...base,width,height,rx:Math.min(width,height)*.12,ry:Math.min(width,height)*.12});
  if(kind==='frame-pill')return new fabric.Rect({...base,width,height,rx:Math.min(width,height)/2,ry:Math.min(width,height)/2});
  if(kind==='frame-circle')return new fabric.Circle({...base,radius:Math.min(width,height)/2});
  if(kind==='frame-arch'){
    const w=width,h=height;
    return new fabric.Path(`M ${-w/2} ${h/2} L ${-w/2} ${-h*.16} C ${-w/2} ${-h*.42} ${-w*.28} ${-h/2} 0 ${-h/2} C ${w*.28} ${-h/2} ${w/2} ${-h*.42} ${w/2} ${-h*.16} L ${w/2} ${h/2} Z`,base);
  }
  if(kind==='frame-starburst'){
    const points=Array.from({length:40},(_,i)=>{const a=-Math.PI/2+i*Math.PI/20,r=i%2?.43:.5;return{x:Math.cos(a)*width*r,y:Math.sin(a)*height*r};});
    return new fabric.Polygon(points,base);
  }
  if(kind==='frame-blob'){
    const w=width,h=height;
    return new fabric.Path(`M ${-w*.03} ${-h*.18} C ${-w*.02} ${-h*.43} ${w*.20} ${-h*.50} ${w*.34} ${-h*.34} C ${w*.48} ${-h*.44} ${w*.52} ${-h*.12} ${w*.36} ${h*.04} C ${w*.50} ${h*.22} ${w*.30} ${h*.48} ${w*.08} ${h*.42} C ${-w*.15} ${h*.50} ${-w*.46} ${h*.28} ${-w*.40} ${h*.04} C ${-w*.50} ${-h*.14} ${-w*.28} ${-h*.40} ${-w*.03} ${-h*.18} Z`,base);
  }
  return null;
}
function flyerFrameBorder(kind,center,width,height,scaleX=1,scaleY=1,angle=0,stroke='#FFFFFF',strokeWidth=5){
  const border=flyerFrameMask(kind,width,height);if(!border)return null;
  border.set({left:center.x,top:center.y,originX:'center',originY:'center',scaleX,scaleY,angle,fill:'rgba(0,0,0,0)',stroke,strokeWidth,strokeUniform:true,objectCaching:false,shadow:new fabric.Shadow({color:'rgba(18,22,35,.32)',blur:Math.max(5,canvas.getWidth()*.004),offsetX:0,offsetY:Math.max(2,canvas.getWidth()*.002)})});
  return border;
}
function flyerGroupPhoto(img,decorations,kind,name,preferredIndex=null){
  const groupObjects=[...(decorations||[]),img];
  const oldIndex=canvas.getObjects().indexOf(img);
  if(oldIndex>=0)canvas.remove(img);
  const group=new fabric.Group(groupObjects,{subTargetCheck:true,interactive:true,objectCaching:false});
  group.fvPhotoFrameGroup=true;group.fvPhotoFrameKind=kind||'custom';group.fvName=name||`Photo · ${kind||'frame'}`;
  const insertIndex=preferredIndex==null?oldIndex:preferredIndex;
  if(insertIndex>=0)canvas.insertAt(group,Math.min(insertIndex,canvas.getObjects().length),false);else canvas.add(group);
  group.setCoords();canvas.setActiveObject(group);canvas.requestRenderAll();commit();renderProps();renderLayers();
  return group;
}
function flyerCreateFramePlaceholder(kind){
  const W=canvas.getWidth(),H=canvas.getHeight(),width=W*.46,height=Math.min(H*.25,width*1.12);
  const shape=flyerFrameMask(kind,width,height);if(!shape)return toast('This photo frame is not available.','error');
  shape.set({fill:'rgba(108,92,231,.10)',stroke:'#6C5CE7',strokeWidth:Math.max(3,W/620),strokeDashArray:[Math.max(8,W/110),Math.max(5,W/180)],strokeUniform:true});
  const label=new fabric.Textbox('ADD PHOTO',{left:0,top:0,originX:'center',originY:'center',width:width*.72,textAlign:'center',fontFamily:'Inter',fontSize:Math.max(18,W*.022),fontWeight:'bold',fill:'#493C8F',lineHeight:1.1,objectCaching:false});
  const group=new fabric.Group([shape,label],{left:W/2,top:H/2,originX:'center',originY:'center',objectCaching:false,subTargetCheck:true});
  group.fvFramePlaceholder=true;group.fvFrameMask=kind;group.fvFrameWidth=width;group.fvFrameHeight=height;group.fvName=`${kind.replace('frame-','')} photo frame`;
  endPreview();canvas.add(group);canvas.setActiveObject(group);canvas.requestRenderAll();commit();renderProps();renderLayers();
  toast('Frame added. Upload or drop a photo onto it.','ok');
}
function flyerFillFramePlaceholder(img,placeholder){
  const kind=placeholder.fvFrameMask,targetW=Number(placeholder.fvFrameWidth)||placeholder.width,targetH=Number(placeholder.fvFrameHeight)||placeholder.height;
  const center=placeholder.getCenterPoint(),originalW=img.width,originalH=img.height;
  if(!originalW||!originalH||!targetW||!targetH)return false;
  const ratio=targetW/targetH,sourceRatio=originalW/originalH;
  const cropW=sourceRatio>ratio?originalH*ratio:originalW,cropH=sourceRatio>ratio?originalH:originalW/ratio;
  const cropX=(originalW-cropW)/2,cropY=(originalH-cropH)/2,px=Number(placeholder.scaleX)||1,py=Number(placeholder.scaleY)||1,angle=Number(placeholder.angle)||0;
  img.fvOriginalImageWidth=originalW;img.fvOriginalImageHeight=originalH;
  img.set({cropX,cropY,width:cropW,height:cropH,left:center.x,top:center.y,originX:'center',originY:'center',scaleX:px*targetW/cropW,scaleY:py*targetH/cropH,angle,objectCaching:false});
  const clip=flyerFrameMask(kind,cropW,cropH);if(clip){clip.set({left:0,top:0,originX:'center',originY:'center'});img.set('clipPath',clip);img.fvImageMask=kind.replace('frame-','');img.dirty=true;clip.dirty=true;}
  const border=flyerFrameBorder(kind,center,targetW,targetH,px,py,angle,'#FFFFFF',Math.max(3,canvas.getWidth()/500));
  const insertIndex=canvas.getObjects().indexOf(placeholder);canvas.remove(placeholder);
  flyerGroupPhoto(img,border?[border]:[],kind,`Photo · ${kind.replace('frame-','')} frame`,insertIndex);
  toast('Photo fitted to the frame. Move the photo and frame together.','ok');return true;
}
function flyerUnwrapPhotoGroup(group){
  if(!group||!group.fvPhotoFrameGroup||typeof group._restoreObjectsState!=='function')return null;
  const children=group.getObjects().slice(),image=children.find(o=>o.type==='image');
  group._restoreObjectsState();canvas.remove(group);
  if(image){canvas.add(image);image.setCoords();}
  return image||null;
}
function flyerFrame(kind){
  let active=canvas.getActiveObject();
  let img=active?.type==='image'&&!active.fvType?active:null;
  if(active?.type==='group'&&active.fvPhotoFrameGroup)img=flyerUnwrapPhotoGroup(active);
  const masks=['frame-rounded','frame-circle','frame-arch','frame-pill','frame-starburst','frame-blob'];
  if(!img){if(masks.includes(kind))return flyerCreateFramePlaceholder(kind);return toast('Select a photo first.','error');}
  endPreview();
  const width=img.width,height=img.height,sx=Number(img.scaleX)||1,sy=Number(img.scaleY)||1,angle=Number(img.angle)||0,center=img.getCenterPoint();
  if(masks.includes(kind)){
    const clip=flyerFrameMask(kind,width,height);if(!clip)return toast('This photo frame could not be created.','error');
    clip.set({left:0,top:0,originX:'center',originY:'center'});img.set('clipPath',clip);img.fvImageMask=kind.replace('frame-','');img.dirty=true;clip.dirty=true;
    const border=flyerFrameBorder(kind,center,width,height,sx,sy,angle,'#FFFFFF',Math.max(3,canvas.getWidth()/500));
    flyerGroupPhoto(img,border?[border]:[],kind,`Photo · ${kind.replace('frame-','')} frame`);
    toast(`${kind.replace('frame-','')} frame applied. Photo and border move together.`,'ok');return;
  }
  const W=canvas.getWidth(),pad=Math.max(12,W/75),displayW=width*sx,displayH=height*sy;
  const decorations=[];
  if(kind==='frame-polaroid'){
    const extra=pad*2.2;
    const backing=new fabric.Rect({left:center.x,top:center.y+extra/2,width:displayW+pad*2,height:displayH+pad+extra,originX:'center',originY:'center',angle,fill:'#FFFEFA',stroke:'#E5E0D8',strokeWidth:Math.max(2,W/900),shadow:new fabric.Shadow({color:'rgba(20,20,30,.22)',blur:Math.max(8,W*.01),offsetX:0,offsetY:Math.max(3,W*.004)})});
    const caption=new fabric.Text('YOUR CAPTION',{left:center.x,top:center.y+displayH/2+pad+extra/2,originX:'center',originY:'center',angle,fontFamily:'Inter',fontSize:Math.max(14,W*.018),fontWeight:'bold',fill:'#55515A'});
    decorations.push(backing,caption);
  }else if(kind==='frame-film'){
    const backing=new fabric.Rect({left:center.x,top:center.y,width:displayW+pad*1.4,height:displayH+pad*1.6,originX:'center',originY:'center',angle,fill:'#202033',stroke:'#202033'});decorations.push(backing);
    const holeW=Math.max(6,pad*.48),holeH=Math.max(5,pad*.28);
    for(let i=0;i<8;i++){
      const hx=center.x-displayW/2-pad*.5+i*(displayW+pad)/8;
      decorations.push(new fabric.Rect({left:hx,top:center.y-displayH/2-pad*.62,width:holeW,height:holeH,fill:'#F4F0E8',stroke:null,angle,originX:'center',originY:'center'}));
      decorations.push(new fabric.Rect({left:hx,top:center.y+displayH/2+pad*.62,width:holeW,height:holeH,fill:'#F4F0E8',stroke:null,angle,originX:'center',originY:'center'}));
    }
  }else if(kind==='frame-double'){
    decorations.push(new fabric.Rect({left:center.x,top:center.y,width:displayW+pad,height:displayH+pad,originX:'center',originY:'center',angle,fill:'rgba(0,0,0,0)',stroke:'#FFFFFF',strokeWidth:Math.max(3,W/500),strokeUniform:true,shadow:new fabric.Shadow({color:'rgba(20,20,30,.28)',blur:6,offsetX:0,offsetY:2})}));
    decorations.push(new fabric.Rect({left:center.x,top:center.y,width:Math.max(1,displayW-pad*.25),height:Math.max(1,displayH-pad*.25),originX:'center',originY:'center',angle,fill:'rgba(0,0,0,0)',stroke:'#6C5CE7',strokeWidth:Math.max(2,W/800),strokeUniform:true}));
  }
  flyerGroupPhoto(img,decorations,kind,`Photo · ${kind.replace('frame-','')} frame`);
  toast('Photo frame applied. The photo and frame now move together.','ok');
}

function flyerTextureSvg(kind, chosenColor = '#6C5CE7') {
  const color = chosenColor;
  const accent = '#FF8A5B';
  const defs = `<defs>
    <linearGradient id="paint" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${color}"/><stop offset=".58" stop-color="${color}" stop-opacity=".78"/><stop offset="1" stop-color="${accent}" stop-opacity=".68"/></linearGradient>
    <linearGradient id="brushFade"><stop stop-color="${color}" stop-opacity="0"/><stop offset=".12" stop-color="${color}"/><stop offset=".82" stop-color="${color}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient>
    <filter id="softEdge" x="-12%" y="-20%" width="124%" height="140%"><feGaussianBlur stdDeviation="7"/></filter>
    <filter id="paperShadow" x="-15%" y="-20%" width="130%" height="145%"><feGaussianBlur stdDeviation="8"/></filter>
    <pattern id="halftoneDots" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="2.2" fill="${color}"/></pattern>
  </defs>`;
  if (kind === 'watercolor') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="620" viewBox="0 0 1200 620">${defs}
      <g filter="url(#softEdge)" opacity=".44"><path d="M80 330 C20 210 145 90 280 125 C365 15 515 100 560 145 C710 45 820 155 850 190 C1010 105 1160 225 1090 360 C1160 490 990 555 860 490 C740 620 610 500 540 470 C395 570 275 465 240 445 C130 485 30 420 80 330Z" fill="${color}"/></g>
      <path d="M95 320 C45 230 160 125 285 155 C360 75 475 110 545 175 C650 105 760 140 825 220 C940 155 1080 220 1060 340 C1100 435 970 490 865 445 C760 535 650 450 560 425 C445 505 335 425 270 405 C175 445 80 395 95 320Z" fill="url(#paint)" opacity=".25"/>
      <path d="M150 335 C220 230 285 260 365 210 C440 170 500 235 560 250 C640 180 720 205 790 275 C875 220 960 280 1000 340" fill="none" stroke="${color}" stroke-width="70" stroke-linecap="round" opacity=".13"/>
      <g fill="${color}" opacity=".2"><circle cx="160" cy="180" r="13"/><circle cx="205" cy="135" r="6"/><circle cx="1015" cy="205" r="10"/><circle cx="1080" cy="430" r="7"/><circle cx="310" cy="500" r="8"/><circle cx="920" cy="510" r="12"/></g>
    </svg>`;
  }
  if (kind === 'dry-brush') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="360" viewBox="0 0 1200 360">${defs}
      <path d="M34 210 C90 165 150 155 235 158 L1090 60 C1135 57 1170 82 1162 105 C1155 125 1110 131 1060 143 L185 285 C105 300 55 280 34 250 C24 238 24 223 34 210Z" fill="url(#paint)" opacity=".9"/>
      <path d="M82 232 C210 205 330 175 470 160 S780 110 1080 91" fill="none" stroke="${color}" stroke-width="34" stroke-linecap="round" opacity=".34"/>
      <g fill="none" stroke="${color}" stroke-linecap="round"><path d="M65 190 L390 145 M145 244 L510 185 M300 255 L660 193 M480 225 L820 160 M690 178 L1035 112" stroke-width="7" opacity=".65"/><path d="M110 170 L330 140 M390 210 L620 170 M710 150 L930 120 M210 270 L420 232 M830 185 L1090 130" stroke-width="3" opacity=".48"/><path d="M75 215 L260 188 M550 190 L760 150 M900 130 L1115 95" stroke-width="2" opacity=".7"/></g>
      <g fill="${color}" opacity=".42"><path d="M75 170l120-20-92 32z"/><path d="M875 95l170-22-118 36z"/><path d="M260 275l140-25-90 38z"/></g>
    </svg>`;
  }
  if (kind === 'paper-grain') {
    // Transparent deterministic fibres and flecks: reliably visible over any existing background.
    let marks = '';
    let seed = 731;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    for (let i = 0; i < 420; i++) {
      const x = (rnd() * 900).toFixed(1), y = (rnd() * 1200).toFixed(1);
      const r = (.4 + rnd() * 1.2).toFixed(2), opacity = (.14 + rnd() * .24).toFixed(2);
      marks += `<circle cx="${x}" cy="${y}" r="${r}" fill="#655747" opacity="${opacity}"/>`;
    }
    for (let i = 0; i < 150; i++) {
      const x = (rnd() * 900).toFixed(1), y = (rnd() * 1200).toFixed(1), dx = (2 + rnd() * 12).toFixed(1), dy = (rnd() * 2 - 1).toFixed(1);
      marks += `<path d="M${x} ${y}l${dx} ${dy}" stroke="#806F5D" stroke-width=".65" opacity=".16"/>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200" viewBox="0 0 900 1200"><g>${marks}</g></svg>`;
  }
  if (kind === 'torn-paper') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="440" viewBox="0 0 1200 440">${defs}
      <path d="M0 68 L55 55 92 76 135 49 178 68 224 43 268 71 315 50 356 79 402 53 448 75 492 45 535 68 580 42 625 72 670 51 716 76 762 45 808 72 852 49 897 77 944 48 990 72 1034 51 1080 78 1122 53 1164 74 1200 62 L1200 390 L1158 374 1120 396 1076 370 1032 397 988 372 944 402 900 375 854 398 810 370 764 401 720 374 676 398 630 372 586 402 542 373 496 397 450 370 404 400 360 374 314 396 270 371 224 398 180 372 134 398 90 374 45 397 0 382Z" fill="#352A25" opacity=".14" filter="url(#paperShadow)" transform="translate(0 12)"/>
      <path d="M0 48 L42 60 82 42 126 68 170 44 214 66 258 40 302 70 346 48 390 73 434 42 478 67 522 44 566 70 610 42 654 69 698 46 742 72 786 43 830 69 874 45 918 72 962 42 1006 69 1050 47 1094 73 1138 48 1180 67 1200 54 L1200 382 L1160 365 1118 390 1076 362 1034 389 990 364 948 393 904 366 860 392 816 365 772 393 728 366 684 392 640 365 596 393 552 366 508 392 464 365 420 393 376 366 332 392 288 365 244 393 200 366 156 392 112 365 68 392 24 365 0 378Z" fill="#FFFEFA" stroke="#E8E0D4" stroke-width="3"/>
      <path d="M0 48 L42 60 82 42 126 68 170 44 214 66 258 40 302 70 346 48 390 73 434 42 478 67 522 44 566 70 610 42 654 69 698 46 742 72 786 43 830 69 874 45 918 72 962 42 1006 69 1050 47 1094 73 1138 48 1180 67" fill="none" stroke="#D4C9B8" stroke-width="5" stroke-linecap="round" stroke-dasharray="2 9" opacity=".85"/>
      <g stroke="#C7B9A5" stroke-width="1.4" opacity=".7"><path d="M120 60l-12 16m278-29l-13 17m356-22l-10 17m318-22l-15 18M210 378l-10-16m420 27l-12-18m720 4l-15-17"/></g>
    </svg>`;
  }
  if (kind === 'halftone' || kind === 'dot-gradient') {
    const circles = [];
    const cols = 48, rows = 34;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const nx = c / (cols - 1), ny = r / (rows - 1);
      const distance = Math.sqrt((nx-.5)**2 + (ny-.5)**2);
      const alpha = kind === 'halftone' ? .9 : Math.max(.04, 1 - distance * 2.05);
      const radius = kind === 'halftone' ? 2.5 : 1.2 + alpha * 2.2;
      circles.push(`<circle cx="${c*19+8}" cy="${r*19+8}" r="${radius.toFixed(2)}" fill="${color}" opacity="${alpha.toFixed(2)}"/>`);
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="920" height="660" viewBox="0 0 920 660">${circles.join('')}</svg>`;
  }
  if (kind === 'ink-splatter') {
    let drops = '';
    let seed = 913;
    const rnd = () => { seed = (seed * 48271) % 2147483647; return (seed - 1) / 2147483646; };
    for (let i=0;i<42;i++) { const x=450+(rnd()-.5)*520, y=330+(rnd()-.5)*300, r=2+rnd()*15; drops += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${color}" opacity="${(.18+rnd()*.5).toFixed(2)}"/>`; }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="700" viewBox="0 0 900 700"><g>${drops}<path d="M140 330Q210 250 290 310T450 280T610 310T770 260" fill="none" stroke="${color}" stroke-width="18" stroke-linecap="round" opacity=".32"/></g></svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="700" viewBox="0 0 900 700"><g fill="${color}"><circle cx="140" cy="180" r="38"/><circle cx="210" cy="95" r="14"/><circle cx="260" cy="250" r="20"/><circle cx="360" cy="140" r="9"/><circle cx="440" cy="300" r="28"/><circle cx="530" cy="100" r="13"/><circle cx="680" cy="220" r="42"/><circle cx="770" cy="115" r="15"/><circle cx="800" cy="380" r="24"/><circle cx="310" cy="480" r="33"/><circle cx="560" cy="520" r="16"/></g></svg>`;
}

async function flyerAddPaperGrain(){
  const W=canvas.getWidth(),H=canvas.getHeight(),tile=document.createElement('canvas');tile.width=512;tile.height=512;
  const ctx=tile.getContext('2d');ctx.clearRect(0,0,512,512);
  let seed=918273;const rnd=()=>{seed=(seed*16807)%2147483647;return(seed-1)/2147483646;};
  for(let i=0;i<22000;i++){
    const x=rnd()*512,y=rnd()*512,r=.4+rnd()*1.25,a=.18+rnd()*.30;
    ctx.fillStyle=rnd()>.53?`rgba(255,255,255,${a})`:`rgba(55,43,32,${a})`;
    ctx.fillRect(x,y,r,r);
  }
  for(let i=0;i<420;i++){
    const x=rnd()*512,y=rnd()*512,len=2+rnd()*13,dy=(rnd()-.5)*1.4;
    ctx.strokeStyle=rnd()>.5?'rgba(255,255,255,.32)':'rgba(70,58,45,.30)';ctx.lineWidth=.35+rnd()*.55;
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+len,y+dy);ctx.stroke();
  }
  const pattern=new fabric.Pattern({source:tile,repeat:'repeat'});
  const obj=new fabric.Rect({left:0,top:0,width:W,height:H,fill:pattern,opacity:(Number($('#flyerTextureOpacity')?.value||70)/100),objectCaching:false,selectable:true,evented:true});
  obj.fvName='Visible paper grain';flyerAddObjects([obj],'Paper grain');return obj;
}

async function flyerRunTool(kind) {
  const W=canvas.getWidth(), H=canvas.getHeight(), cx=W/2, cy=H/2, sw=Math.max(4,W/500);
  if(kind.startsWith('frame-drop-')) return flyerCreateFramePlaceholder(kind.replace('frame-drop-','frame-'));
  if(kind.startsWith('frame-')) return flyerFrame(kind);
  if(kind==='paper-grain') return flyerAddPaperGrain();
  if(['watercolor','halftone','dot-gradient','ink-splatter'].includes(kind)){
    const color=$('#flyerTextureColor')?.value||'#6C5CE7',strength=(Number($('#flyerTextureOpacity')?.value||70))/100;
    const svg=flyerTextureSvg(kind,color),ratios={watercolor:[.9,.34],halftone:[.72,.48],'dot-gradient':[.72,.48],'ink-splatter':[.72,.48]}[kind];
    return flyerAddSvg(svg,kind,ratios[0],ratios[1],strength);
  }
  if(kind==='curved-text') {
    const value=prompt('Enter the text for your curve:','YOUR MESSAGE'); if(!value) return;
    const chars=[...value], fontSize=Math.max(28,W*.042), radius=W*.27, centerX=cx, centerY=H*.31;
    const span=Math.min(Math.PI*.92,Math.max(.25,chars.length*fontSize*.48/radius));
    const start=-Math.PI/2-span/2, step=chars.length>1?span/(chars.length-1):0;
    const objects=chars.map((ch,i)=>{const a=start+i*step;return new fabric.Text(ch,{left:centerX+radius*Math.cos(a),top:centerY+radius*Math.sin(a),originX:'center',originY:'center',angle:(a+Math.PI/2)*180/Math.PI,fontFamily:'Inter',fontSize,fontWeight:'bold',fill:'#202033',objectCaching:false});});
    const curvedGroup = new fabric.Group(objects, { subTargetCheck:true, interactive:true, objectCaching:false });
    curvedGroup.fvName = 'Curved text'; flyerAddObjects([curvedGroup],'Curved text'); return;
  }
  if(kind==='outlined-text') {
    const value=prompt('Enter your outlined display text:','YOUR TITLE'); if(!value) return;
    const obj=new fabric.Textbox(value,{left:W*.12,top:H*.36,width:W*.76,fontFamily:'Inter',fontSize:W*.105,fontWeight:900,fill:'rgba(255,255,255,0)',stroke:'#6C5CE7',strokeWidth:Math.max(2,W*.002),strokeUniform:true,textAlign:'center',lineHeight:1.0,paintFirst:'stroke',objectCaching:false,editable:true});
    flyerAddObjects([obj],'Hollow display text'); return;
  }
  if(kind==='inset-frame') {
    const objects=[flyerRect(W*.055,H*.035,W*.89,H*.93,{stroke:'#202033',strokeWidth:sw}),flyerRect(W*.07,H*.05,W*.86,H*.90,{stroke:'#6C5CE7',strokeWidth:Math.max(2,sw*.55)}),flyerRect(W*.085,H*.065,W*.83,H*.87,{stroke:'#6C5CE7',strokeWidth:Math.max(1,sw*.25)})];
    return flyerAddObjects(objects,'Inset accent frame');
  }
  if(kind==='glass-card') {
    const obj=new fabric.Rect({left:W*.12,top:H*.32,width:W*.76,height:H*.25,rx:W*.025,ry:W*.025,fill:'rgba(255,255,255,.68)',stroke:'rgba(255,255,255,.95)',strokeWidth:Math.max(3,W*.003),shadow:new fabric.Shadow({color:'rgba(40,35,80,.2)',blur:W*.025,offsetX:0,offsetY:W*.008}),objectCaching:false});
    obj.fvName='Frosted glass-style card'; return flyerAddObjects([obj],'Frosted glass-style card');
  }
  if(kind==='slashes') {
    const objs=[0,1,2].map(i=>new fabric.Path(`M 0 ${H*.33} L ${W*.12} 0 L ${W*.19} 0 L ${W*.07} ${H*.33} Z`,{left:W*(.12+i*.12),top:H*.35,fill:FLYER_PALETTE[i],stroke:null,opacity:.92}));
    return flyerAddObjects(objs,'Geometric angled slashes');
  }
  if(['micro-sparkles','micro-dots','corner-brackets','accent-divider','burst-rays','plus-grid','squiggle','botanical','mini-stars'].includes(kind)) {
    let objs=[];
    if(kind==='micro-sparkles') { const marks=[['✦',.2,.25,1],['✧',.78,.22,.65],['✦',.72,.72,.8],['✧',.25,.76,.55],['·',.52,.18,1]]; objs=marks.map(([t,x,y,k],i)=>new fabric.Text(t,{left:W*x,top:H*y,fontSize:W*.045*k,fill:FLYER_PALETTE[i%FLYER_PALETTE.length],fontFamily:'Arial'})); }
    if(kind==='micro-dots') { for(let r=0;r<5;r++)for(let c=0;c<7;c++)objs.push(new fabric.Circle({left:W*.34+c*sw*2.2,top:H*.35+r*sw*2.2,radius:sw*(.35+((r+c)%3)*.16),fill:'#6C5CE7',opacity:.85})); }
    if(kind==='corner-brackets') { const x=W*.13,y=H*.25,w=W*.74,h=H*.48,l=W*.065; const segs=[[[x,y+l],[x,y]],[[x,y],[x+l,y]],[[x+w-l,y],[x+w,y]],[[x+w,y],[x+w,y+l]],[[x,y+h-l],[x,y+h]],[[x,y+h],[x+l,y+h]],[[x+w-l,y+h],[x+w,y+h]],[[x+w,y+h],[x+w,y+h-l]]]; objs=segs.map(([a,b])=>new fabric.Line([a[0],a[1],b[0],b[1]],{stroke:'#6C5CE7',strokeWidth:sw*2.5,strokeLineCap:'square',strokeUniform:true})); }
    if(kind==='accent-divider') { objs=[new fabric.Rect({left:W*.16,top:H*.48,width:W*.68,height:sw*1.4,fill:'#202033'}),new fabric.Rect({left:W*.16,top:H*.48-sw*2,width:W*.18,height:sw*5,fill:'#FF5C8A'}),new fabric.Circle({left:W*.82,top:H*.48-sw*2,radius:sw*2.5,fill:'#6C5CE7'})]; }
    if(kind==='burst-rays') { for(let i=0;i<16;i++){const a=i*Math.PI/8, x1=cx+Math.cos(a)*W*.11,y1=cy+Math.sin(a)*W*.11,x2=cx+Math.cos(a)*W*.24,y2=cy+Math.sin(a)*W*.24;objs.push(new fabric.Line([x1,y1,x2,y2],{stroke:FLYER_PALETTE[i%FLYER_PALETTE.length],strokeWidth:sw*(i%3+1),strokeLineCap:'round',strokeUniform:true}));} }
    if(kind==='plus-grid') { const startX=W*.37,startY=H*.35,step=sw*5.2,arm=sw*1.2; for(let r=0;r<5;r++)for(let c=0;c<5;c++){const x=startX+c*step,y=startY+r*step;objs.push(new fabric.Line([x-arm,y,x+arm,y],{stroke:'#6C5CE7',strokeWidth:sw*.8,strokeLineCap:'round',strokeUniform:true}));objs.push(new fabric.Line([x,y-arm,x,y+arm],{stroke:'#6C5CE7',strokeWidth:sw*.8,strokeLineCap:'round',strokeUniform:true}));} }
    if(kind==='squiggle') { const paths=[`M ${W*.12} ${H*.38} C ${W*.22} ${H*.22} ${W*.28} ${H*.54} ${W*.38} ${H*.38} S ${W*.55} ${H*.22} ${W*.65} ${H*.38} S ${W*.82} ${H*.54} ${W*.9} ${H*.34}`,`M ${W*.16} ${H*.62} Q ${W*.25} ${H*.48} ${W*.34} ${H*.62} T ${W*.52} ${H*.62} T ${W*.7} ${H*.62} T ${W*.88} ${H*.62}`]; objs=paths.map((path,i)=>new fabric.Path(path,{fill:'rgba(0,0,0,0)',stroke:FLYER_PALETTE[i],strokeWidth:sw*(i?1.2:1.8),strokeLineCap:'round',strokeLineJoin:'round',strokeUniform:true,objectCaching:false})); }
    if(kind==='botanical') { const stem=new fabric.Path(`M ${W*.5} ${H*.78} C ${W*.46} ${H*.58} ${W*.55} ${H*.4} ${W*.48} ${H*.2}`,{fill:'rgba(0,0,0,0)',stroke:'#27866B',strokeWidth:sw*1.5,strokeLineCap:'round',strokeUniform:true}); objs.push(stem); const leaves=[[.45,.62,-35],[.53,.52,35],[.44,.43,-35],[.52,.33,35],[.47,.25,-25]]; leaves.forEach(([x,y,a],i)=>{const leaf=new fabric.Ellipse({left:W*x,top:H*y,rx:W*.025,ry:H*.012,angle:a,fill:'rgba(39,134,107,0)',stroke:i%2?'#6C5CE7':'#27866B',strokeWidth:sw*1.15,strokeUniform:true});objs.push(leaf);}); }
    if(kind==='mini-stars') { const points=(cx0,cy0,outer,inner)=>Array.from({length:8},(_,i)=>{const a=-Math.PI/2+i*Math.PI/4,r=i%2?inner:outer;return{x:cx0+Math.cos(a)*r,y:cy0+Math.sin(a)*r};}); [[.24,.3,.04],[.72,.26,.028],[.68,.7,.05],[.32,.74,.025]].forEach(([x,y,r],i)=>objs.push(new fabric.Polygon(points(W*x,H*y,W*r,H*r*.42),{fill:FLYER_PALETTE[i%FLYER_PALETTE.length],stroke:null,objectCaching:false}))); }
    return flyerAddObjects(objs,kind.replaceAll('-',' '));
  }
}
document.querySelector('#designToolkit')?.addEventListener('click', async e => {
  const button=e.target.closest('[data-flyer-tool]'); if(!button) return;
  try { await flyerRunTool(button.dataset.flyerTool); } catch(err) { console.error('Flyer tool error:',err); toast('That design element could not be added. Please try again.', 'error'); }
});
const flyerTextureOpacity = $('#flyerTextureOpacity');
flyerTextureOpacity?.addEventListener('input', () => {
  const out = $('#flyerTextureOpacityValue'); if (out) out.textContent = `${flyerTextureOpacity.value}%`;
  const active=canvas.getActiveObject();if(active?.fvName?.toLowerCase().includes('paper grain')){active.set('opacity',Number(flyerTextureOpacity.value)/100);canvas.requestRenderAll();commit();}
});

/* Shared crisp SVG icon artwork. Outline, duotone and badge are styles of one icon, not separate libraries. */
const FLYER_ICON_PATHS={
 phone:'<path d="M7 3.5 4.8 5.7c-.8.8-.8 2.1-.2 3.1 3.2 5.2 7.4 9.4 12.6 12.6 1 .6 2.3.6 3.1-.2l2.2-2.2-4.1-4.1-2.5 1.6a15.4 15.4 0 0 1-5.1-5.1l1.6-2.5-4.1-4.1Z"/>',
 email:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
 location:'<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
 instagram:'<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.6 6.5h.01"/>',
 linkedin:'<path d="M5 9v10M5 5.5v.01M10 19v-6a4 4 0 0 1 8 0v6M10 10v9"/>',
 facebook:'<path d="M14.5 21v-8h2.8l.4-3h-3.2V8.1c0-.9.3-1.5 1.6-1.5h1.7V3.9c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3V10H8.3v3h2.8v8Z"/>',
 whatsapp:'<path d="M20.2 11.8a8.2 8.2 0 0 1-12.1 7.1L4 20l1.2-4A8.2 8.2 0 1 1 20.2 11.8Z"/><path d="M9 8.1c.2-.5.5-.5.8-.5h.5l.9 2.1-.8 1c.7 1.4 1.7 2.3 3.1 3l.9-.9 2.1 1c.2.1.3.3.2.6-.2.8-1 1.5-1.8 1.6-2.2.2-6.7-2.6-7.4-6.1-.2-.8.5-1.5 1.5-1.8Z"/>',
 tiktok:'<path d="M14 3v11.2a3.5 3.5 0 1 1-3-3.4V7.7a6.5 6.5 0 1 0 6 6.5V8.4c1.2 1 2.7 1.6 4 1.7V7c-3-.2-5-1.8-5.4-4Z"/>',
 youtube:'<rect x="2.5" y="5" width="19" height="14" rx="4"/><path d="m10 9 5 3-5 3Z"/>',
 globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18M7 14h3M7 17h7"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
 ticket:'<path d="M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4Z"/><path d="M13 6v2M13 11v2M13 16v2"/>',
 music:'<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
 camera:'<path d="M4 7h4l2-2h4l2 2h4v12H4Z"/><circle cx="12" cy="13" r="3.5"/>',
 shopping:'<path d="M4 8h16l-1 13H5Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
 truck:'<path d="M3 6h11v11H3Z"/><path d="M14 10h4l3 3v4h-7Z"/><circle cx="7" cy="19" r="1.7"/><circle cx="18" cy="19" r="1.7"/>',
 coffee:'<path d="M5 8h12v8a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4Z"/><path d="M17 10h2a2 2 0 1 1 0 4h-2M8 3v2M12 3v2"/>',
 graduation:'<path d="m2 9 10-5 10 5-10 5Z"/><path d="M6 11v5c4 3 8 3 12 0v-5M22 9v6"/>',
 heart:'<path d="M20.8 8.8c0 5-8.8 11-8.8 11s-8.8-6-8.8-11A4.8 4.8 0 0 1 12 6.1a4.8 4.8 0 0 1 8.8 2.7Z"/>',
 star:'<path d="m12 2.8 2.8 5.7 6.3.9-4.6 4.5 1.1 6.3-5.6-3-5.6 3 1.1-6.3L3 9.4l6.3-.9Z"/>',

 home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z"/>',
 building:'<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M9 7h2m2 0h2M9 11h2m2 0h2M9 15h2m2 0h2M10 21v-3h4v3"/>',
 map:'<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3Z"/><path d="M9 3v15m6-12v15"/>',
 user:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
 users:'<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
 briefcase:'<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18m-11 0v2h4v-2"/>',
 wallet:'<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 8h18m-5 5h5v4h-5a2 2 0 0 1 0-4Z"/>',
 card:'<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>',
 gift:'<rect x="3" y="9" width="18" height="12" rx="1"/><path d="M2 6h20v4H2zM12 6v15m0-15C8 6 6 4 7 2c3-1 5 2 5 4Zm0 0c4 0 6-2 5-4-3-1-5 2-5 4Z"/>',
 tag:'<path d="M20 13 13 20 3 10V3h7Z"/><circle cx="7.5" cy="7.5" r="1"/>',
 cake:'<path d="M4 12h16v8H4zM2 20h20M4 12c0-3 4-3 4-6 0 3 4 3 4 6 0-3 4-3 4-6 0 3 4 3 4 6M12 3v2"/>',
 pizza:'<path d="M3 5c6-4 12-4 18 0L12 22Z"/><circle cx="10" cy="9" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="11" cy="16" r="1.2"/>',
 car:'<path d="m5 11 2-5h10l2 5 2 2v5h-2v2h-3v-2H8v2H5v-2H3v-5Z"/><path d="M5 11h14M6 15h2m8 0h2"/>',
 plane:'<path d="m3 11 18-8-6 18-3-7-9-3Z"/><path d="m12 14 4-4"/>',
 bus:'<rect x="4" y="3" width="16" height="17" rx="3"/><path d="M4 11h16M8 20v2m8-2v2M8 7h2m4 0h2"/><circle cx="8" cy="16" r="1"/><circle cx="16" cy="16" r="1"/>',
 hotel:'<path d="M3 21V5h18v16M3 12h18M7 8h3v2H7zm7 0h3v2h-3zM8 21v-5h8v5"/>',
 award:'<circle cx="12" cy="8" r="6"/><path d="m8 13-2 9 6-3 6 3-2-9"/>',
 trophy:'<path d="M8 21h8m-4-4v4M7 4h10v6a5 5 0 0 1-10 0Zm0 2H3v2a4 4 0 0 0 4 4m10-6h4v2a4 4 0 0 1-4 4"/>',
 shield:'<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/>',
 leaf:'<path d="M20 4C10 4 4 8 4 15c0 3 2 5 5 5 7 0 11-6 11-16Z"/><path d="M3 21c4-5 8-8 14-12"/>',
 flower:'<path d="M12 12c-5-1-7-5-4-8 3-2 5 1 4 8Zm0 0c1-5 5-7 8-4 2 3-1 5-8 4Zm0 0c5 1 7 5 4 8-3 2-5-1-4-8Zm0 0c-1 5-5 7-8 4-2-3 1-5 8-4Z"/><circle cx="12" cy="12" r="2"/>',
 image:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
 video:'<rect x="3" y="5" width="13" height="14" rx="2"/><path d="m16 10 5-3v10l-5-3Z"/>',
 headphones:'<path d="M3 13v-2a9 9 0 0 1 18 0v2M3 13h4v7H5a2 2 0 0 1-2-2Zm18 0h-4v7h2a2 2 0 0 0 2-2Z"/>',
 microphone:'<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2m-7 9v3m-4 0h8"/>',
 play:'<circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4Z"/>',
 download:'<path d="M12 3v12m-5-5 5 5 5-5M4 20h16"/>',
 link:'<path d="M10 13a5 5 0 0 0 7.1 0l3-3A5 5 0 0 0 13 2.9l-1.7 1.7M14 11a5 5 0 0 0-7.1 0l-3 3A5 5 0 0 0 11 21.1l1.7-1.7"/>',
 sparkles:'<path d="m12 3 1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7Z M19 15l1 2.5 2.5 1-2.5 1L19 22l-1-2.5-2.5-1 2.5-1Z"/>',
 zap:'<path d="m13 2-3 9h7L9 22l2-9H5Z"/>',
 palette:'<path d="M12 3a9 9 0 1 0 0 18h1.5a2.5 2.5 0 0 0 1.8-4.3c-.7-.8-.2-2.2.9-2.2H19a2 2 0 0 0 2-2A9 9 0 0 0 12 3Z"/><circle cx="7.5" cy="10" r="1"/><circle cx="10" cy="6.5" r="1"/><circle cx="15" cy="7" r="1"/>',
 book:'<path d="M3 4h7a3 3 0 0 1 3 3v14a3 3 0 0 0-3-3H3Zm18 0h-7a3 3 0 0 0-3 3v14a3 3 0 0 1 3-3h7Z"/>',
 graduationCap:'<path d="m2 9 10-5 10 5-10 5Z"/><path d="M6 11v5c4 3 8 3 12 0v-5m4-2v6"/>',
 stethoscope:'<path d="M6 3v6a4 4 0 0 0 8 0V3M4 3h4m4 0h4m-6 10v2a5 5 0 0 0 10 0v-1"/><circle cx="18" cy="12" r="2"/>',
 dumbbell:'<path d="M3 9v6m4-9v12m10-12v12m4-9v6M7 12h10"/>',
 paw:'<ellipse cx="12" cy="16" rx="6" ry="5"/><circle cx="5" cy="8" r="2"/><circle cx="10" cy="5" r="2"/><circle cx="15" cy="5" r="2"/><circle cx="20" cy="8" r="2"/>',
 baby:'<circle cx="12" cy="12" r="9"/><path d="M8 10h.01M16 10h.01M9 16c2 2 4 2 6 0M8 3l-2-2m10 2 2-2"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
 moon:'<path d="M20 15.5A8.5 8.5 0 0 1 8.5 4 8.5 8.5 0 1 0 20 15.5Z"/>',
 cloud:'<path d="M5 18a4 4 0 1 1 1-7.9A6 6 0 0 1 18 9a4.5 4.5 0 1 1 1 9Z"/>',
 check:'<circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/>',
 arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
 settings:'<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.6-1.4-2.4 1.4-1.1a8 8 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.6a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.6 1.4 2.4-1.4 1.1a8 8 0 0 1 0 1.8Z"/>',
 wrench:'<path d="M14 6a5 5 0 0 0-6 6L3 17l4 4 5-5a5 5 0 0 0 6-6l-3 3-4-4Z"/>',
 pinterest:'<path d="M12 3a9 9 0 0 0-3.3 17.4c-.1-1.5 0-3 .4-4.4l1.1-4.7s-.3-.6-.3-1.5c0-1.4.8-2.4 1.8-2.4.9 0 1.3.7 1.3 1.5 0 .9-.6 2.3-.9 3.6-.3 1.1.5 2 1.6 2 1.9 0 3.3-2.4 3.3-5.2 0-2.2-1.5-3.8-4.1-3.8-3 0-4.8 2.2-4.8 4.6 0 .8.2 1.5.7 2 .2.2.2.3.1.6l-.2.8c-.1.3-.3.4-.6.3-1.3-.5-1.9-1.9-1.9-3.5 0-2.6 2.2-5.8 6.7-5.8 3.6 0 6 2.6 6 5.4 0 3.7-2.1 6.5-5.2 6.5-1 0-2-.6-2.3-1.2l-.7 2.7c-.2 1-.8 2-1.2 2.7A9 9 0 1 0 12 3Z"/>',
 telegram:'<path d="m3 11 18-7-4 17-5-5-3 3v-5Z"/><path d="m9 14 8-7"/>',
 discord:'<path d="M7 7c3-2 7-2 10 0l2 10c-2 2-4 3-7 3s-5-1-7-3Z"/><path d="M9 13h.01M15 13h.01M8 8l-2-2m10 2 2-2"/>',
 spotify:'<circle cx="12" cy="12" r="9"/><path d="M6.5 10c4-1 8-.5 11 1m-10 2c3.3-.8 6.4-.4 9 1m-8 2c2.4-.5 4.5-.2 6 1"/>',
 xSocial:'<path d="M4 4 20 20M20 4 4 20"/><path d="M4 4h4l12 16h-4Z"/>',
 qr:'<rect x="3" y="3" width="6" height="6"/><rect x="15" y="3" width="6" height="6"/><rect x="3" y="15" width="6" height="6"/><path d="M15 15h2v2h-2zM19 15h2v6h-6v-2M11 3v3M11 11h3v3h-3z"/>'
};
function flyerIconSvg(name,mode='line',accent='#6C5CE7'){
 const path=FLYER_ICON_PATHS[name]||FLYER_ICON_PATHS.star;
 const bg=mode==='line'?'':mode==='duotone'?`<circle cx="12" cy="12" r="10.5" fill="${accent}" opacity=".25"/>`:`<rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="${accent}"/>`;
 const stroke=mode==='badge'?'#FFFFFF':'#202033';
 return `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 24 24">${bg}<g fill="none" stroke="${stroke}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke">${path}</g></svg>`;
}
function addFlyerVectorIcon(name,mode='line'){
 const accent=$('#designIconColor')?.value||'#6C5CE7',svg=flyerIconSvg(name,mode,accent);
 return new Promise((resolve,reject)=>fabric.loadSVGFromString(svg,(objects,options)=>{
  if(!objects?.length)return reject(new Error('Icon SVG could not be parsed'));
  objects.forEach(o=>o.set({strokeUniform:true,objectCaching:false}));
  const group=fabric.util.groupSVGElements(objects,options),scale=Math.min(canvas.getWidth()*.105/group.width,canvas.getHeight()*.075/group.height);
  group.set({scaleX:scale,scaleY:scale,originX:'center',originY:'center',left:canvas.getWidth()/2,top:canvas.getHeight()/2,objectCaching:false});
  group.fvName=`${mode==='badge'?'Badge':mode==='duotone'?'Duotone':'Outline'} icon · ${name}`;
  endPreview();canvas.add(group);group.setCoords();canvas.setActiveObject(group);canvas.requestRenderAll();commit();renderProps();renderLayers();resolve(group);
 }));
}
window.FLOWVA_ICON_ART_READY=true;renderDesignIconGrid($('#designIconSearch')?.value||'');

/* --- text --- */
const TEXT_PRESETS = {
  heading: { text: 'Add a heading', fontSize: 110, fontWeight: 'bold', width: 800 },
  sub:     { text: 'Add a subheading', fontSize: 64, fontWeight: 'bold', width: 800 },
  body:    { text: 'Add a little bit of body text', fontSize: 38, fontWeight: 'normal', width: 700 },
};
function addText(kind, font) {
  endPreview();
  const p = TEXT_PRESETS[kind];
  const t = new fabric.Textbox(p.text, { fontFamily: font || 'Inter', fontSize: p.fontSize, fontWeight: p.fontWeight, fill: COLORS.dark, width: Math.min(p.width, canvas.getWidth() * 0.8), textAlign: 'left' });
  canvas.add(t); t.viewportCenter ? t.viewportCenter() : t.center(); t.setCoords(); canvas.setActiveObject(t); canvas.requestRenderAll();
}
const TEXT_EFFECT_PRESETS = {
  'neon-violet': { label: 'Neon Violet', fill: '#ffffff', stroke: '#c4b5fd', strokeWidth: 1.2, shadow: { color: '#8b5cf6', blur: 26, offsetX: 0, offsetY: 0 }, preview: 'color:#fff;text-shadow:0 0 3px #fff,0 0 8px #a78bfa,0 0 18px #8b5cf6,0 0 30px #7c3aed' },
  'neon-cyan': { label: 'Neon Cyan', fill: '#f0fdff', stroke: '#a5f3fc', strokeWidth: 1, shadow: { color: '#06b6d4', blur: 28, offsetX: 0, offsetY: 0 }, preview: 'color:#ecfeff;text-shadow:0 0 3px #fff,0 0 9px #67e8f9,0 0 20px #06b6d4,0 0 32px #0891b2' },
  'neon-pink': { label: 'Neon Pink', fill: '#fff1f7', stroke: '#fbcfe8', strokeWidth: 1, shadow: { color: '#ec4899', blur: 28, offsetX: 0, offsetY: 0 }, preview: 'color:#fff1f7;text-shadow:0 0 3px #fff,0 0 9px #f9a8d4,0 0 20px #ec4899,0 0 34px #be185d' },
  'neon-green': { label: 'Neon Green', fill: '#f0fdf4', stroke: '#bbf7d0', strokeWidth: 1, shadow: { color: '#22c55e', blur: 26, offsetX: 0, offsetY: 0 }, preview: 'color:#f0fdf4;text-shadow:0 0 3px #fff,0 0 9px #86efac,0 0 20px #22c55e,0 0 32px #15803d' },
  'electric-blue': { label: 'Electric Blue', fill: '#eff6ff', stroke: '#bfdbfe', strokeWidth: 1.2, shadow: { color: '#2563eb', blur: 30, offsetX: 0, offsetY: 0 }, preview: 'color:#eff6ff;text-shadow:0 0 4px #fff,0 0 10px #60a5fa,0 0 22px #2563eb,0 0 34px #1d4ed8' },
  'soft-halo': { label: 'Soft Halo', fill: '#ffffff', stroke: '#ffffff', strokeWidth: 0.5, shadow: { color: '#a78bfa', blur: 38, offsetX: 0, offsetY: 0 }, preview: 'color:#fff;text-shadow:0 0 10px #fff,0 0 22px #c4b5fd,0 0 36px #8b5cf6' },
  'gold-glow': { label: 'Gold Glow', fill: '#fff7d6', stroke: '#fcd34d', strokeWidth: 1.2, shadow: { color: '#f59e0b', blur: 24, offsetX: 0, offsetY: 0 }, preview: 'color:#fff7d6;text-shadow:0 0 4px #fff,0 0 12px #fcd34d,0 0 24px #f59e0b,0 0 34px #b45309' },
  'fire': { label: 'Fire', fill: '#fff1d6', stroke: '#fb923c', strokeWidth: 1.4, shadow: { color: '#ea580c', blur: 24, offsetX: 0, offsetY: 2 }, preview: 'color:#fff1d6;text-shadow:0 0 4px #fff,0 0 10px #facc15,0 0 20px #f97316,0 0 32px #dc2626' },
  'ice': { label: 'Ice Crystal', fill: '#f0f9ff', stroke: '#7dd3fc', strokeWidth: 1.4, shadow: { color: '#38bdf8', blur: 22, offsetX: 0, offsetY: 0 }, preview: 'color:#f0f9ff;text-shadow:0 0 4px #fff,0 0 10px #bae6fd,0 0 22px #38bdf8,0 0 32px #0284c7' },
  '3d-purple': { label: '3D Purple', fill: '#e9d5ff', stroke: '#7e22ce', strokeWidth: 1.5, shadow: { color: '#3b0764', blur: 0, offsetX: 0, offsetY: 7 }, preview: 'color:#e9d5ff;-webkit-text-stroke:1px #7e22ce;text-shadow:0 2px 0 #7e22ce,0 4px 0 #581c87,0 7px 0 #3b0764,0 10px 12px #2e1065' },
  '3d-gold': { label: '3D Gold', fill: '#fde68a', stroke: '#b45309', strokeWidth: 1.5, shadow: { color: '#78350f', blur: 0, offsetX: 0, offsetY: 7 }, preview: 'color:#fde68a;-webkit-text-stroke:1px #b45309;text-shadow:0 2px 0 #b45309,0 4px 0 #92400e,0 7px 0 #78350f,0 10px 12px #451a03' },
  'retro-pink': { label: 'Retro Pop', fill: '#fff1f2', stroke: '#be185d', strokeWidth: 2, shadow: { color: '#9d174d', blur: 0, offsetX: 4, offsetY: 5 }, preview: 'color:#fff1f2;-webkit-text-stroke:1px #be185d;text-shadow:3px 3px 0 #f472b6,6px 6px 0 #9d174d' },
  'chrome-blue': { label: 'Chrome Blue', fill: '#dbeafe', stroke: '#64748b', strokeWidth: 1.2, shadow: { color: '#1e3a8a', blur: 8, offsetX: 2, offsetY: 4 }, preview: 'color:#dbeafe;-webkit-text-stroke:1px #64748b;text-shadow:0 1px 0 #fff,0 3px 0 #93c5fd,0 5px 10px #1e3a8a' },
};
function renderTextEffectPanel() {
  const panel = $('#textEffectPanel');
  if (!panel) return;
  const active = canvas.getActiveObject();
  const activeTargets = active?.type === 'activeSelection' ? active.getObjects() : (active ? [active] : []);
  const textTargets = activeTargets.filter(obj => obj && /text/.test(obj.type));
  const hasText = textTargets.length > 0;
  const selectedPreset = textTargets.length === 1 ? textTargets[0].fvTextEffectPreset : '';
  panel.innerHTML = `<h4>Text effects</h4><p class="hint">${hasText ? 'Choose a look to apply to the selected text.' : 'Select a text object to apply one of these styles.'}</p><div class="text-effect-grid">${Object.entries(TEXT_EFFECT_PRESETS).map(([id, preset]) => `<button type="button" class="text-effect-option ${selectedPreset === id ? 'selected' : ''}" data-text-effect="${id}" ${hasText ? '' : 'disabled'} title="Apply ${esc(preset.label)}"><span class="text-effect-sample" style="${preset.preview}">A</span><small>${esc(preset.label)}</small></button>`).join('')}</div><button type="button" class="ghost wide text-effect-clear" data-text-effect-clear ${hasText ? '' : 'disabled'}>Remove text effect</button>`;
}
function applyTextEffectPreset(id) {
  const preset = TEXT_EFFECT_PRESETS[id];
  const active = canvas.getActiveObject();
  if (!preset || !active) return toast('Select a text object first');
  const targets = active.type === 'activeSelection' ? active.getObjects() : [active];
  const textTargets = targets.filter(obj => obj && /text/.test(obj.type));
  if (!textTargets.length) return toast('Select a text object to apply a text effect');
  textTargets.forEach(obj => {
    if (!obj.fvTextEffectPreset) {
      obj.fvTextEffectOriginalFill = obj.fill; obj.fvTextEffectOriginalStroke = obj.stroke || null;
      obj.fvTextEffectOriginalStrokeWidth = obj.strokeWidth || 0;
      obj.fvTextEffectOriginalShadow = obj.shadow?.toObject?.() || null;
    }
    obj.set({ fill: preset.fill, stroke: preset.stroke, strokeWidth: preset.strokeWidth,
      strokeLineJoin: 'round', shadow: new fabric.Shadow(preset.shadow) });
    obj.fvTextEffectPreset = id; obj.fvShadowPreset = 'glow'; obj.dirty = true; obj.initDimensions?.(); obj.setCoords();
  });
  canvas.requestRenderAll(); commit(); renderProps();
}
function clearTextEffectPreset() {
  const active = canvas.getActiveObject(); if (!active) return;
  const targets = active.type === 'activeSelection' ? active.getObjects() : [active];
  targets.filter(obj => obj && /text/.test(obj.type)).forEach(obj => {
    obj.set({ fill: obj.fvTextEffectOriginalFill ?? obj.fill, stroke: obj.fvTextEffectOriginalStroke ?? null,
      strokeWidth: obj.fvTextEffectOriginalStrokeWidth ?? 0,
      shadow: obj.fvTextEffectOriginalShadow ? new fabric.Shadow(obj.fvTextEffectOriginalShadow) : null });
    obj.fvTextEffectPreset = ''; obj.fvTextEffectOriginalFill = null; obj.fvTextEffectOriginalStroke = null;
    obj.fvTextEffectOriginalStrokeWidth = null; obj.fvTextEffectOriginalShadow = null; obj.fvShadowPreset = 'none'; obj.dirty = true;
  });
  canvas.requestRenderAll(); commit(); renderProps();
}
$$('.text-add').forEach(b => b.onclick = () => addText(b.dataset.text, 'Inter'));
function fontPickerOptions(filter = '', selected = '') {
  const q = String(filter || '').trim().toLowerCase();
  const names = [...new Set([...CONFIG.FONTS, ...[...customFontData.keys()].filter(name => !removedCustomFonts.has(name) || name === selected), ...(selected ? [selected] : [])])].filter(name => name.toLowerCase().includes(q));
  return names.length ? names.map(name => `<button type="button" class="font-picker-option ${name === selected ? 'selected' : ''}" data-font-choice="${esc(name)}"><span>${esc(name)}</span><small>${name === selected ? 'Selected' : (customFontData.has(name) ? 'Uploaded font' : 'Built-in font')}</small></button>`).join('') : '<div class="font-picker-empty">No matching fonts found.</div>';
}
function fontPickerMarkup(selected) {
  const family = selected || 'Inter';
  return `<div class="font-picker" data-font-picker><button type="button" class="font-picker-trigger" aria-expanded="false"><span class="font-picker-current" style="font-family:'${esc(family)}',sans-serif">${esc(family)}</span><i data-lucide="chevron-down"></i></button><div class="font-picker-menu" hidden><input class="font-picker-search" type="search" placeholder="Search local fonts…" autocomplete="off" aria-label="Search fonts"><div class="font-picker-options">${fontPickerOptions('', family)}</div></div></div>`;
}
function applyFontChoice(family) {
  loadFont(family).then(ok => {
    if (!ok) { toast(`${family} could not be loaded from the local font folder.`, 'error'); return; }
    const active = canvas.getActiveObject(); if (!active) return;
    const roots = active.type === 'activeSelection' ? active.getObjects() : [active];
    const targets = [...new Set(roots.flatMap(root => collectTextObjects(root)))];
    if (!targets.length) return toast('Select a text object first.','error');
    targets.forEach(target => { target.set('fontFamily', family); target.fvFontData = customFontData.get(family) || target.fvFontData || ''; target.initDimensions?.(); target.dirty = true; });
    canvas.requestRenderAll(); commit(); renderProps();
  });
}

/* --- uploads --- */
$('#btnUpload').onclick = () => $('#fileInput').click();
$('#btnAddAudio').onclick = () => $('#fileInput').click();
function fontArrayBufferToBase64(buffer){
 const bytes=new Uint8Array(buffer);let binary='';const chunk=0x8000;
 for(let i=0;i<bytes.length;i+=chunk)binary+=String.fromCharCode(...bytes.subarray(i,Math.min(i+chunk,bytes.length)));
 return btoa(binary);
}
async function uploadCustomFont(file){
 if(!file)return;
 const ext=(file.name.split('.').pop()||'').toLowerCase();
 if(!['ttf','otf','woff','woff2'].includes(ext))return toast('Choose a .TTF, .OTF, .WOFF or .WOFF2 font file.','error');
 if(file.size>12*1024*1024)return toast('Font files must be 12 MB or smaller.','error');
 let family=file.name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').replace(/\s+/g,' ').trim();
 if(!family)family='Uploaded Font';
 const original=family;let suffix=2;while(customFontData.has(family))family=`${original} ${suffix++}`;
 try{
   const buffer=await file.arrayBuffer();
   const face=new FontFace(family,buffer);
   await face.load();document.fonts.add(face);
   const data=fontArrayBufferToBase64(buffer);
   customFontFaces.set(family,face);customFontData.set(family,data);removedCustomFonts.delete(family);
   const active=canvas.getActiveObject();
   const roots=active?(active.type==='activeSelection'?active.getObjects():[active]):[];
   const hasText=roots.some(root=>collectTextObjects(root).length>0);
   const applied=hasText?applyFontToSelection(family,data):false;
   renderCustomFontLibrary();renderProps();
   if(applied)toast(`${family} applied. To reuse it, select another text object and choose it in Properties or Your uploaded fonts.`,'ok');
   else toast(`${family} uploaded. Select a text object, then choose it in Properties or Your uploaded fonts.`,'ok');
 }catch(error){console.error('Custom font upload failed:',error);toast('This font could not be loaded. Try another font file.','error');}
}
$('#uploadFontButton')?.addEventListener('click',()=>$('#customFontInput')?.click());
$('#customFontInput')?.addEventListener('change',async e=>{await uploadCustomFont(e.target.files?.[0]);e.target.value='';});

$('#fileInput').onchange = async e => { for (const f of e.target.files) await handleFile(f); e.target.value = ''; };
const dz = $('#dropZone');
['dragenter', 'dragover'].forEach(ev => document.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('over'); }));
['dragleave', 'drop'].forEach(ev => document.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('over'); }));
document.addEventListener('drop', async e => {
  if (canvas.wrapperEl?.contains(e.target)) {
    try {
      const pointer=canvas.getPointer(e);
      const placeholders=canvas.getObjects().filter(o=>o.fvFramePlaceholder).reverse();
      const hit=placeholders.find(o=>o.containsPoint(new fabric.Point(pointer.x,pointer.y)));
      if(hit) canvas.setActiveObject(hit);
    } catch (error) { console.warn('Could not identify a photo drop zone under the pointer.',error); }
  }
  for (const f of e.dataTransfer.files) await handleFile(f);
});
function renderUploads() {
  $('#uploadList').innerHTML = S.uploads.map((u, i) => `<button class="tile" data-up="${i}" title="${esc(u.name)}"><img src="${u.url}" alt=""></button>`).join('') || '<p class="hint">Nothing yet.</p>';
}
$('#uploadList').onclick = e => { const b = e.target.closest('[data-up]'); if (b) addImage(S.uploads[b.dataset.up].url, S.uploads[b.dataset.up].name); };

/* --- brand kit --- */
const saveBrand = () => { try { localStorage.setItem('flowva_brand', JSON.stringify(S.brand)); } catch {} };
function renderBrand() {
  $('#brandColors').innerHTML = S.brand.colors.map(c => `<button class="swatch" data-c="${c}" style="background:${c}" title="${c}"></button>`).join('');
  $('#logoList').innerHTML = S.brand.logos.map((u, i) => `<button class="tile" data-logo="${i}"><img src="${u}" alt="logo"></button>`).join('');
}
$('#brandColors').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; const o = canvas.getActiveObject();
  if (o && o.type !== 'activeSelection') { o.set(/text|path|rect|circle|polygon|triangle|group/.test(o.type) ? 'fill' : 'stroke', b.dataset.c); canvas.requestRenderAll(); commit(); renderProps(); }
  else { canvas.backgroundColor = b.dataset.c; canvas.requestRenderAll(); commit(); renderProps(); } };
$('#brandColors').oncontextmenu = e => { const b = e.target.closest('[data-c]'); if (!b) return; e.preventDefault(); S.brand.colors = S.brand.colors.filter(c => c !== b.dataset.c); saveBrand(); renderBrand(); };
$('#brandColorInput').onchange = e => { if (!S.brand.colors.includes(e.target.value)) S.brand.colors.push(e.target.value); saveBrand(); renderBrand(); };
$('#btnLogo').onclick = () => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*';
  i.onchange = () => { const fr = new FileReader(); fr.onload = () => { S.brand.logos.push(fr.result); saveBrand(); renderBrand(); addImage(fr.result, 'Logo'); }; fr.readAsDataURL(i.files[0]); }; i.click(); };
$('#logoList').onclick = e => { const b = e.target.closest('[data-logo]'); if (b) addImage(S.brand.logos[b.dataset.logo], 'Logo'); };

/* --- templates: loaded from the Flowva marketplace API (nothing is bundled with the editor) --- */
const safeHttp = u => { if (!u || typeof u !== 'string') return ''; try { const x = new URL(u, location.href); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };
const tplState = { items: [], loaded: false };
function renderTemplatePanel(msg) {
  const grid = $('#tplGrid');
  if (msg) { grid.innerHTML = `<p class="hint">${esc(msg)}</p>`; return; }
  grid.innerHTML = tplState.items.length ? tplState.items.map((t, i) => {
    const img = safeHttp(t.previewUrl);
    return `<button class="tpl" data-tpl="${i}"><div class="thumb"${img ? ` style="background-image:url('${esc(img)}');background-size:cover;background-position:center"` : ''}>${img ? '' : esc(t.title)}</div><div class="meta">${esc(t.title)}<small>${esc(t.category || 'Template')}</small></div></button>`;
  }).join('') : '<p class="hint">No templates available yet. Templates you own or that are free will appear here.</p>';
}
async function loadTemplatePanel() {
  if (!window.FlowvaAPI) return renderTemplatePanel('Templates are unavailable.');
  renderTemplatePanel('Loading templates…');
  try {
    const r = await FlowvaAPI.templates.list(); const d = r.data;
    tplState.items = (Array.isArray(d) ? d : (d && d.items) || []).filter(t => t && t.title && (t.sourceUrl || t.editUrl));
    tplState.loaded = true; renderTemplatePanel();
  } catch (e) { renderTemplatePanel(e.status === 401 ? 'Sign in to Flowva to use templates.' : 'Could not load templates. Check your connection.'); }
}
$('#tplGrid').onclick = async e => {
  const b = e.target.closest('[data-tpl]'); if (!b) return;
  const t = tplState.items[b.dataset.tpl]; if (!t) return;
  if (canvas.getObjects().length && !confirm('Replace the current design with this template?')) return;
  const src = safeHttp(t.sourceUrl);
  if (!src) { const edit = safeHttp(t.editUrl); if (edit) location.href = edit; return; }
  endPreview(); clearAll(); resetHistory();
  S.sourceUrl = src; await loadFromUrl(src);
  if (t.title && !$('#projectName').value.trim()) $('#projectName').value = t.title;
};

/* ---------------------------------------------------------------
   6. IMPORTING FILES (images, SVG, PSD, Lottie, video, audio)
---------------------------------------------------------------- */
async function handleFile(file) {
  const name = file.name.toLowerCase(), type = file.type;
  try {
    endPreview();
    if (name.endsWith('.psd')) return await addPSD(file);
    if (name.endsWith('.svg') || type === 'image/svg+xml') return await addSVGString(await file.text(), file.name);
    if (name.endsWith('.flowva') || name.endsWith('.json') || name.endsWith('.lottie')) {
      const j = JSON.parse(await file.text());
      if (j.layers && (j.fr || j.v)) return addLottie(j, file.name);
      if (j.format === 'flowva-project' && window.FlowvaProjectEngine) return openProject(FlowvaProjectEngine.unpackProject(j));
      if (j.objects) return openProject(j);
      return toast('Unknown JSON file', 'error');
    }
    if (type.startsWith('video/') || /\.(mp4|webm|mov)$/.test(name)) return addVideo(URL.createObjectURL(file), file.name, file.type, file);
    if (type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a)$/.test(name)) return addAudio(URL.createObjectURL(file), file.name, file.type, file);
    if (type.startsWith('image/')) { const url = URL.createObjectURL(file); S.uploads.unshift({ name: file.name, url }); renderUploads(); return addImage(url, file.name); }
    if (/\.(ai|eps)$/.test(name)) return toast('For Illustrator files: in Illustrator choose File → Save As → SVG, then upload the SVG.', 'error');
    if (/\.(aep|aet)$/.test(name)) return toast('For After Effects: export with the Bodymovin plugin as .json, then upload that file.', 'error');
    toast('Unsupported file type: ' + file.name, 'error');
  } catch (err) { console.error(err); toast('Could not open ' + file.name, 'error'); }
}
async function loadFromUrl(url) {
  try {
    showBusy('Loading file…', 30);
    const r = await fetch(url, { mode: 'cors' }); if (!r.ok) throw new Error(r.status);
    const blob = await r.blob(); const nm = decodeURIComponent(url.split('?')[0].split('/').pop() || 'file');
    await handleFile(new File([blob], nm, { type: blob.type }));
  } catch (e) { console.error(e); toast('Could not load the file from the link (the server must allow CORS).', 'error'); }
  hideBusy();
}

function addImage(src, name, extra) {
  loadImg(src).then(img => {
    if (!img || !img.width) return toast('Image failed to load', 'error');
    if (extra) Object.assign(img, extra);
    img.fvName = (name || 'Image').replace(/\.[^.]+$/, '');
    img.fvOriginalImageWidth = img.width; img.fvOriginalImageHeight = img.height; img.fvImageMask = 'none';
    const placeholder=canvas.getActiveObject();
    if(placeholder?.fvFramePlaceholder) flyerFillFramePlaceholder(img,placeholder);
    else placeCentered(img, 0.8);
  });
}
/* ---------------------------------------------------------------
   PHOTOS: free stock search without exposing any secret.
   - Pexels goes through YOUR Cloudflare Worker (config.js → PHOTO_PROXY_URL), which hides the
     API key and caches popular searches.
   - Openverse (openly licensed photos) needs no key and is called straight from the browser;
     its limits apply to each visitor, not to you.
---------------------------------------------------------------- */
const PHOTO_PROXY = String((window.FLOWVA_CONFIG && window.FLOWVA_CONFIG.PHOTO_PROXY_URL) || '').replace(/\/+$/, '');
const photos = { source: PHOTO_PROXY ? 'pexels' : 'openverse', q: '', page: 0, items: [], hasMore: false, busy: false, ctrl: null, cache: new Map() };
const PHOTO_SOURCES = {
  pexels:    { label: 'Pexels',    available: !!PHOTO_PROXY, note: 'Photos provided by <a href="https://www.pexels.com" target="_blank" rel="noopener noreferrer">Pexels</a>.' },
  openverse: { label: 'More photos', available: true, note: 'Openly licensed images via <a href="https://openverse.org" target="_blank" rel="noopener noreferrer">Openverse</a>. Some licences need the creator to be credited.' },
};
const photoUrl = u => safeHttp(u);

function renderPhotoSources() {
  const host = $('#photoSources'); if (!host) return;
  const list = Object.entries(PHOTO_SOURCES).filter(([, v]) => v.available);
  host.hidden = list.length < 2;
  host.innerHTML = list.map(([id, v]) => `<button type="button" data-photo-source="${id}" aria-pressed="${photos.source === id}">${esc(v.label)}</button>`).join('');
  $('#photoAttribution').innerHTML = PHOTO_SOURCES[photos.source].note;
}
function photoStatus(msg) { const el = $('#photoStatus'); if (el) el.textContent = msg || ''; }

async function fetchPhotoPage(source, q, page, signal) {
  const key = `${source}|${q.toLowerCase()}|${page}`;
  if (photos.cache.has(key)) return photos.cache.get(key);
  let out;
  if (source === 'pexels') {
    const r = await fetch(`${PHOTO_PROXY}/search?q=${encodeURIComponent(q)}&page=${page}`, { signal });
    if (r.status === 429) { const e = new Error('busy'); e.busy = true; throw e; }
    if (!r.ok) throw new Error('http ' + r.status);
    const d = await r.json();
    out = { hasMore: !!d.hasMore, items: (d.photos || []).map(p => ({
      id: 'px' + p.id, thumb: photoUrl(p.thumb), full: photoUrl(p.full), alt: p.alt || q, w: p.width, h: p.height,
      credit: p.credit ? `Photo by ${p.credit} on Pexels` : 'Photo from Pexels', creditUrl: photoUrl(p.pageUrl), source: 'pexels',
    })).filter(p => p.thumb && p.full) };
  } else {
    const api = new URL('https://api.openverse.org/v1/images/');
    api.searchParams.set('q', q); api.searchParams.set('page', String(page)); api.searchParams.set('page_size', '20');
    api.searchParams.set('license_type', 'commercial,modification'); api.searchParams.set('mature', 'false');
    const r = await fetch(api, { signal });
    if (r.status === 429) { const e = new Error('busy'); e.busy = true; throw e; }
    if (!r.ok) throw new Error('http ' + r.status);
    const d = await r.json();
    out = { hasMore: (d.page || page) < (d.page_count || 0), items: (d.results || []).map(p => ({
      id: 'ov' + p.id, thumb: photoUrl(p.thumbnail) || photoUrl(`https://api.openverse.org/v1/images/${encodeURIComponent(p.id)}/thumb/`),
      full: photoUrl(p.url), fallback: photoUrl(p.thumbnail), alt: p.title || q, w: p.width, h: p.height,
      credit: `${p.title ? '“' + p.title + '” ' : ''}${p.creator ? 'by ' + p.creator : ''} (${String(p.license || 'cc').toUpperCase()}${p.license_version ? ' ' + p.license_version : ''}) via Openverse`.trim(),
      creditUrl: photoUrl(p.foreign_landing_url), source: 'openverse',
    })).filter(p => p.thumb) };
  }
  photos.cache.set(key, out);
  if (photos.cache.size > 60) photos.cache.delete(photos.cache.keys().next().value);
  return out;
}

function renderPhotoGrid(append = 0) {
  const grid = $('#photoGrid'); if (!grid) return;
  const html = photos.items.slice(append).map((p, i) => {
    const idx = append + i;
    return `<button type="button" class="photo-item" data-photo="${idx}" title="${esc(p.alt)}"><img src="${esc(p.thumb)}" alt="${esc(p.alt)}" loading="lazy" decoding="async" referrerpolicy="no-referrer"><span class="photo-by">${esc(p.credit)}</span></button>`;
  }).join('');
  if (append) grid.insertAdjacentHTML('beforeend', html); else grid.innerHTML = html;
  $('#photoMore').hidden = !photos.hasMore;
}

async function searchPhotos(q, page = 1) {
  q = String(q || '').trim().replace(/\s+/g, ' ').slice(0, 80);
  if (q.length < 2) return photoStatus('Type at least 2 letters to search.');
  if (photos.busy && photos.ctrl) photos.ctrl.abort();
  photos.ctrl = new AbortController(); photos.busy = true;
  const source = photos.source;
  if (page === 1) { photos.items = []; photos.hasMore = false; $('#photoGrid').innerHTML = ''; $('#photoMore').hidden = true; }
  photoStatus('Searching…');
  try {
    const res = await fetchPhotoPage(source, q, page, photos.ctrl.signal);
    if (source !== photos.source) return;
    const before = photos.items.length;
    photos.q = q; photos.page = page; photos.hasMore = res.hasMore;
    photos.items = photos.items.concat(res.items);
    renderPhotoGrid(page === 1 ? 0 : before);
    photoStatus(photos.items.length ? '' : `No photos found for “${q}”. Try a simpler word.`);
  } catch (e) {
    if (e.name === 'AbortError') return;
    photoStatus(e.busy ? 'Photo search is busy right now. Please try again in a minute.' : 'Could not load photos. Check your connection and try again.');
  } finally { photos.busy = false; }
}

// Browsers only let a canvas be exported when the image allowed cross-origin use, so try each
// address with that setting and take the first one that really loads.
function probeImage(url, ms = 20000) {
  return new Promise(resolve => {
    const img = new Image(); let done = false;
    const end = ok => { if (!done) { done = true; clearTimeout(t); resolve(ok); } };
    const t = setTimeout(() => end(false), ms);
    img.crossOrigin = 'anonymous'; img.referrerPolicy = 'no-referrer';
    img.onload = () => end(!!img.naturalWidth); img.onerror = () => end(false);
    img.src = url;
  });
}
async function placePhoto(p) {
  showBusy('Adding photo…', 40);
  try {
    endPreview();
    const candidates = [p.full];
    if (p.source === 'pexels' && PHOTO_PROXY && p.full) candidates.push(`${PHOTO_PROXY}/image?u=${encodeURIComponent(p.full)}`);
    if (p.fallback) candidates.push(p.fallback);
    let src = '';
    for (const c of candidates) { if (c && await probeImage(c)) { src = c; break; } }
    if (!src) return toast('This photo could not be added. Try another one.', 'error');
    await new Promise(res => { addImage(src, p.alt || 'Photo', { fvCredit: p.credit + (p.creditUrl ? ' — ' + p.creditUrl : '') }); setTimeout(res, 0); });
  } finally { hideBusy(); }
}

function collectPhotoCredits() {
  const seen = new Set();
  const walk = o => { if (o.fvCredit) seen.add(o.fvCredit); (o._objects || []).forEach(walk); };
  canvas.getObjects().forEach(walk);
  return [...seen];
}
function refreshCreditsButton() { const b = $('#photoCopyCredits'); if (b) b.hidden = !collectPhotoCredits().length; }

(() => {
  const form = $('#photoForm'); if (!form) return;
  renderPhotoSources();
  form.addEventListener('submit', e => { e.preventDefault(); searchPhotos($('#photoQuery').value, 1); $('#photoQuery').blur(); });
  $('#photoSources').addEventListener('click', e => {
    const b = e.target.closest('[data-photo-source]'); if (!b || b.dataset.photoSource === photos.source) return;
    photos.source = b.dataset.photoSource; renderPhotoSources();
    if ($('#photoQuery').value.trim().length >= 2) searchPhotos($('#photoQuery').value, 1);
  });
  $('#photoGrid').addEventListener('click', e => {
    const b = e.target.closest('[data-photo]'); if (!b) return;
    const p = photos.items[+b.dataset.photo]; if (p) placePhoto(p);
  });
  $('#photoMore').addEventListener('click', () => searchPhotos(photos.q, photos.page + 1));
  $('#photoCopyCredits').addEventListener('click', async () => {
    const text = collectPhotoCredits().join('\n');
    try { await navigator.clipboard.writeText(text); toast('Photo credits copied.', 'ok'); }
    catch { toast('Could not copy. Select and copy the credits manually.', 'error'); }
  });
  canvas.on('object:added', refreshCreditsButton); canvas.on('object:removed', refreshCreditsButton);
})();

function addSVGString(str, name, ratio = 0.5) {
  return new Promise(res => fabric.loadSVGFromString(str, (objs, opts) => {
    if (!objs || !objs.length) { toast('SVG is empty or unsupported', 'error'); return res(); }
    const g = objs.length === 1 ? objs[0] : fabric.util.groupSVGElements(objs, opts);
    g.fvName = (name || 'Vector').replace(/\.svg$/i, ''); placeCentered(g, ratio); res();
  }));
}

/* --- PSD: every Photoshop layer becomes its own editable object --- */
async function addPSD(file) {
  if (!window.agPsd) return toast('PSD reader failed to load (check internet).', 'error');
  showBusy('Reading Photoshop file…', 20);
  await sleep(30);
  const psd = agPsd.readPsd(await file.arrayBuffer(), { skipCompositeImageData: true, skipThumbnail: true });
  clearAll(); resizeCanvas(psd.width, psd.height); canvas.backgroundColor = '#ffffff';
  const FONT_MAP = n => CONFIG.FONTS.find(f => (n || '').toLowerCase().replace(/[^a-z]/g, '').includes(f.toLowerCase().replace(/[^a-z]/g, ''))) || 'Inter';
  const BLEND = ['multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion'];
  const jobs = [];
  const walk = (nodes, hiddenParent) => (nodes || []).forEach(l => {
    if (l.children) return walk(l.children, hiddenParent || l.hidden);
    const hidden = hiddenParent || l.hidden;
    jobs.push((async () => {
      let obj = null;
      if (l.text && l.text.text) {                                  // text layer → editable text
        const st = (l.text.style || {}), sc = (l.text.transform && l.text.transform[3]) || 1, c = st.fillColor || { r: 0, g: 0, b: 0 };
        obj = new fabric.Textbox(l.text.text.replace(/\r/g, '\n'), {
          left: l.left, top: l.top, fontFamily: FONT_MAP(st.font && st.font.name), fontSize: Math.round((st.fontSize || 32) * sc),
          fill: `rgb(${Math.round(c.r)},${Math.round(c.g)},${Math.round(c.b)})`, width: Math.max(40, (l.right - l.left) + 20) });
      } else if (l.canvas) {                                         // pixel layer → image
        obj = await loadImg(await canvasToBlobURL(l.canvas)); if (!obj) return null;
        obj.set({ left: l.left, top: l.top });
      }
      if (!obj) return null;
      obj.fvName = l.name || 'Layer'; obj.set({ opacity: l.opacity ?? 1, visible: !hidden });
      const bm = (l.blendMode || '').replace(/ /g, '-'); if (BLEND.includes(bm)) obj.globalCompositeOperation = bm;
      return obj;
    })());
  });
  walk(psd.children, false);
  const objs = await Promise.all(jobs);                              // keep Photoshop's stacking order
  showBusy('Placing layers…', 80);
  objs.filter(Boolean).forEach(o => canvas.add(o));
  canvas.requestRenderAll(); resetHistory(); hideBusy();
  toast(`PSD opened with ${objs.filter(Boolean).length} editable layers`, 'ok');
}

/* --- Lottie (After Effects → Bodymovin JSON) --- */
function addLottie(data, name) {
  const sourceData = JSON.parse(JSON.stringify(data));
  const w = sourceData.w || 500, h = sourceData.h || 500, c = document.createElement('canvas'); c.width = w; c.height = h;
  const anim = lottie.loadAnimation({ renderer: 'canvas', loop: true, autoplay: true, animationData: JSON.parse(JSON.stringify(sourceData)), rendererSettings: { context: c.getContext('2d'), clearCanvas: true } });
  const img = new fabric.Image(c, { objectCaching: false });
  img.fvId = uid(); img.fvType = 'lottie'; img.fvName = (name || 'Animation').replace(/\.[^.]+$/, '');
  media[img.fvId] = { type: 'lottie', el: c, anim, animationData: sourceData, name: (name || 'Animation').replace(/\.[^.]+$/, '') };
  placeCentered(img, 0.7); startRenderLoop(); toast('Lottie animation added', 'ok');
}

/* --- Video (AI tools: Sora, Runway… give MP4) --- */
function addVideo(url, name, mime = '', sourceBlob = null) {
  const v = document.createElement('video');
  v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto'; v.crossOrigin = 'anonymous';
  v.onloadeddata = () => {
    v.currentTime = 0.05;
    const vw = v.videoWidth, vh = v.videoHeight;
    v.width = vw; v.height = vh;
    if (!canvas.getObjects().length) { const k = Math.min(1, 1920 / Math.max(vw, vh)); resizeCanvas(Math.round(vw * k), Math.round(vh * k)); }
    const dur = Math.max(1, Math.ceil(v.duration || 5));
    if (dur > tl.duration) { tl.duration = dur; $('#durInput').value = dur; }
    const img = new fabric.Image(v, { objectCaching: false, width: vw, height: vh });
    img.fvId = uid(); img.fvType = 'video'; img.fvName = name.replace(/\.[^.]+$/, ''); img.fvEnd = tl.duration;
    media[img.fvId] = { type: 'video', el: v, src: url, sourceBlob: sourceBlob instanceof Blob ? sourceBlob : null, name: name.replace(/\.[^.]+$/, ''), mime: mime || (v.currentSrc?.match(/\.webm/i) ? 'video/webm' : 'video/mp4') };
    const W = canvas.getWidth(), H = canvas.getHeight(), k = Math.max(W / vw, H / vh);
    img.set({ scaleX: k, scaleY: k, left: (W - vw * k) / 2, top: (H - vh * k) / 2 });
    canvas.add(img); canvas.sendToBack(img); canvas.setActiveObject(img);
    v.onseeked = () => canvas.requestRenderAll();
    toast('Video added at the bottom layer. Add text/logo on top, then Export → Video.', 'ok');
  };
  v.onerror = () => toast('This video format is not supported by your browser.', 'error');
  v.src = url; v.load();
}

/* --- Audio (music / voice-over, lives only on the timeline) --- */
function addAudio(url, name, mime = '', sourceBlob = null) {
  const el = new Audio(); el.preload = 'auto'; el.crossOrigin = 'anonymous';
  el.onloadedmetadata = () => {
    audioTracks.push({ id: uid(), name: name.replace(/\.[^.]+$/, ''), el, src: url, sourceBlob: sourceBlob instanceof Blob ? sourceBlob : null, mime: mime || (el.currentSrc?.match(/\.ogg/i) ? 'audio/ogg' : 'audio/mpeg'), start: 0, dur: el.duration || 10, node: null });
    renderTimeline(); toast('Audio added to the timeline', 'ok');
  };
  el.onerror = () => toast('Audio file not supported.', 'error');
  el.src = url; el.load();
}

/* continuous repaint only when a Lottie animation exists */
let loopOn = false;
function startRenderLoop() {
  if (loopOn) return; loopOn = true;
  (function loop() { if (Object.values(media).some(m => m.type === 'lottie')) canvas.requestRenderAll(); requestAnimationFrame(loop); })();
}

/* ---------------------------------------------------------------
   7. OBJECT ACTIONS (delete, copy, order, align, group…)
---------------------------------------------------------------- */
function clearAll() {
  S.restoring = true; canvas.discardActiveObject(); canvas.clear(); S.restoring = false;
  Object.values(media).forEach(m => { try { m.el.pause && m.el.pause(); m.anim && m.anim.destroy(); } catch {} });
  for (const k in media) delete media[k];
  audioTracks.splice(0).forEach(a => a.el.pause());
  canvas.backgroundColor = '#ffffff';
}
function deleteSel() { const a = canvas.getActiveObjects(); if (!a.length) return; endPreview(); canvas.discardActiveObject(); a.forEach(o => canvas.remove(o)); canvas.requestRenderAll(); }
function cloneObj(o, cb) {
  if (o.fvType === 'video' || o.fvType === 'lottie') return toast('Videos/animations cannot be duplicated — add the file again.', 'error');
  o.clone(c => { c.fvId = uid(); cb(c); }, PROPS);
}
function duplicate() {
  const o = canvas.getActiveObject(); if (!o) return; endPreview();
  cloneObj(o, c => {
    c.set({ left: o.left + 30, top: o.top + 30, evented: true });
    if (c.type === 'activeSelection') { c.canvas = canvas; c.forEachObject(x => { x.fvId = uid(); canvas.add(x); }); c.setCoords(); }
    else canvas.add(c);
    canvas.setActiveObject(c); canvas.requestRenderAll();
  });
}
const copy = () => { const o = canvas.getActiveObject(); if (o) cloneObj(o, c => S.clipboard = c); };
function paste() {
  if (!S.clipboard) return; endPreview();
  S.clipboard.clone(c => {
    canvas.discardActiveObject(); c.set({ left: c.left + 30, top: c.top + 30, evented: true });
    if (c.type === 'activeSelection') { c.canvas = canvas; c.forEachObject(x => { x.fvId = uid(); canvas.add(x); }); c.setCoords(); } else { c.fvId = uid(); canvas.add(c); }
    S.clipboard.top += 30; S.clipboard.left += 30; canvas.setActiveObject(c); canvas.requestRenderAll();
  }, PROPS);
}
function align(kind) {
  const o = canvas.getActiveObject(); if (!o) return; const r = o.getBoundingRect(true, true), W = canvas.getWidth(), H = canvas.getHeight();
  const d = { left: [-r.left, 0], center: [W / 2 - (r.left + r.width / 2), 0], right: [W - (r.left + r.width), 0],
              top: [0, -r.top], middle: [0, H / 2 - (r.top + r.height / 2)], bottom: [0, H - (r.top + r.height)] }[kind];
  o.set({ left: o.left + d[0], top: o.top + d[1] }); o.setCoords(); canvas.requestRenderAll(); canvas.fire('object:modified', { target: o }); syncFields();
}
function distribute(kind) {
  const active = canvas.getActiveObject(); if (!active || active.type !== 'activeSelection') return;
  const items = active.getObjects().slice(); if (items.length < 3) return;
  const horizontal = kind === 'horizontal';
  const boxes = items.map(o => ({ o, r: o.getBoundingRect(true, true) })).sort((a,b) => horizontal ? a.r.left-b.r.left : a.r.top-b.r.top);
  const first = boxes[0].r, last = boxes[boxes.length-1].r;
  const total = boxes.reduce((sum,x) => sum + (horizontal ? x.r.width : x.r.height), 0);
  const gap = ((horizontal ? last.left + last.width - first.left : last.top + last.height - first.top) - total) / (boxes.length - 1);
  let cursor = horizontal ? first.left : first.top;
  boxes.forEach(({o,r}) => { const delta = cursor - (horizontal ? r.left : r.top); if (horizontal) o.set('left', o.left + delta); else o.set('top', o.top + delta); cursor += (horizontal ? r.width : r.height) + gap; o.setCoords(); });
  canvas.requestRenderAll(); canvas.fire('object:modified', { target: active }); syncFields();
}
/* Background removal: self-hosted model, runs in a Web Worker, loaded only on first use (no cost to page load). */
let bgWorker = null, bgIdleTimer = null;
function bgRun(rgba, onProgress) {
  return new Promise((resolve, reject) => {
    clearTimeout(bgIdleTimer);
    if (!bgWorker) bgWorker = new Worker('vendor/bgremoval/worker.js');
    const w = bgWorker;
    const done = () => { bgIdleTimer = setTimeout(() => { w.terminate(); if (bgWorker === w) bgWorker = null; }, 120000); };
    w.onmessage = ({ data }) => {
      if (data.type === 'progress') onProgress(data.f, data.phase);
      else if (data.type === 'done') { done(); resolve(data.alpha); }
      else if (data.type === 'error') { w.terminate(); bgWorker = null; reject(new Error(data.message)); }
    };
    w.onerror = e => { w.terminate(); bgWorker = null; reject(new Error(e.message || 'Worker failed')); };
    w.postMessage({ rgba }, [rgba]);
  });
}
const canvasToDataUrl = c => new Promise((res, rej) => c.toBlob(b => {
  if (!b) return rej(new Error('Could not encode image'));
  const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(b);
}, 'image/png'));
function getOriginalImageSize(o) {
  const el = o?._originalElement || o?.getElement?.();
  const width = Number(o?.fvOriginalImageWidth) || Number(el?.naturalWidth || el?.width) || Number(o?.width) || 0;
  const height = Number(o?.fvOriginalImageHeight) || Number(el?.naturalHeight || el?.height) || Number(o?.height) || 0;
  if (o && width && height) { o.fvOriginalImageWidth = width; o.fvOriginalImageHeight = height; }
  return { width, height };
}
function restoreImageCrop(o, keepCenter = true) {
  const { width, height } = getOriginalImageSize(o); if (!width || !height) return false;
  const center = keepCenter ? o.getCenterPoint() : null;
  const currentX = Number(o.scaleX) || 1, currentY = Number(o.scaleY) || 1;
  const appliedX = Number(o.fvCropAppliedScaleX) || currentX, appliedY = Number(o.fvCropAppliedScaleY) || currentY;
  const baseX = Number(o.fvCropScaleX) || appliedX, baseY = Number(o.fvCropScaleY) || appliedY;
  o.set({ cropX: 0, cropY: 0, width, height, scaleX: currentX / appliedX * baseX, scaleY: currentY / appliedY * baseY });
  o.fvCropScaleX = o.fvCropScaleY = o.fvCropAppliedScaleX = o.fvCropAppliedScaleY = undefined;
  if (center) o.setPositionByOrigin(center, 'center', 'center');
  return true;
}
function applyImageCrop(o, ratio) {
  if (!o || o.type !== 'image' || o.fvType) return toast('Select a regular image first', 'error');
  const { width, height } = getOriginalImageSize(o); if (!width || !height) return toast('Image dimensions are unavailable', 'error');
  if (!o.fvCropScaleX) { o.fvCropScaleX = Number(o.scaleX) || 1; o.fvCropScaleY = Number(o.scaleY) || 1; }
  const currentCenter = o.getCenterPoint();
  const sourceRatio = width / height;
  const cropWidth = sourceRatio > ratio ? height * ratio : width;
  const cropHeight = sourceRatio > ratio ? height : width / ratio;
  o.set({ cropX: Math.max(0, (width - cropWidth) / 2), cropY: Math.max(0, (height - cropHeight) / 2), width: cropWidth, height: cropHeight });
  o.fvCropAppliedScaleX = Number(o.scaleX) || 1; o.fvCropAppliedScaleY = Number(o.scaleY) || 1;
  o.setPositionByOrigin(currentCenter, 'center', 'center'); o.setCoords(); canvas.requestRenderAll(); commit(); renderProps();
}
function applyImageMask(o, mask) {
  if (!o || o.type !== 'image' || o.fvType) return toast('Select a regular image first', 'error');
  let clipPath = null;
  if (mask !== 'none') {
    const w = Math.max(1, Number(o.width) || 1), h = Math.max(1, Number(o.height) || 1);
    // Fabric 5 clip paths are centered on the image's center. Keep caching enabled;
    // changing clipPath directly without dirtying the image leaves the previous mask cached.
    const base = { left: 0, top: 0, originX: 'center', originY: 'center', objectCaching: true };
    if (mask === 'circle') clipPath = new fabric.Circle({ ...base, radius: Math.min(w, h) / 2 });
    else if (mask === 'pill') clipPath = new fabric.Rect({ ...base, width:w, height:h, rx:Math.min(w,h)/2, ry:Math.min(w,h)/2 });
    else if (mask === 'arch' || mask === 'blob' || mask === 'starburst') clipPath = flyerFrameMask(`frame-${mask}`,w,h);
    else if (mask === 'ellipse') clipPath = new fabric.Ellipse({ ...base, rx: w / 2, ry: h / 2 });
    else if (mask === 'rounded') clipPath = new fabric.Rect({ ...base, width: w, height: h, rx: Math.min(w, h) * 0.12, ry: Math.min(w, h) * 0.12 });
    else if (mask === 'triangle') clipPath = new fabric.Triangle({ ...base, width: w, height: h });
    else if (mask === 'hexagon') {
      const points = Array.from({ length: 6 }, (_, i) => ({
        x: w / 2 + Math.cos((Math.PI / 3) * i - Math.PI / 2) * w / 2,
        y: h / 2 + Math.sin((Math.PI / 3) * i - Math.PI / 2) * h / 2,
      }));
      clipPath = new fabric.Polygon(points, base);
    } else return;
  }
  // Use Fabric's setter so cache invalidation runs; also force a fresh object cache
  // when switching between two non-null clip paths of the same image.
  o.set('clipPath', clipPath);
  if (clipPath) clipPath.dirty = true;
  o.fvImageMask = mask;
  o.dirty = true;
  o.setCoords();
  canvas.requestRenderAll();
  commit(); renderProps();
}

function fitImageToCanvas(o, mode) {
  if (!o || o.type !== 'image' || o.fvType) return toast('Select a regular image first', 'error');
  restoreImageCrop(o, true); o.clipPath = null; o.fvImageMask = 'none';
  const { width, height } = getOriginalImageSize(o); if (!width || !height) return;
  const W = canvas.getWidth(), H = canvas.getHeight();
  const scale = mode === 'fill' ? Math.max(W / width, H / height) : Math.min(W / width, H / height);
  o.set({ width, height, cropX: 0, cropY: 0, scaleX: scale, scaleY: scale, left: (W - width * scale) / 2, top: (H - height * scale) / 2 });
  o.setCoords(); canvas.requestRenderAll(); commit(); renderProps();
}
async function replaceImageSource(o, file) {
  if (!o || o.type !== 'image' || o.fvType) return toast('Select a regular image first', 'error');
  if (!file || !file.type.startsWith('image/')) return toast('Choose a valid image file', 'error');
  if (file.size > 50 * 1024 * 1024) return toast('Replacement images must be 50 MB or smaller', 'error');
  const url = URL.createObjectURL(file); imageObjectUrls.add(url);
  try {
    const replacement = await loadImg(url); if (!replacement?.width) throw new Error('The replacement image could not be decoded.');
    const center = o.getCenterPoint(), oldWidth = o.getScaledWidth(), oldHeight = o.getScaledHeight();
    const width = replacement.width, height = replacement.height;
    const scale = Math.min(oldWidth / width, oldHeight / height);
    o.setElement(replacement.getElement(), { width, height });
    o.set({ cropX: 0, cropY: 0, width, height, scaleX: scale, scaleY: scale, left: center.x - width * scale / 2, top: center.y - height * scale / 2, filters: [], clipPath: null });
    o.fvOriginalImageWidth = width; o.fvOriginalImageHeight = height; o.fvCropScaleX = o.fvCropScaleY = o.fvCropAppliedScaleX = o.fvCropAppliedScaleY = undefined;
    o.fvImageMask = 'none'; o.fvImageAdjustments = { ...DEFAULT_IMAGE_ADJUSTMENTS }; o.fvName = file.name.replace(/\.[^.]+$/, '') || o.fvName || 'Image';
    o.applyFilters(); o.setCoords(); canvas.setActiveObject(o); canvas.requestRenderAll(); commit(); renderProps();
    toast('Image replaced. Position, rotation and opacity were preserved.', 'ok');
  } catch (error) { console.error(error); imageObjectUrls.delete(url); URL.revokeObjectURL(url); toast(error.message || 'Could not replace image', 'error'); }
}
const DEFAULT_IMAGE_ADJUSTMENTS = Object.freeze({ brightness: 0, contrast: 0, saturation: 0, blur: 0, grayscale: false, sepia: false, invert: false });
const SEPIA_COLOR_MATRIX = [
  0.393, 0.769, 0.189, 0, 0,
  0.349, 0.686, 0.168, 0, 0,
  0.272, 0.534, 0.131, 0, 0,
  0, 0, 0, 1, 0,
];
function imageAdjustmentState(o) {
  if (o?.fvImageAdjustments) return { ...DEFAULT_IMAGE_ADJUSTMENTS, ...o.fvImageAdjustments };
  // Migrate images saved before the explicit adjustment state was introduced.
  const filters = o?.filters || [];
  const byType = type => filters.find(f => f?.type === type);
  return {
    ...DEFAULT_IMAGE_ADJUSTMENTS,
    brightness: Math.round((byType('Brightness')?.brightness || 0) * 100),
    contrast: Math.round((byType('Contrast')?.contrast || 0) * 100),
    saturation: Math.round(-(byType('Saturation')?.saturation || 0) * 100),
    blur: Math.round((byType('Blur')?.blur || 0) * 100),
    grayscale: !!byType('Grayscale'),
    invert: !!byType('Invert'),
  };
}
function applyImageAdjustments(o, patch = {}) {
  if (!o || o.type !== 'image') return;
  const state = { ...imageAdjustmentState(o), ...patch };
  o.fvImageAdjustments = state;
  const filters = [];
  if (state.brightness) filters.push(new fabric.Image.filters.Brightness({ brightness: state.brightness / 100 }));
  if (state.contrast) filters.push(new fabric.Image.filters.Contrast({ contrast: state.contrast / 100 }));
  if (state.saturation) filters.push(new fabric.Image.filters.Saturation({ saturation: -state.saturation / 100 }));
  if (state.blur) filters.push(new fabric.Image.filters.Blur({ blur: state.blur / 100 }));
  if (state.grayscale) filters.push(new fabric.Image.filters.Grayscale());
  if (state.sepia) filters.push(new fabric.Image.filters.ColorMatrix({ matrix: SEPIA_COLOR_MATRIX, colorsOnly: true }));
  if (state.invert) filters.push(new fabric.Image.filters.Invert());
  // Compact, ordered filter arrays avoid sparse slots (Fabric 5 iterates every slot).
  o.filters = filters;
  o.applyFilters();
  o.dirty = true;
  o.canvas?.requestRenderAll();
  return state;
}
function toggleImageEffect(o, effect) {
  if (!['grayscale', 'sepia', 'invert'].includes(effect)) return;
  const state = imageAdjustmentState(o);
  applyImageAdjustments(o, { [effect]: !state[effect] });
  commit(); renderProps();
}

const imageObjectUrls = new Set();
window.addEventListener('beforeunload', () => imageObjectUrls.forEach(url => URL.revokeObjectURL(url)));
async function removeBG(o, options = {}) {
  const { silent = false } = options;
  if (!o || o.type !== 'image' || o.fvType) { if(!silent)toast('Select a normal image first'); return false; }
  showBusy('Preparing image…', 5);
  try {
    const el = o._originalElement || o.getElement();
    const sw = el.naturalWidth || el.width, sh = el.naturalHeight || el.height;
    if (!sw || !sh) throw new Error('Image is not loaded yet');
    const k = Math.min(1, 4096 / Math.max(sw, sh)), W = Math.round(sw * k), H = Math.round(sh * k);
    const small = document.createElement('canvas'); small.width = small.height = 1024;
    const sctx = small.getContext('2d', { willReadFrequently: true });
    sctx.imageSmoothingQuality = 'high'; sctx.drawImage(el, 0, 0, 1024, 1024);
    const rgba = sctx.getImageData(0, 0, 1024, 1024).data.buffer;
    const alpha = await bgRun(rgba, (f, phase) => {
      if (phase === 'init') showBusy('Starting AI model…', 55);
      else if (phase === 'run') showBusy('Removing background…', 70);
      else showBusy(f < 1 ? `Loading AI model (first time only)… ${Math.round(f * 100)}%` : 'Loading AI model…', 5 + f * 45);
    });
    showBusy('Applying cut-out…', 90);
    sctx.putImageData(new ImageData(new Uint8ClampedArray(alpha), 1024, 1024), 0, 0);
    const out = document.createElement('canvas'); out.width = W; out.height = H;
    const octx = out.getContext('2d'); octx.imageSmoothingQuality = 'high';
    octx.drawImage(el, 0, 0, W, H);
    octx.globalCompositeOperation = 'destination-in'; octx.drawImage(small, 0, 0, W, H);
    const url = await canvasToDataUrl(out);
    await new Promise((resolve, reject) => {
      try {
        o.setSrc(url, () => {
          if (k < 1) o.set({ scaleX: o.scaleX / k, scaleY: o.scaleY / k });
          o.filters = []; o.fvImageAdjustments = { ...DEFAULT_IMAGE_ADJUSTMENTS }; o.dirty=true; o.setCoords();
          canvas.requestRenderAll(); commit(); renderProps(); hideBusy();
          if(!silent)toast('Background removed', 'ok');
          resolve();
        }, { crossOrigin: 'anonymous' });
      } catch(error) { reject(error); }
    });
    return true;
  } catch (e) {
    console.error(e); hideBusy(); toast('Background removal failed: ' + (e.message || 'unknown error'), 'error'); return false;
  }
}

function ungroupToIndependentCanvasObjects(group) {
  if(!group||group.type!=='group'||!Array.isArray(group._objects))return [];
  const index=canvas.getObjects().indexOf(group);
  if(index<0)return [];
  const children=group.getObjects().slice();
  // Fabric stores children in group-local coordinates. Restore their full canvas transforms
  // before removing the parent, then put each child back at the parent's original stack index.
  if(typeof group._restoreObjectsState==='function')group._restoreObjectsState();
  canvas.discardActiveObject();
  canvas.remove(group);
  children.forEach((child,i)=>{
    child.setCoords();
    canvas.insertAt(child,index+i);
    child.setCoords();
  });
  canvas.requestRenderAll();
  return children;
}

/* ---------------------------------------------------------------
   Editing text that lives inside a grouped block (starter blocks, templates, photo
   placeholders). Fabric 5 cannot type into a group child, so double-click / double-tap
   temporarily opens the block, edits the text piece, then groups it again exactly where
   it was. Without this, Backspace/Delete acted on the whole selected group and removed it.
---------------------------------------------------------------- */
function beginGroupTextEdit(group, pointer) {
  if (groupEdit || !group || group.type !== 'group' || group.fvLocked || S.restoring) return false;
  if (!collectTextObjects(group).length) return false;
  endPreview();
  const index = canvas.getObjects().indexOf(group);
  if (index < 0) return false;
  const meta = {};
  Object.keys(group).forEach(k => { if (k.startsWith('fv')) meta[k] = group[k]; });
  meta.opacity = group.opacity; meta.globalCompositeOperation = group.globalCompositeOperation;
  S.restoring = true;                       // no history entries / side re-tagging while reshuffling
  let pieces;
  try { pieces = ungroupToIndependentCanvasObjects(group); } finally { S.restoring = false; }
  if (!pieces.length) return false;
  pieces.forEach(p => p.setCoords());
  const hit = pieces.slice().reverse().find(p => /text/.test(p.type) && p.editable !== false && p.visible !== false &&
    p.containsPoint(pointer, null, true));
  groupEdit = { pieces, index, meta, text: hit || null };
  if (!hit) { endGroupTextEdit(); return false; }
  canvas.setActiveObject(hit);
  hit.enterEditing();
  hit.selectAll();
  canvas.requestRenderAll();
  return true;
}
function endGroupTextEdit() {
  const ge = groupEdit; if (!ge) return;
  groupEdit = null;
  const pieces = ge.pieces.filter(p => canvas.getObjects().includes(p));
  if (!pieces.length) { commit(); return; }
  S.restoring = true;
  let group;
  try {
    canvas.discardActiveObject();
    // Pieces are removed and re-grouped at their original stack position.
    const at = Math.min(canvas.getObjects().indexOf(pieces[0]), ge.index);
    pieces.forEach(p => canvas.remove(p));
    group = new fabric.Group(pieces, { subTargetCheck: true, interactive: true, objectCaching: false });
    Object.assign(group, ge.meta);
    canvas.insertAt(group, Math.max(0, Math.min(at, canvas.getObjects().length)), false);
    group.setCoords();
  } finally { S.restoring = false; }
  canvas.setActiveObject(group);
  canvas.requestRenderAll();
  commit(); renderProps(); renderLayers();
}
canvas.on('text:editing:exited', e => {
  if (groupEdit && e.target === groupEdit.text) setTimeout(endGroupTextEdit, 0);
});
// Mouse: native double-click. Touch: Fabric never fires dblclick, so detect a double tap.
canvas.on('mouse:dblclick', e => {
  const t = e.target; if (!t || t.type !== 'group') return;
  beginGroupTextEdit(t, canvas.getPointer(e.e));
});
let lastTap = null;
canvas.on('mouse:down', e => {
  const ev = e.e; if (!ev || !/^touch/.test(ev.type)) return;
  const p = canvas.getPointer(ev), now = Date.now();
  const isDouble = lastTap && now - lastTap.t < 380 && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < 40 / Math.max(S.zoom, 0.1);
  lastTap = isDouble ? null : { t: now, x: p.x, y: p.y };
  if (isDouble && e.target && e.target.type === 'group') {
    // Let Fabric finish this touch, then open the text for typing.
    setTimeout(() => beginGroupTextEdit(e.target, p), 0);
  }
});

function doAction(act) {
  const o = canvas.getActiveObject(); if (!o && !['undo'].includes(act)) return;
  switch (act) {
    case 'front': canvas.bringToFront(o); break; case 'forward': canvas.bringForward(o); break;
    case 'backward': canvas.sendBackwards(o); break; case 'back': canvas.sendToBack(o); break;
    case 'duplicate': return duplicate(); case 'delete': return deleteSel();
    case 'distribute-horizontal': return distribute('horizontal'); case 'distribute-vertical': return distribute('vertical');
    case 'flipX': o.set('flipX', !o.flipX); break; case 'flipY': o.set('flipY', !o.flipY); break;
    case 'lock': setLock(o, !o.fvLocked); renderProps(); break;
    case 'group': if (o.type === 'activeSelection') { const g = o.toGroup(); g.fvId = uid(); g.fvName = 'Group'; canvas.setActiveObject(g); } break;
    case 'edit-block':
      if (o.type === 'group' && (o.fvFlyerBlock || o.fvPosterBlock)) { const pieces=ungroupToIndependentCanvasObjects(o); toast(pieces.length ? 'Pieces are now independent. Select any one to edit it without moving the others.' : 'This block could not be opened for editing.','ok'); renderLayers(); }
      break;
    case 'ungroup': if (o.type === 'group') { const pieces=ungroupToIndependentCanvasObjects(o); if(pieces.length)toast('Ungrouped. Every piece keeps its canvas position and can be edited independently.','ok'); renderLayers(); } break;
    case 'bold': o.set('fontWeight', o.fontWeight === 'bold' ? 'normal' : 'bold'); break;
    case 'italic': o.set('fontStyle', o.fontStyle === 'italic' ? 'normal' : 'italic'); break;
    case 'underline': o.set('underline', !o.underline); break;
    case 'removebg': return removeBG(o);
    default: if (act.startsWith('align-')) return align(act.slice(6));
             if (act.startsWith('ta-')) o.set('textAlign', act.slice(3));
  }
  o.setCoords && o.setCoords(); canvas.requestRenderAll(); commit(); renderProps();
}

/* ---------------------------------------------------------------
   8. RIGHT PANEL: properties + layers
---------------------------------------------------------------- */
$$('.tab').forEach(t => t.onclick = () => {
  $$('.tab').forEach(x => x.classList.toggle('active', x === t));
  $('#propsPanel').classList.toggle('active', t.dataset.tab === 'props');
  $('#layersPanel').classList.toggle('active', t.dataset.tab === 'layers');
});
const ab = (act, ic, title, on) => `<button data-act="${act}" title="${title}" class="${on ? 'on' : ''} ${act === 'delete' ? 'danger' : ''}"><i data-lucide="${ic}"></i></button>`;
const numF = (label, prop, val, extra = '') => `<label class="f"><span>${label}</span><input type="number" data-prop="${prop}" value="${val}" ${extra}></label>`;
const colF = (label, prop, val) => `<label class="f"><span>${label}</span><input type="color" data-prop="${prop}" value="${toHex(val)}"></label>`;
const rngF = (label, prop, val, min, max, step = 1, attr = 'data-prop') => `<label class="f full"><span>${label}</span><input type="range" ${attr}="${prop}" min="${min}" max="${max}" step="${step}" value="${val}"></label>`;
const sec = (title, body) => `<div class="sec"><h5>${title}</h5>${body}</div>`;
const ANIMS = [['none', 'None'], ['fade', 'Fade in'], ['slideLeft', 'Slide from left'], ['slideUp', 'Slide up'], ['pop', 'Pop'], ['zoom', 'Zoom in']];

function getActivePhotoObject(){
 const active=canvas.getActiveObject();
 if(active?.type==='image'&&!active.fvType)return active;
 if(active?.type==='group'&&active.fvPhotoFrameGroup)return active.getObjects().find(o=>o.type==='image'&&!o.fvType)||null;
 return null;
}
function buildDuotoneMatrix(shadow,highlight,normalizeOffset=true){
 const rgb=hex=>{const h=String(hex||'#14213D').replace('#','');return[0,2,4].map(i=>parseInt(h.slice(i,i+2),16));};
 const dark=rgb(shadow),light=rgb(highlight),lum=[.299,.587,.114],matrix=[];
 for(let channel=0;channel<3;channel++){
   const delta=(light[channel]-dark[channel])/255;
   // Fabric 5 ColorMatrix offsets are normalized 0..1 (the filter multiplies them by 255).
   matrix.push(lum[0]*delta,lum[1]*delta,lum[2]*delta,0,normalizeOffset?dark[channel]/255:dark[channel]);
 }
 matrix.push(0,0,0,1,0);
 return matrix;
}
function sameColorMatrix(a,b){return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>Math.abs(Number(v)-Number(b[i]))<1e-7);}
function applyDuotoneToImage(obj,shadow,highlight,shouldCommit=true){
 if(!obj||obj.type!=='image'||obj.fvType){toast('Select a photo first.','error');return false;}
 const ColorMatrix=fabric?.Image?.filters?.ColorMatrix;
 if(typeof ColorMatrix!=='function'){toast('Duotone is unavailable in this editor build.','error');return false;}
 const next={shadow:shadow||'#14213D',highlight:highlight||'#FCA311'};
 const matrix=buildDuotoneMatrix(next.shadow,next.highlight);
 const previousFilters=(obj.filters||[]).slice(),previousDuotone=obj.fvDuotone;
 try{
   // Remove only the previous duotone matrix. Keep sepia and other image adjustments intact.
   const oldMatrices=previousDuotone?[buildDuotoneMatrix(previousDuotone.shadow,previousDuotone.highlight),buildDuotoneMatrix(previousDuotone.shadow,previousDuotone.highlight,false)]:[];
   obj.filters=(obj.filters||[]).filter(filter=>!(filter?.type==='ColorMatrix'&&oldMatrices.some(oldMatrix=>sameColorMatrix(filter.matrix,oldMatrix))));
   obj.filters.push(new ColorMatrix({matrix,colorsOnly:true}));
   obj.fvDuotone=next;
   obj.applyFilters();obj.dirty=true;obj.setCoords?.();canvas.requestRenderAll();
   if(shouldCommit)commit();
   return true;
 }catch(error){
   console.error('Duotone filter failed:',error);
   // Never leave the image with a partially-applied filter (or a blank render).
   obj.filters=previousFilters;obj.fvDuotone=previousDuotone;
   try{obj.applyFilters();}catch(restoreError){console.error('Could not restore previous image filters:',restoreError);}
   obj.dirty=true;canvas.requestRenderAll();
   toast('Duotone could not be applied to this image. Its previous appearance has been restored.','error');
   return false;
 }
}
function resetDuotoneOnImage(obj){
 if(!obj||obj.type!=='image'||obj.fvType)return;
 const previous=obj.fvDuotone;
 if(previous){const oldMatrices=[buildDuotoneMatrix(previous.shadow,previous.highlight),buildDuotoneMatrix(previous.shadow,previous.highlight,false)];obj.filters=(obj.filters||[]).filter(filter=>!(filter?.type==='ColorMatrix'&&oldMatrices.some(oldMatrix=>sameColorMatrix(filter.matrix,oldMatrix))));}
 obj.fvDuotone=null;
 try{obj.applyFilters();obj.dirty=true;canvas.requestRenderAll();commit();renderProps();}
 catch(error){console.error('Duotone reset failed:',error);toast('Could not reset this image treatment.','error');}
}

function renderProps() {
  renderTextEffectPanel();
  const el = $('#propsPanel'), o = canvas.getActiveObject();
  if (!o) {
    el.innerHTML = sec('Canvas', `<div class="fields">${numF('Width', 'cw', canvas.getWidth())}${numF('Height', 'ch', canvas.getHeight())}
      <button class="ghost wide" style="grid-column:1/-1" data-act="resize">Apply size</button>${colF('Background', 'cbg', canvas.backgroundColor || '#ffffff')}</div>`)
      + `<p class="hint">Click any object to edit it. Double-click text to type. Use Space to play the timeline.</p>`;
    return icons();
  }
  const multi = o.type === 'activeSelection', isText = /text/.test(o.type), isImg = o.type === 'image' && !o.fvType && !o.fvQrConfig, isMedia = !!o.fvType;
  let h = sec('Arrange',
    `<div class="btnrow">${ab('front', 'bring-to-front', 'Bring to front')}${ab('forward', 'arrow-up', 'Forward')}${ab('backward', 'arrow-down', 'Backward')}${ab('back', 'send-to-back', 'Send to back')}
    ${ab('duplicate', 'copy', 'Duplicate (Ctrl+D)')}${ab('lock', o.fvLocked ? 'lock' : 'unlock', 'Lock / unlock', o.fvLocked)}${ab('flipX', 'flip-horizontal', 'Flip horizontal')}${ab('flipY', 'flip-vertical', 'Flip vertical')}
    ${multi ? ab('group', 'group', 'Group') : ''}${o.type === 'group' && (o.fvFlyerBlock || o.fvPosterBlock) ? ab('edit-block', 'pencil-ruler', 'Edit pieces') : ''}${o.type === 'group' ? ab('ungroup', 'ungroup', 'Ungroup') : ''}${ab('delete', 'trash-2', 'Delete (Del)')}</div>`);
  h += sec('Align to canvas',
    `<div class="btnrow">${ab('align-left', 'align-start-vertical', 'Left')}${ab('align-center', 'align-center-vertical', 'Center')}${ab('align-right', 'align-end-vertical', 'Right')}
    ${ab('align-top', 'align-start-horizontal', 'Top')}${ab('align-middle', 'align-center-horizontal', 'Middle')}${ab('align-bottom', 'align-end-horizontal', 'Bottom')}</div>`);
  if (multi && o.getObjects().length >= 3) h += sec('Distribute selected objects',
    `<div class="btnrow">${ab('distribute-horizontal', 'align-horizontal-distribute-center', 'Horizontal')}${ab('distribute-vertical', 'align-vertical-distribute-center', 'Vertical')}</div><p class="hint">Evenly space three or more selected objects between the outermost objects.</p>`);
  h += sec('Position & size',
    `<div class="fields">${numF('X', 'left', round(o.left))}${numF('Y', 'top', round(o.top))}${numF('Width', 'width', round(o.getScaledWidth()))}${isText ? '' : numF('Height', 'height', round(o.getScaledHeight()))}
    ${numF('Rotate °', 'angle', round(o.angle || 0))}</div>`);
  const styleTarget = multi ? (o.getObjects()[0] || o) : o;
  {
    let ap = multi ? '<p class="hint">Appearance changes apply to every selected object.</p>' : '';
    ap += rngF('Opacity %', 'opacity', Math.round((styleTarget.opacity ?? 1) * 100), 0, 100);
    if (!isImg && !isMedia) {
      const type=styleTarget.type, isLine=type==='line';
      const fillTypes=['rect','circle','ellipse','triangle','polygon','path','textbox','text','i-text'];
      const strokeTypes=['rect','circle','ellipse','triangle','polygon','path','line','textbox','text','i-text'];
      const canFill=!multi&&fillTypes.includes(type), canStroke=!multi&&strokeTypes.includes(type);
      if(canFill||canStroke){
        let fields='<div class="fields" style="margin-top:8px">';
        if(canFill)fields+=colF(isText?'Text color':'Fill','fill',typeof styleTarget.fill==='string'?styleTarget.fill:COLORS.purple);
        if(canStroke)fields+=colF(isLine?'Line color':'Outline','stroke',styleTarget.stroke||'#000000')+numF('Outline width','strokeWidth',styleTarget.strokeWidth||0,'min="0" max="80" step="0.5"');
        fields+='</div>';ap+=fields;
      }
      if(!multi&&['rect','circle','ellipse','triangle','polygon','path','line'].includes(type)) {
        ap += `<div class="fields" style="margin-top:8px">${canStroke?`<label class="f"><span>Outline style</span><select data-prop="strokeStyle"><option value="solid" ${!styleTarget.strokeDashArray?.length?'selected':''}>Solid</option><option value="dashed" ${styleTarget.strokeDashArray?.[0]===14?'selected':''}>Dashed</option><option value="dotted" ${styleTarget.strokeDashArray?.[0]===2?'selected':''}>Dotted</option></select></label>`:'<div></div>'}${type==='rect'?numF('Corner radius','rx',styleTarget.rx||0,'min="0" max="200"'):'<div></div>'}</div>`;
      }
      const shadow = styleTarget.shadow;
      const shadowValue = styleTarget.fvShadowPreset || (shadow ? 'custom' : 'none');
      const shadowColor = typeof shadow?.color === 'string' && /^#[0-9a-f]{6}$/i.test(shadow.color) ? shadow.color : '#202033';
      ap += `<div class="fields effect-fields" style="margin-top:8px"><label class="f full"><span>Shadow effect</span><select data-prop="shadowPreset"><option value="none" ${shadowValue === 'none' ? 'selected' : ''}>None</option><option value="soft" ${shadowValue === 'soft' ? 'selected' : ''}>Soft shadow</option><option value="lift" ${shadowValue === 'lift' ? 'selected' : ''}>Lifted</option><option value="strong" ${shadowValue === 'strong' ? 'selected' : ''}>Strong shadow</option><option value="glow" ${shadowValue === 'glow' ? 'selected' : ''}>Glow</option><option value="custom" ${shadowValue === 'custom' ? 'selected' : ''}>Custom</option></select></label>${colF('Shadow color', 'shadowColor', shadowColor)}${numF('Blur', 'shadowBlur', shadow?.blur ?? 18, 'min="0" max="100"')}${numF('Offset X', 'shadowOffsetX', shadow?.offsetX ?? 0, 'min="-100" max="100"')}${numF('Offset Y', 'shadowOffsetY', shadow?.offsetY ?? 8, 'min="-100" max="100"')}</div>`;
    }
    h += sec('Appearance & effects', ap);
  }
  if (isText) h += sec('Text styling',
    `<div class="fields"><label class="f full"><span>Font family · local library</span>${fontPickerMarkup(o.fontFamily)}</label>
    ${numF('Size', 'fontSize', round(o.fontSize), 'min="4"')}${numF('Line height', 'lineHeight', round(o.lineHeight || 1.16, 2), 'step="0.05"')}${numF('Letter space', 'charSpacing', round(o.charSpacing || 0))}</div>
    <div class="btnrow" style="margin-top:8px">${ab('bold', 'bold', 'Bold', o.fontWeight === 'bold')}${ab('italic', 'italic', 'Italic', o.fontStyle === 'italic')}${ab('underline', 'underline', 'Underline', o.underline)}
    ${ab('ta-left', 'align-left', 'Left', o.textAlign === 'left')}${ab('ta-center', 'align-center', 'Center', o.textAlign === 'center')}${ab('ta-right', 'align-right', 'Right', o.textAlign === 'right')}</div>`);
  if (isImg) {
    const adj = imageAdjustmentState(o);
    const effectOn = key => !!adj[key];
    const mask = o.fvImageMask || 'none';
    h += sec('Image composition', `<div class="image-tool-group"><span class="image-tool-label">Fit on canvas</span><div class="image-tool-grid two">
        <button type="button" class="ghost" data-image-action="fit">Fit</button><button type="button" class="ghost" data-image-action="fill">Fill</button></div></div>
      <div class="image-tool-group"><span class="image-tool-label">Crop frame</span><div class="image-tool-grid three">
        <button type="button" class="ghost" data-image-crop="1">Square 1:1</button><button type="button" class="ghost" data-image-crop="0.8">Portrait 4:5</button><button type="button" class="ghost" data-image-crop="1.7777778">Landscape 16:9</button></div>
        <button type="button" class="ghost wide" data-image-action="reset-crop">Reset crop</button></div>
      <div class="image-tool-grid two"><button type="button" class="ghost" data-image-action="replace">Replace image</button><button type="button" class="ghost" data-act="removebg"><i data-lucide="scissors"></i> Remove background</button></div>
      <div class="image-tool-group duotone-controls"><span class="image-tool-label">Duotone</span>
        <div class="fields"><label class="f"><span>Shadows</span><input type="color" data-duotone-color="shadow" value="${o.fvDuotone?.shadow||'#14213D'}"></label><label class="f"><span>Highlights</span><input type="color" data-duotone-color="highlight" value="${o.fvDuotone?.highlight||'#FCA311'}"></label></div>
        <div class="image-tool-grid two"><button type="button" class="ghost" data-image-action="apply-duotone">Apply / update</button><button type="button" class="ghost" data-image-action="reset-duotone">Reset</button></div>
      </div>
      <input type="file" accept="image/*" data-image-replace-input hidden />
      <div class="fields" style="margin-top:10px">${rngF('Brightness', 'brightness', adj.brightness, -100, 100, 1, 'data-filter')}${rngF('Contrast', 'contrast', adj.contrast, -100, 100, 1, 'data-filter')}
      ${rngF('Saturation', 'saturation', adj.saturation, -100, 100, 1, 'data-filter')}${rngF('Blur', 'blur', adj.blur, 0, 100, 1, 'data-filter')}</div>
      <div class="image-tool-group"><span class="image-tool-label">Quick looks</span><div class="image-tool-grid three">
        <button type="button" class="ghost ${effectOn('grayscale') ? 'on' : ''}" data-image-effect="grayscale">B&amp;W</button><button type="button" class="ghost ${effectOn('sepia') ? 'on' : ''}" data-image-effect="sepia">Sepia</button><button type="button" class="ghost ${effectOn('invert') ? 'on' : ''}" data-image-effect="invert">Invert</button></div>
        <button type="button" class="ghost wide" data-image-action="reset-adjustments">Reset adjustments</button></div>`);
  }
  if(!isImg&&o.type==='group'&&o.fvPhotoFrameGroup){
    const photo=o.getObjects().find(child=>child.type==='image');
    if(photo)h+=sec('Photo treatment',`<div class="fields"><label class="f"><span>Shadows</span><input type="color" data-duotone-color="shadow" value="${photo.fvDuotone?.shadow||'#14213D'}"></label><label class="f"><span>Highlights</span><input type="color" data-duotone-color="highlight" value="${photo.fvDuotone?.highlight||'#FCA311'}"></label></div><div class="image-tool-grid two"><button type="button" class="ghost" data-image-action="apply-duotone">Apply / update</button><button type="button" class="ghost" data-image-action="reset-duotone">Reset</button></div>`);
  }
  if (!multi && o.fvQrConfig) {
    const qr = o.fvQrConfig;
    h += sec('QR code destination & print settings', `<label class="f full"><span>Destination URL</span><input type="text" data-qr-prop="url" value="${esc(qr.url || '')}" maxlength="2000"></label>
      <div class="fields" style="margin-top:8px">${colF('Foreground','qrForeground',qr.foreground || '#111111').replace('data-prop="qrForeground"','data-qr-prop="foreground"')}${colF('Background','qrBackground',qr.background || '#ffffff').replace('data-prop="qrBackground"','data-qr-prop="background"')}</div>
      <label class="f full"><span>Error correction</span><select data-qr-prop="correction"><option value="L" ${qr.correction==='L'?'selected':''}>Low · 7%</option><option value="M" ${qr.correction==='M'?'selected':''}>Medium · 15%</option><option value="Q" ${qr.correction==='Q'?'selected':''}>Quartile · 25%</option><option value="H" ${qr.correction==='H'?'selected':''}>High · 30%</option></select></label>
      <div class="btnrow" style="margin-top:8px"><button type="button" class="ghost" data-qr-update>Update QR</button><button type="button" class="ghost" data-qr-edit>Preview / test</button></div>
      <p class="hint">This QR is a grouped vector object with a clear four-module quiet zone. Changing its destination or colours rebuilds the vector paths. Keep it large enough for the final print size.</p>`);
  }
  if (!multi && document.body.classList.contains('timeline-enabled')) h += sec('Animation & timing (video workspace)',
    `<div class="fields"><label class="f full"><span>Entrance animation</span><select data-prop="fvAnim">${ANIMS.map(a => `<option value="${a[0]}" ${a[0] === o.fvAnim ? 'selected' : ''}>${a[1]}</option>`).join('')}</select></label>
    ${numF('Appears at (s)', 'fvStart', round(o.fvStart || 0, 1), 'min="0" step="0.1"')}${numF('Disappears at (s)', 'fvEnd', round(o.fvEnd ?? tl.duration, 1), 'min="0" step="0.1"')}</div>`);
  el.innerHTML = h; icons();
}
function syncFields() {
  const o = canvas.getActiveObject(); if (!o) return;
  const v = { left: o.left, top: o.top, width: o.getScaledWidth(), height: o.getScaledHeight(), angle: o.angle || 0 };
  Object.entries(v).forEach(([k, val]) => { const i = $(`#propsPanel [data-prop="${k}"]`); if (i && document.activeElement !== i) i.value = round(val); });
}
function applyField(t) {
  const p = t.dataset.prop; let v = t.type === 'number' || t.type === 'range' ? parseFloat(t.value) : t.value;
  if (t.type !== 'color' && t.tagName !== 'SELECT' && Number.isNaN(v)) return;
  if (p === 'cbg') { canvas.backgroundColor = v; canvas.requestRenderAll(); return; }
  if (p === 'cw' || p === 'ch') return;
  const active = canvas.getActiveObject(); if (!active) return;
  const targets = active.type === 'activeSelection' ? active.getObjects() : [active];
  const isText = /text/.test(active.type);
  const applyToTargets = fn => targets.forEach(target => { fn(target); target.setCoords?.(); });
  switch (p) {
    case 'opacity': applyToTargets(target => target.set('opacity', v / 100)); break;
    case 'width': if (isText) active.set('width', Math.max(20, v)); else active.set('scaleX', v / active.width); break;
    case 'height': if (!isText) active.set('scaleY', v / active.height); break;
    case 'rx': applyToTargets(target => target.set({ rx: v, ry: v })); break;
    case 'strokeStyle': {
      const dash = v === 'dashed' ? [14, 9] : v === 'dotted' ? [2, 7] : null;
      applyToTargets(target => target.set({ strokeDashArray: dash, strokeLineCap: v === 'dotted' ? 'round' : 'butt' })); break;
    }
    case 'shadowPreset': {
      const presets = {
        none: null,
        soft: { color: 'rgba(25, 22, 48, 0.22)', blur: 18, offsetX: 0, offsetY: 8 },
        lift: { color: 'rgba(25, 22, 48, 0.28)', blur: 28, offsetX: 0, offsetY: 14 },
        strong: { color: 'rgba(12, 10, 24, 0.42)', blur: 10, offsetX: 5, offsetY: 8 },
        glow: { color: 'rgba(108, 92, 231, 0.68)', blur: 24, offsetX: 0, offsetY: 0 },
      };
      applyToTargets(target => {
        target.fvShadowPreset = v;
        if (/text/.test(target.type) && v !== 'glow') target.fvTextEffectPreset = '';
        if (v === 'custom') {
          if (!target.shadow) target.set('shadow', new fabric.Shadow({ color: 'rgba(25,22,48,.25)', blur: 18, offsetX: 0, offsetY: 8 }));
        } else target.set('shadow', presets[v] ? new fabric.Shadow(presets[v]) : null);
      }); break;
    }
    case 'shadowColor': case 'shadowBlur': case 'shadowOffsetX': case 'shadowOffsetY':
      applyToTargets(target => {
        const old = target.shadow || new fabric.Shadow({ color: '#202033', blur: 18, offsetX: 0, offsetY: 8 });
        const settings = { color: old.color || '#202033', blur: old.blur || 0, offsetX: old.offsetX || 0, offsetY: old.offsetY || 0 };
        settings[p.replace('shadow', '').replace(/^./, c => c.toLowerCase())] = v;
        target.set('shadow', new fabric.Shadow(settings)); target.fvShadowPreset = 'custom'; if (/text/.test(target.type)) target.fvTextEffectPreset = '';
      }); break;
    case 'fontFamily': loadFont(v).then(() => { applyToTargets(target => { if (/text/.test(target.type)) { target.set('fontFamily', v); target.fvFontData = customFontData.get(v) || '';  target.initDimensions?.(); } }); canvas.requestRenderAll(); commit(); }); return;
    case 'fvAnim': active.set(p, v); renderTimeline(); return;
    case 'fvStart': case 'fvEnd': active.set(p, clamp(v, 0, tl.duration)); renderTimeline(); return;
    default: applyToTargets(target => target.set(p, v));
  }
  canvas.requestRenderAll();
}

const pendingImageFilterValues = new Map();
let imageFilterFrame = 0, lastImageFilterAt = 0, imageFilterTimer = 0;
function flushImageFilterPreview(force = false) {
  imageFilterFrame = 0; imageFilterTimer = 0;
  const now = performance.now(), wait = force ? 0 : Math.max(0, 70 - (now - lastImageFilterAt));
  if (wait > 0) { clearTimeout(imageFilterTimer); imageFilterTimer = setTimeout(flushImageFilterPreview, wait); return; }
  const o = canvas.getActiveObject();
  if (!o || o.type !== 'image' || !pendingImageFilterValues.size) { pendingImageFilterValues.clear(); return; }
  const patch = Object.fromEntries(pendingImageFilterValues); pendingImageFilterValues.clear();
  lastImageFilterAt = performance.now();
  applyImageAdjustments(o, patch);
}
function applyFilter(t) {
  const o = canvas.getActiveObject(); if (!o || o.type !== 'image') return;
  const key = t.dataset.filter;
  if (!['brightness', 'contrast', 'saturation', 'blur'].includes(key)) return;
  const value = clamp(parseFloat(t.value) || 0, key === 'blur' ? 0 : -100, 100);
  pendingImageFilterValues.set(key, value);
  if (!imageFilterFrame && !imageFilterTimer) imageFilterFrame = requestAnimationFrame(flushImageFilterPreview);
}

const pp = $('#propsPanel');
pp.addEventListener('input', e => { if (e.target.dataset.qrProp) { return; } else if (e.target.dataset.duotoneColor) { const photo=getActivePhotoObject(); if(photo){ const shadow=pp.querySelector('[data-duotone-color=shadow]')?.value||'#14213D'; const highlight=pp.querySelector('[data-duotone-color=highlight]')?.value||'#FCA311'; applyDuotoneToImage(photo,shadow,highlight,false); } } else if (e.target.classList.contains('font-picker-search')) { const picker = e.target.closest('[data-font-picker]'); const selected = canvas.getActiveObject()?.fontFamily || ''; picker.querySelector('.font-picker-options').innerHTML = fontPickerOptions(e.target.value, selected); } else if (e.target.dataset.filter) applyFilter(e.target); else if (e.target.dataset.prop) applyField(e.target); });
pp.addEventListener('change', e => { if (e.target.dataset.qrProp) { regenerateSelectedQr(); return; } if(e.target.dataset.duotoneColor){const photo=getActivePhotoObject();if(photo){const shadow=pp.querySelector('[data-duotone-color=shadow]')?.value||'#14213D';const highlight=pp.querySelector('[data-duotone-color=highlight]')?.value||'#FCA311';applyDuotoneToImage(photo,shadow,highlight,true);}return;} if (e.target.dataset.prop || e.target.dataset.filter) { if (e.target.dataset.filter) { clearTimeout(imageFilterTimer); imageFilterTimer = 0; flushImageFilterPreview(true); } commit(); const p = e.target.dataset.prop; if (['fontFamily', 'fvAnim', 'shadowPreset', 'shadowColor', 'shadowBlur', 'shadowOffsetX', 'shadowOffsetY'].includes(p)) renderProps(); } });
const textPanel = $('#textEffectPanel');
if (textPanel) textPanel.addEventListener('click', e => {
  const presetButton = e.target.closest('[data-text-effect]');
  if (presetButton && !presetButton.disabled) return applyTextEffectPreset(presetButton.dataset.textEffect);
  const clearButton = e.target.closest('[data-text-effect-clear]');
  if (clearButton && !clearButton.disabled) return clearTextEffectPreset();
});
pp.addEventListener('click', e => {
  const fontToggle = e.target.closest('.font-picker-trigger');
  if (fontToggle) { const menu = fontToggle.parentElement.querySelector('.font-picker-menu'); const opening = menu.hidden; menu.hidden = !opening; fontToggle.setAttribute('aria-expanded', String(opening)); if (opening) menu.querySelector('.font-picker-search')?.focus(); return; }
  const fontChoice = e.target.closest('[data-font-choice]');
  if (fontChoice) { applyFontChoice(fontChoice.dataset.fontChoice); return; }
  const textEffect = e.target.closest('[data-text-effect]');
  if (textEffect) return applyTextEffectPreset(textEffect.dataset.textEffect);
  if (e.target.closest('[data-text-effect-clear]')) return clearTextEffectPreset();
  const imageButton = e.target.closest('[data-image-action], [data-image-crop], [data-image-mask], [data-image-effect]');
  if (imageButton) {
    const target = canvas.getActiveObject(), photo=getActivePhotoObject();
    if(imageButton.dataset.imageAction==='apply-duotone'){const ok=applyDuotoneToImage(photo,pp.querySelector('[data-duotone-color=shadow]')?.value,pp.querySelector('[data-duotone-color=highlight]')?.value);if(ok)toast('Duotone applied. Change either colour to update it.','ok');return;}
    if(imageButton.dataset.imageAction==='reset-duotone')return resetDuotoneOnImage(photo);
    if (!target || (target.type !== 'image' && !(target.type==='group'&&target.fvPhotoFrameGroup)) || target.fvType) return toast('Select a photo first');
    if(target.type==='group'&&target.fvPhotoFrameGroup&&imageButton.dataset.imageAction!=='apply-duotone'&&imageButton.dataset.imageAction!=='reset-duotone')return toast('Ungroup the framed photo to crop or replace it.');
    if (imageButton.dataset.imageCrop) return applyImageCrop(target, Number(imageButton.dataset.imageCrop));
    if (imageButton.dataset.imageMask) return applyImageMask(target, imageButton.dataset.imageMask);
    if (imageButton.dataset.imageEffect) return toggleImageEffect(target, imageButton.dataset.imageEffect);
    const action = imageButton.dataset.imageAction;
    if (action === 'replace') return imageButton.parentElement?.parentElement?.querySelector('[data-image-replace-input]')?.click();
    if (action === 'fit' || action === 'fill') return fitImageToCanvas(target, action);
    if (action === 'reset-crop') { if (!restoreImageCrop(target, true)) return; target.set('clipPath', null); target.fvImageMask = 'none'; target.dirty = true; target.setCoords(); canvas.requestRenderAll(); commit(); renderProps(); return; }
    if (action === 'reset-adjustments') { applyImageAdjustments(target, { ...DEFAULT_IMAGE_ADJUSTMENTS }); commit(); renderProps(); return; }
  }
  const b = e.target.closest('[data-act]'); if (!b) return;
  if (b.dataset.act === 'resize') { const w = clamp(+$('[data-prop=cw]').value || 1080, 100, 4000), h = clamp(+$('[data-prop=ch]').value || 1080, 100, 4000); resizeCanvas(w, h); commit(); renderProps(); }
  else doAction(b.dataset.act);
});
pp.addEventListener('change', async e => {
  const input = e.target.closest('[data-image-replace-input]'); if (!input) return;
  const file = input.files?.[0]; input.value = ''; if (file) await replaceImageSource(canvas.getActiveObject(), file);
});

/* --- size dropdown --- */
$('#sizeSelect').innerHTML = CONFIG.SIZES.map((s, i) => `<option value="${i}">${s[0]}</option>`).join('') + '<option value="custom">Custom size</option>';
function syncSizeSelect() {
  const i = CONFIG.SIZES.findIndex(s => s[1] === canvas.getWidth() && s[2] === canvas.getHeight());
  $('#sizeSelect').value = i >= 0 ? i : 'custom';
}
$('#sizeSelect').onchange = e => { if (e.target.value === 'custom') return; const s = CONFIG.SIZES[e.target.value]; resizeCanvas(s[1], s[2]); commit(); renderProps(); };

/* --- layers list --- */
let layerItems = [];
function renderLayers() {
  const list = $('#layersList'), allObjects = canvas.getObjects();
  const objs = (currentTwoSidedPreset() ? allObjects.filter(o => (o.fvBusinessCardSide || 'front') === currentDesignSide()) : allObjects).slice().reverse();
  const act = canvas.getActiveObjects();
  layerItems = objs;
  list.innerHTML = objs.length ? objs.map((o, i) => `<li class="layer ${act.includes(o) ? 'active' : ''}" data-i="${i}"><i data-lucide="${typeIcon(o)}"></i>
    <span class="lname">${esc(o.fvName)}</span>
    <button data-l="vis" title="Show / hide"><i data-lucide="${o.visible === false ? 'eye-off' : 'eye'}"></i></button>
    <button data-l="lock" title="Lock"><i data-lucide="${o.fvLocked ? 'lock' : 'unlock'}"></i></button>
    <button data-l="del" title="Delete"><i data-lucide="trash-2"></i></button></li>`).join('')
    : '<li class="empty">No layers yet. Add text, shapes or upload a file.</li>';
  icons();
}
new Sortable($('#layersList'), { animation: 150, filter: 'button,.empty', preventOnFilter: false, ghostClass: 'sortable-ghost',
  onEnd: ev => { const o = layerItems[ev.oldIndex]; if (!o) return; canvas.moveTo(o, layerItems.length - 1 - ev.newIndex); canvas.requestRenderAll(); commit(); } });
$('#layersList').addEventListener('click', e => {
  const li = e.target.closest('.layer'); if (!li) return; const o = layerItems[li.dataset.i]; if (!o) return;
  const btn = e.target.closest('[data-l]'); endPreview();
  if (btn) {
    if (btn.dataset.l === 'vis') { o.fvLayerVisible = o.visible === false; o.visible = o.fvLayerVisible; canvas.discardActiveObject(); }
    if (btn.dataset.l === 'lock') setLock(o, !o.fvLocked);
    if (btn.dataset.l === 'del') { canvas.remove(o); }
    canvas.requestRenderAll(); commit(); return;
  }
  if (o.visible !== false) { canvas.setActiveObject(o); canvas.requestRenderAll(); }
});
$('#layersList').addEventListener('dblclick', e => {
  const li = e.target.closest('.layer'); if (!li) return; const o = layerItems[li.dataset.i];
  const n = prompt('Layer name:', o.fvName); if (n) { o.fvName = n; commit(); }
});
canvas.on('selection:created', () => { preserveStageViewport(); renderProps(); renderLayers(); renderTimeline(); });
canvas.on('selection:updated', () => { preserveStageViewport(); renderProps(); renderLayers(); renderTimeline(); });
canvas.on('selection:cleared', () => { preserveStageViewport(); renderProps(); renderLayers(); renderTimeline(); });
['object:moving', 'object:scaling', 'object:rotating'].forEach(ev => canvas.on(ev, syncFields));
// Textbox scaling is intentionally left untouched during pointer movement; it is normalized on object:modified above.

/* ---------------------------------------------------------------
   9. SNAP GUIDES (objects "stick" to the canvas center and edges)
---------------------------------------------------------------- */
let guides = [];
let precisionGridVisible = false;
let precisionSnapEnabled = false;
let rulersVisible = false, safeAreaVisible = false, bleedVisible = false;
let persistentGuides = [];
const gridStep = 100;
const gridToggle = $('#toggleGrid'), snapToggle = $('#toggleSnap');
function setPrecisionToggle(button, enabled) {
  if (!button) return; button.classList.toggle('active', enabled); button.setAttribute('aria-pressed', String(enabled));
}
// Bind each precision control directly. Delegated capture listeners were unreliable
// with the editor's nested canvas/panel event handling on touch and desktop browsers.
function bindPrecisionToggle(id, read, write, afterChange) {
  const button = $(`#${id}`);
  if (!button) return;
  const sync = () => setPrecisionToggle(button, read());
  sync();
  button.addEventListener('click', event => {
    event.preventDefault();
    event.stopPropagation();
    write(!read());
    sync();
    if (afterChange) afterChange(read());
    canvas.requestRenderAll();
  });
}
bindPrecisionToggle('toggleGrid', () => precisionGridVisible, value => { precisionGridVisible = value; });
bindPrecisionToggle('toggleSnap', () => precisionSnapEnabled, value => { precisionSnapEnabled = value; if (!value) { guides = []; clearSmartGuides(); } });
bindPrecisionToggle('toggleRulers', () => rulersVisible, value => {
  rulersVisible = value;
  const el = $('#canvasRulers');
  if (el) el.hidden = !value;
  // Ruler-created guides belong to the ruler tool: switching it off removes them,
  // rather than leaving invisible guides that unexpectedly return later.
  if (!value) { persistentGuides = []; const h=$('#rulerHorizontal'), v=$('#rulerVertical'); if(h) delete h.dataset.guideValue; if(v) delete v.dataset.guideValue; }
});
bindPrecisionToggle('toggleSafeArea', () => safeAreaVisible, value => { safeAreaVisible = value; });
bindPrecisionToggle('toggleBleed', () => bleedVisible, value => { bleedVisible = value; });
// Floating precision toolbar: tap the grip to collapse/expand; press and drag
// the same grip to reposition it. A short movement threshold prevents accidental
// collapsing while the user is trying to drag, and the grip never covers the canvas.
(() => {
  const bar = $('#precisionToolbar'), grip = $('#precisionDragHandle'), workspace = $('#workspace');
  if (!bar || !grip || !workspace) return;
  let gesture = null;
  const setCollapsed = collapsed => {
    bar.classList.toggle('is-collapsed', collapsed);
    bar.setAttribute('aria-expanded', String(!collapsed));
    grip.setAttribute('aria-label', collapsed ? 'Expand precision tools' : 'Collapse precision tools; hold and drag to move');
    grip.title = collapsed ? 'Click to expand precision tools; hold and drag to move' : 'Click to collapse; hold and drag to move';
  };
  const toggleCollapsed = () => setCollapsed(!bar.classList.contains('is-collapsed'));
  // Start compact so precision controls never obscure preset-specific controls.
  setCollapsed(true);
  grip.addEventListener('pointerdown', e => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const r = bar.getBoundingClientRect(), w = workspace.getBoundingClientRect();
    gesture = { id:e.pointerId, startX:e.clientX, startY:e.clientY, x:e.clientX-r.left, y:e.clientY-r.top, w, moved:false };
    grip.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  grip.addEventListener('pointermove', e => {
    if (!gesture || e.pointerId !== gesture.id) return;
    const dx=e.clientX-gesture.startX, dy=e.clientY-gesture.startY;
    if (!gesture.moved && Math.hypot(dx,dy) < 7) return;
    if (!gesture.moved) {
      gesture.moved = true;
      bar.classList.remove('is-collapsed');
      const r=bar.getBoundingClientRect();
      bar.style.left = `${r.left-gesture.w.left}px`; bar.style.top = `${r.top-gesture.w.top}px`; bar.style.right = 'auto';
    }
    const r=bar.getBoundingClientRect(), maxX=Math.max(0,gesture.w.width-r.width), maxY=Math.max(0,gesture.w.height-r.height);
    bar.style.left = `${Math.max(0,Math.min(maxX,e.clientX-gesture.w.left-gesture.x))}px`;
    bar.style.top = `${Math.max(0,Math.min(maxY,e.clientY-gesture.w.top-gesture.y))}px`;
  });
  const finish = e => {
    if (!gesture || (e && e.pointerId !== gesture.id)) return;
    const wasDrag=gesture.moved; gesture=null;
    if (!wasDrag) toggleCollapsed();
  };
  grip.addEventListener('pointerup', finish);
  grip.addEventListener('pointercancel', () => { gesture=null; });
  grip.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleCollapsed(); } });
})();
// Rulers create persistent guides when dragged onto the artwork; double-click a guide
// to remove the nearest one. Guides are editing aids and never enter exported artwork.
function stagePointFromEvent(e) { const r=canvas.upperCanvasEl.getBoundingClientRect(); return {x:(e.clientX-r.left)/S.zoom,y:(e.clientY-r.top)/S.zoom}; }
function addRulerDrag(el, axis) {
  if (!el) return;
  el.addEventListener('pointerdown', e => {
    const id=e.pointerId; el.setPointerCapture(id);
    const move=ev=>{ if(ev.pointerId!==id)return; const p=stagePointFromEvent(ev); const v=axis==='x'?p.x:p.y; if(v>=0 && v<=(axis==='x'?canvas.getWidth():canvas.getHeight())) { el.dataset.guideValue=v; canvas.requestRenderAll(); } };
    const up=ev=>{ if(ev.pointerId!==id)return; const v=Number(el.dataset.guideValue); if(Number.isFinite(v)){persistentGuides.push({axis,value:v});delete el.dataset.guideValue;canvas.requestRenderAll();} el.removeEventListener('pointermove',move);el.removeEventListener('pointerup',up); };
    el.addEventListener('pointermove',move);el.addEventListener('pointerup',up);e.preventDefault();
  });
}
addRulerDrag($('#rulerHorizontal'),'y'); addRulerDrag($('#rulerVertical'),'x');
canvas.on('mouse:dblclick', e => { const p=e.pointer||e.absolutePointer; if(!p)return; let best=-1,dist=12/S.zoom; persistentGuides.forEach((g,i)=>{const d=Math.abs((g.axis==='x'?p.x:p.y)-g.value);if(d<dist){dist=d;best=i;}});if(best>=0){persistentGuides.splice(best,1);canvas.requestRenderAll();} });
canvas.on('object:moving', e => {
  const o = e.target, W = canvas.getWidth(), H = canvas.getHeight();
  guides = [];
  if (!precisionSnapEnabled || !o) return;

  // Compare every moving-object edge/centre with every available target edge/centre,
  // then use the closest valid correction independently on X and Y. The previous
  // first-match loop could choose a distant/unrelated edge and produce misleading snaps.
  const threshold = 10 / Math.max(S.zoom || 1, 0.25);
  const movingBounds = o.getBoundingRect(true, true);
  const targetsX = [0, W / 2, W], targetsY = [0, H / 2, H];
  canvas.getObjects().forEach(other => {
    if (other === o || other.visible === false || other.excludeFromExport && other.evented === false) return;
    if (o.type === 'activeSelection' && (o._objects || []).includes(other)) return;
    const b = other.getBoundingRect(true, true);
    targetsX.push(b.left, b.left + b.width / 2, b.left + b.width);
    targetsY.push(b.top, b.top + b.height / 2, b.top + b.height);
  });

  const findClosest = (ownPoints, targetPoints) => {
    let best = null;
    for (const own of ownPoints) for (const target of targetPoints) {
      const delta = target - own;
      const distance = Math.abs(delta);
      if (distance <= threshold && (!best || distance < best.distance)) best = { delta, target, distance };
    }
    return best;
  };

  const x = findClosest(
    [movingBounds.left, movingBounds.left + movingBounds.width / 2, movingBounds.left + movingBounds.width],
    targetsX
  );
  const y = findClosest(
    [movingBounds.top, movingBounds.top + movingBounds.height / 2, movingBounds.top + movingBounds.height],
    targetsY
  );
  if (x) { o.left += x.delta; guides.push({ x: x.target }); }
  if (y) { o.top += y.delta; guides.push({ y: y.target }); }
  if (x || y) o.setCoords();
});
// Draw precision overlays on their own transparent canvas. Fabric's contextTop is
// reserved for selection borders/handles; painting overlays there leaves stale coloured
// pixels behind when a toggle is switched off. A dedicated overlay is cleared in full on
// every render, so OFF always means no lines remain and the artwork stays interactive.
const precisionOverlay = document.createElement('canvas');
precisionOverlay.className = 'precision-overlay-canvas';
precisionOverlay.setAttribute('aria-hidden', 'true');
const fabricContainer = canvas.upperCanvasEl?.parentElement;
if (fabricContainer) {
  precisionOverlay.width = canvas.getWidth();
  precisionOverlay.height = canvas.getHeight();
  precisionOverlay.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:3;';
  fabricContainer.appendChild(precisionOverlay);
}
canvas.on('after:render', () => {
  if (!precisionOverlay) return;
  const w = canvas.getWidth(), h = canvas.getHeight();
  if (precisionOverlay.width !== w) precisionOverlay.width = w;
  if (precisionOverlay.height !== h) precisionOverlay.height = h;
  const c = precisionOverlay.getContext('2d'); if (!c) return;
  // Critical: erase the entire previous overlay before drawing the currently enabled tools.
  c.clearRect(0, 0, w, h);
  c.save();
  if (precisionGridVisible) {
    c.strokeStyle = 'rgba(76, 58, 220, 0.28)'; c.lineWidth = 1.25; c.setLineDash([]);
    for (let x = gridStep; x < w; x += gridStep) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
    for (let y = gridStep; y < h; y += gridStep) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
  }
  // Snap alignment lines exist only while snap is enabled AND an object is being moved.
  if (precisionSnapEnabled && guides.length) {
    c.strokeStyle = '#ff1684'; c.lineWidth = 2.5; c.setLineDash([9, 5]);
    guides.forEach(g => { c.beginPath(); if (g.x != null) { c.moveTo(g.x, 0); c.lineTo(g.x, h); } else { c.moveTo(0, g.y); c.lineTo(w, g.y); } c.stroke(); });
  }
  if (rulersVisible && persistentGuides.length) {
    c.strokeStyle = '#13a8a0'; c.lineWidth = 1; c.setLineDash([5, 4]);
    persistentGuides.forEach(g => { c.beginPath(); if (g.axis === 'x') { c.moveTo(g.value, 0); c.lineTo(g.value, h); } else { c.moveTo(0, g.value); c.lineTo(w, g.value); } c.stroke(); });
  }
  if (safeAreaVisible) {
    c.strokeStyle = '#00a86b'; c.lineWidth = 2.5; c.setLineDash([8, 4]);
    c.strokeRect(w * .05, h * .05, w * .9, h * .9);
  }
  if (bleedVisible) {
    const mmPx = (300 / 25.4) * 3;
    const bx = Math.min(mmPx, w * .1), by = Math.min(mmPx, h * .1);
    c.strokeStyle = '#f04438'; c.lineWidth = 2.25; c.setLineDash([5, 3]);
    c.strokeRect(bx, by, w - 2 * bx, h - 2 * by);
  }
  c.restore();
});
function clearSmartGuides() { if (guides.length) { guides = []; canvas.requestRenderAll(); } }
canvas.on('mouse:up', clearSmartGuides);
canvas.on('selection:created', clearSmartGuides);
canvas.on('selection:updated', clearSmartGuides);
canvas.on('selection:cleared', clearSmartGuides);
canvas.on('object:modified', clearSmartGuides);
canvas.on('mouse:down', () => { if (tl.preview && !tl.playing) endPreview(); });

/* ---------------------------------------------------------------
   10. TIMELINE (video + motion): preview, drag bars, animations
---------------------------------------------------------------- */
const LABEL_W = 150, ease = p => 1 - Math.pow(1 - p, 3), backOut = p => 1 + 2.70158 * Math.pow(p - 1, 3) + 1.70158 * Math.pow(p - 1, 2);
const fmt = s => s.toFixed(1) + 's';
const updateTime = () => { $('#timeLabel').textContent = `${fmt(tl.t)} / ${fmt(tl.duration)}`; const ph = $('#playhead'); if (ph) ph.style.left = (LABEL_W + tl.t * tl.pps) + 'px'; };

function renderTimeline() {
  const inner = $('#tlInner'), W = tl.duration * tl.pps, sel = canvas.getActiveObjects();
  inner.style.width = (LABEL_W + W + 60) + 'px';
  const ticks = Array.from({ length: Math.floor(tl.duration) + 1 }, (_, s) => `<span class="tick" style="left:${s * tl.pps}px">${s}s</span>`).join('');
  let h = `<div class="tl-ruler"><div class="tl-label">Layers</div><div class="tl-track ruler-track" id="ruler" style="width:${W}px">${ticks}</div></div>`;
  canvas.getObjects().slice().reverse().forEach(o => {
    const s = o.fvStart || 0, e = o.fvEnd ?? tl.duration, isSel = sel.includes(o), an = (ANIMS.find(a => a[0] === o.fvAnim) || ANIMS[0])[1];
    h += `<div class="tl-row"><div class="tl-label ${isSel ? 'sel' : ''}" data-sel="${o.fvId}"><i data-lucide="${typeIcon(o)}"></i>${esc(o.fvName)}</div>
      <div class="tl-track" style="width:${W}px"><div class="bar ${o.fvType ? 'media' : ''} ${isSel ? 'sel' : ''}" data-id="${o.fvId}" data-kind="obj"
      style="left:${s * tl.pps}px;width:${Math.max(8, (e - s) * tl.pps)}px">${o.fvAnim && o.fvAnim !== 'none' ? '✦ ' + an : ''}</div></div></div>`;
  });
  audioTracks.forEach(a => {
    h += `<div class="tl-row"><div class="tl-label"><i data-lucide="music"></i>${esc(a.name)}<span class="x" data-rm="${a.id}" title="Remove">✕</span></div>
      <div class="tl-track" style="width:${W}px"><div class="bar audio" data-id="${a.id}" data-kind="audio" style="left:${a.start * tl.pps}px;width:${Math.max(8, a.dur * tl.pps)}px">♪ ${esc(a.name)}</div></div></div>`;
  });
  inner.innerHTML = h + '<div id="playhead"></div>'; icons(); updateTime();
}
/* dragging bars */
$('#tlInner').addEventListener('pointerdown', e => {
  const rm = e.target.closest('[data-rm]');
  if (rm) { const i = audioTracks.findIndex(a => a.id === rm.dataset.rm); if (i >= 0) { audioTracks[i].el.pause(); audioTracks.splice(i, 1); renderTimeline(); } return; }
  const lab = e.target.closest('[data-sel]');
  if (lab) { const o = canvas.getObjects().find(x => x.fvId === lab.dataset.sel); if (o) { endPreview(); canvas.setActiveObject(o); canvas.requestRenderAll(); } return; }
  const ruler = e.target.closest('#ruler');
  if (ruler) { scrub(e, ruler); return; }
  const bar = e.target.closest('.bar'); if (!bar) return;
  e.preventDefault(); bar.setPointerCapture(e.pointerId); endPreview();
  const kind = bar.dataset.kind, obj = kind === 'obj' ? canvas.getObjects().find(x => x.fvId === bar.dataset.id) : audioTracks.find(a => a.id === bar.dataset.id);
  if (!obj) return;
  if (kind === 'obj') { canvas.setActiveObject(obj); canvas.requestRenderAll(); }
  const edge = e.pointerType === 'touch' ? 20 : 8;     // wider grab zone for fingers
  const r = bar.getBoundingClientRect(), mode = kind === 'audio' ? 'move' : (e.clientX - r.left < edge ? 'l' : r.right - e.clientX < edge ? 'r' : 'move');
  const x0 = e.clientX, s0 = kind === 'obj' ? (obj.fvStart || 0) : obj.start, e0 = kind === 'obj' ? (obj.fvEnd ?? tl.duration) : obj.start + obj.dur;
  const snap = v => Math.round(v * 10) / 10;
  const move = ev => {
    const dt = (ev.clientX - x0) / tl.pps; let s = s0, en = e0;
    if (mode === 'move') { const len = e0 - s0; s = clamp(snap(s0 + dt), 0, Math.max(0, tl.duration - len)); en = s + len; }
    if (mode === 'l') s = clamp(snap(s0 + dt), 0, e0 - 0.2);
    if (mode === 'r') en = clamp(snap(e0 + dt), s0 + 0.2, tl.duration);
    if (kind === 'obj') { obj.fvStart = s; obj.fvEnd = en; } else obj.start = s;
    bar.style.left = s * tl.pps + 'px'; bar.style.width = Math.max(8, (en - s) * tl.pps) + 'px';
  };
  const up = () => { bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', up); if (kind === 'obj') { commit(); renderProps(); } };
  bar.addEventListener('pointermove', move); bar.addEventListener('pointerup', up);
});
function scrub(e, ruler) {
  pause(); capture();
  const go = ev => { const r = ruler.getBoundingClientRect(); tl.t = clamp((ev.clientX - r.left) / tl.pps, 0, tl.duration); applyTime(tl.t); seekMedia(tl.t); updateTime(); canvas.requestRenderAll(); };
  go(e);
  const mv = ev => go(ev), up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
  window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
}
/* remember the "edit" state, play with animations, then restore it */
function capture() {
  if (tl.preview) return; tl.base.clear();
  canvas.getObjects().forEach(o => tl.base.set(o, { left: o.left, top: o.top, scaleX: o.scaleX, scaleY: o.scaleY, opacity: o.opacity, visible: o.visible !== false }));
  tl.preview = true; canvas.discardActiveObject();
}
function endPreview() {
  if (!tl.preview) return; pause();
  tl.base.forEach((b, o) => { o.set(b); o.setCoords(); }); tl.base.clear(); tl.preview = false; tl.t = 0; updateTime(); canvas.requestRenderAll();
}
function applyTime(t) {
  const W = canvas.getWidth(), H = canvas.getHeight(), D = CONFIG.ANIM_SECONDS;
  canvas.getObjects().forEach(o => {
    const b = tl.base.get(o); if (!b) return;
    const s = o.fvStart || 0, e = o.fvEnd ?? tl.duration, inR = b.visible && t >= s && t <= e;
    o.visible = inR; if (!inR) return;
    o.set({ left: b.left, top: b.top, scaleX: b.scaleX, scaleY: b.scaleY, opacity: b.opacity });
    const p = ease(clamp((t - s) / D, 0, 1)), raw = clamp((t - s) / D, 0, 1);
    switch (o.fvAnim) {
      case 'fade': o.opacity = b.opacity * p; break;
      case 'slideLeft': o.left = b.left - (1 - p) * W * 0.3; o.opacity = b.opacity * p; break;
      case 'slideUp': o.top = b.top + (1 - p) * H * 0.15; o.opacity = b.opacity * p; break;
      case 'pop': case 'zoom': {
        const c = o.getCenterPoint(), k = o.fvAnim === 'pop' ? 0.4 + 0.6 * backOut(raw) : 0.5 + 0.5 * p;
        o.set({ scaleX: b.scaleX * k, scaleY: b.scaleY * k, opacity: b.opacity * (o.fvAnim === 'zoom' ? p : Math.min(1, raw * 3)) });
        o.setPositionByOrigin(c, 'center', 'center'); break; }
    }
    o.setCoords();
  });
}
function seekMedia(t) {
  canvas.getObjects().forEach(o => { const m = media[o.fvId]; if (m && m.type === 'video' && o.visible) { const d = m.el.duration || 1; m.el.currentTime = ((t - (o.fvStart || 0)) % d + d) % d; } });
}
function mediaTick(t) {
  canvas.getObjects().forEach(o => { const m = media[o.fvId]; if (!m || m.type !== 'video') return;
    if (o.visible && m.el.paused) { const d = m.el.duration || 1; m.el.currentTime = ((t - (o.fvStart || 0)) % d + d) % d; m.el.play().catch(() => {}); }
    else if (!o.visible && !m.el.paused) m.el.pause(); });
  audioTracks.forEach(a => { const inR = t >= a.start && t < a.start + a.dur;
    if (inR && a.el.paused) { a.el.currentTime = t - a.start; a.el.play().catch(() => {}); } else if (!inR && !a.el.paused) a.el.pause(); });
}
function pauseMedia() {
  Object.values(media).forEach(m => m.type === 'video' && m.el.pause()); audioTracks.forEach(a => a.el.pause());
}
function tick(ts) {
  if (!tl.playing) return;
  tl.t += (ts - tl.last) / 1000; tl.last = ts;
  if (tl.t >= tl.duration) { tl.t = tl.duration; applyTime(tl.t); updateTime(); canvas.requestRenderAll(); pause(); const cb = tl.onEnd; tl.onEnd = null; if (cb) cb(); return; }
  applyTime(tl.t); mediaTick(tl.t); updateTime(); canvas.requestRenderAll();
  tl.raf = requestAnimationFrame(tick);
}
function play() {
  if (tl.playing) return; capture(); if (tl.t >= tl.duration - 0.05) tl.t = 0;
  tl.playing = true; tl.last = performance.now();
  Object.entries(media).forEach(([id, m]) => { if (m.type === 'lottie') { const o = canvas.getObjects().find(x => x.fvId === id); if (o) m.anim.goToAndPlay(((tl.t - (o.fvStart || 0)) * 1000), false); } });
  $('#btnPlay').innerHTML = '<i data-lucide="pause"></i>'; icons(); tl.raf = requestAnimationFrame(tick);
}
function pause() {
  tl.playing = false; cancelAnimationFrame(tl.raf); pauseMedia();
  $('#btnPlay').innerHTML = '<i data-lucide="play"></i>'; icons();
}
$('#btnPlay').onclick = () => tl.playing ? pause() : play();
$('#btnStop').onclick = () => { endPreview(); };
$('#durInput').onchange = e => {
  const old = tl.duration, nd = clamp(parseInt(e.target.value) || 10, 1, 300); tl.duration = nd; e.target.value = nd;
  canvas.getObjects().forEach(o => { if (o.fvEnd === old || o.fvEnd > nd) o.fvEnd = nd; if ((o.fvStart || 0) >= nd) o.fvStart = 0; });
  audioTracks.forEach(a => { if (a.start >= nd) a.start = 0; }); commit(); renderTimeline();
};
$('#btnToggleTl').onclick = () => {
  const collapsed = $('#timeline').classList.toggle('collapsed');
  document.body.classList.toggle('timeline-collapsed', collapsed);
  setTimeout(fitZoom, 200);
};

/* ---------------------------------------------------------------
   11. EXPORT (PNG · JPG · PDF · Video) + send to FlowvaMarket
---------------------------------------------------------------- */
const safeName = () => ($('#projectName').value || 'design').trim().replace(/[^\w\-]+/g, '_').slice(0, 60) || 'design';
function download(blob, filename) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
let audioCtx = null, audioDest = null;
function ensureAudio() { if (!audioCtx) { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); audioDest = audioCtx.createMediaStreamDestination(); } return audioCtx; }

function recordVideo() {
  return new Promise(async (resolve, reject) => {
    try {
      if (!window.MediaRecorder) throw new Error('Video export needs Chrome, Edge or Firefox.');
      const prefs = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
      const mime = prefs.find(m => MediaRecorder.isTypeSupported(m));
      const stream = canvas.lowerCanvasEl.captureStream(30);
      const vTrack = stream.getVideoTracks()[0];   // lets us push a frame every time we draw
      canvas.on('after:render', () => { if (tl.playing && vTrack.requestFrame) vTrack.requestFrame(); });
      if (audioTracks.length) {
        const ctx = ensureAudio(); await ctx.resume();
        audioTracks.forEach(a => { if (!a.node) { a.node = ctx.createMediaElementSource(a.el); a.node.connect(ctx.destination); a.node.connect(audioDest); } });
        audioDest.stream.getAudioTracks().forEach(t => stream.addTrack(t));
      }
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8e6 }), chunks = [];
      rec.ondataavailable = e => e.data.size && chunks.push(e.data);
      rec.onstop = () => { const type = rec.mimeType || mime || 'video/webm'; endPreview(); resolve({ blob: new Blob(chunks, { type }), mime: type, ext: type.includes('mp4') ? 'mp4' : 'webm' }); };
      rec.onerror = e => reject(e.error || new Error('Recorder error'));
      tl.t = 0; rec.start(250);
      const prog = setInterval(() => showBusy(`Recording video… ${fmt(tl.t)} of ${fmt(tl.duration)}`, (tl.t / tl.duration) * 100), 250);
      tl.onEnd = () => { clearInterval(prog); setTimeout(() => rec.stop(), 300); };
      play();
    } catch (e) { reject(e); }
  });
}

function canvasExportDataUrl(format, quality = 0.92, multiplier = 1, transparent = false) {
  const previousBackground = canvas.backgroundColor;
  const lowerStyle = canvas.lowerCanvasEl.style.backgroundColor;
  const upperStyle = canvas.upperCanvasEl.style.backgroundColor;
  try {
    // Use an explicit zero-alpha fill (rather than null) so Fabric's renderer
    // cannot retain a previous context fill style during transparent export.
    if (transparent && format === 'png') {
      canvas.backgroundColor = 'rgba(0,0,0,0)';
      canvas.lowerCanvasEl.style.backgroundColor = 'transparent';
      canvas.upperCanvasEl.style.backgroundColor = 'transparent';
    } else if ((format === 'jpeg' || format === 'webp') && (previousBackground == null || previousBackground === '')) {
      canvas.backgroundColor = '#ffffff';
    }
    canvas.renderAll();
    const url = canvas.toDataURL({ format, quality, multiplier, enableRetinaScaling: false });
    return url;
  } finally {
    canvas.backgroundColor = previousBackground;
    canvas.lowerCanvasEl.style.backgroundColor = lowerStyle;
    canvas.upperCanvasEl.style.backgroundColor = upperStyle;
    canvas.renderAll();
  }
}

/* Flyer print helpers. The artwork stays at trim size; the PDF adds an edge-extended bleed
   and crop marks outside it. This is RGB raster PDF output, not PDF/X or CMYK prepress. */
async function makeFlyerBleedArtworkDataUrl(dpi, bleedMm) {
  const sourceUrl = canvasExportDataUrl('png', 1, 1, false);
  const image = new Image();
  await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; image.src = sourceUrl; });
  const bleedPx = Math.max(1, Math.ceil(dpi / 25.4 * bleedMm));
  const out = document.createElement('canvas');
  out.width = image.width + bleedPx * 2; out.height = image.height + bleedPx * 2;
  const ctx = out.getContext('2d', { alpha: false });
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(image, bleedPx, bleedPx);
  // Extend edge pixels into the bleed area. This prevents a white hairline but is not
  // content-aware; users must keep important content inside the safe area.
  ctx.drawImage(image, 0, 0, 1, image.height, 0, bleedPx, bleedPx, image.height);
  ctx.drawImage(image, image.width - 1, 0, 1, image.height, bleedPx + image.width, bleedPx, bleedPx, image.height);
  ctx.drawImage(image, 0, 0, image.width, 1, bleedPx, 0, image.width, bleedPx);
  ctx.drawImage(image, 0, image.height - 1, image.width, 1, bleedPx, bleedPx + image.height, image.width, bleedPx);
  ctx.drawImage(image, 0, 0, 1, 1, 0, 0, bleedPx, bleedPx);
  ctx.drawImage(image, image.width - 1, 0, 1, 1, bleedPx + image.width, 0, bleedPx, bleedPx);
  ctx.drawImage(image, 0, image.height - 1, 1, 1, 0, bleedPx + image.height, bleedPx, bleedPx);
  ctx.drawImage(image, image.width - 1, image.height - 1, 1, 1, bleedPx + image.width, bleedPx + image.height, bleedPx, bleedPx);
  return out.toDataURL('image/png');
}
function addPdfCropMarks(pdf, trimX, trimY, trimW, trimH, markSpaceMm, bleedMm, pageW, pageH) {
  const inset = 0.8, outer = markSpaceMm - inset;
  const x1 = trimX, x2 = trimX + trimW, y1 = trimY, y2 = trimY + trimH;
  const left = trimX - bleedMm, right = pageW - (trimX + trimW) - bleedMm;
  const top = trimY - bleedMm, bottom = pageH - (trimY + trimH) - bleedMm;
  pdf.setDrawColor(20, 20, 20); pdf.setLineWidth(0.15);
  // Marks sit in the printer margin outside the bleed, aligned with the trim edges.
  pdf.line(inset, y1, Math.max(inset, left - inset), y1);
  pdf.line(x2 + inset, y1, pageW - inset, y1);
  pdf.line(inset, y2, Math.max(inset, left - inset), y2);
  pdf.line(x2 + inset, y2, pageW - inset, y2);
  pdf.line(x1, inset, x1, Math.max(inset, top - inset));
  pdf.line(x2, inset, x2, Math.max(inset, top - inset));
  pdf.line(x1, y2 + inset, x1, pageH - inset);
  pdf.line(x2, y2 + inset, x2, pageH - inset);
}
function flyerPreflightWarnings(dpi) {
  const warnings = [], W = canvas.getWidth(), H = canvas.getHeight();
  const outside = canvas.getObjects().filter(o => {
    if (o.visible === false || o.fvLayerVisible === false) return false;
    const b = o.getBoundingRect(true, true);
    return b.left < -1 || b.top < -1 || b.left + b.width > W + 1 || b.top + b.height > H + 1;
  });
  if (outside.length) warnings.push(`${outside.length} visible object(s) extend beyond the page edge.`);
  if (dpi < 300) warnings.push(`PDF is set to ${dpi} DPI; 300 DPI is recommended for typical print output.`);
  const lowRes = canvas.getObjects().filter(o => o.type === 'image' && o._element && o.width && o.height &&
    (o._element.naturalWidth < o.width * (o.scaleX || 1) || o._element.naturalHeight < o.height * (o.scaleY || 1)));
  if (lowRes.length) warnings.push(`${lowRes.length} image(s) may be enlarged beyond their source resolution.`);
  const qrObjects = canvas.getObjects().filter(o => o.fvQrConfig && o.visible !== false && o.fvLayerVisible !== false);
  qrObjects.forEach((o, index) => {
    const widthMm = o.getScaledWidth() / dpi * 25.4;
    const modules = Number(o.fvQrModuleCount) || 0;
    const pitchMm = modules ? widthMm / (modules + 8) : 0;
    if (widthMm < 20) warnings.push(`QR code ${index + 1} is approximately ${widthMm.toFixed(1)} mm wide at ${dpi} DPI; 20 mm or larger is a safer starting point for print.`);
    if (pitchMm && pitchMm < 0.35) warnings.push(`QR code ${index + 1} has very small modules (${pitchMm.toFixed(2)} mm at ${dpi} DPI); enlarge it before printing.`);
    warnings.push(`QR code ${index + 1} still needs a real-device scan test from the final exported/printed artwork.`);
  });
  if (!warnings.length) warnings.push('No obvious page-edge or image-resolution issues were detected.');
  return warnings;
}

async function exportAs(fmtName, options = {}) {
  try {
    endPreview(); canvas.requestRenderAll(); await sleep(40);
    const name = safeName(); let blob, mime, ext = fmtName;
    if (fmtName === 'png' || fmtName === 'jpg' || fmtName === 'webp') {
      const W = canvas.getWidth(), H = canvas.getHeight();
      const outW = clamp(Math.round(Number(options.width) || W), 1, 8192);
      const multiplier = outW / W;
      const outH = Math.round(H * multiplier);
      if (outH > 8192 || outW * outH > 40000000) throw new Error('The requested export is too large. Reduce the output width to stay within 40 megapixels and 8192 px per side.');
      const format = fmtName === 'jpg' ? 'jpeg' : fmtName === 'webp' ? 'webp' : 'png';
      const quality = clamp(Number(options.quality ?? 92), 60, 100) / 100;
      const url = canvasExportDataUrl(format, quality, multiplier, !!options.transparent);
      blob = dataUrlToBlob(url); mime = blob.type;
      if (fmtName === 'webp' && mime !== 'image/webp') throw new Error('WebP encoding is not available in this browser. Choose PNG or JPEG instead.');
      ext = fmtName === 'jpg' ? 'jpg' : fmtName;
    } else if (fmtName === 'svg') {
      const svg = canvas.toSVG({ suppressPreamble: false });
      blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }); mime = 'image/svg+xml'; ext = 'svg';
    } else if (fmtName === 'pdf') {
      const { jsPDF } = window.jspdf, W = canvas.getWidth(), H = canvas.getHeight();
      const dpi = clamp(Number(options.dpi || 300), 72, 600);
      const mmW = W / dpi * 25.4, mmH = H / dpi * 25.4;
      const isPrintPreset = ['flyer','invitation'].includes(activeCreatePreset?.id);
      const isInvitation = activeCreatePreset?.id === 'invitation';
      const bleedMm = isPrintPreset && options.printBleed ? 3 : 0;
      const cropMarks = isPrintPreset && options.printCropMarks === true;
      const markSpace = cropMarks ? 5 : 0;
      const pageW = mmW + 2 * (bleedMm + markSpace), pageH = mmH + 2 * (bleedMm + markSpace);
      const pdf = new jsPDF({ orientation: W > H ? 'l' : 'p', unit: 'mm', format: [pageW, pageH], compress: true });
      const isTwoSidedDesign = currentTwoSidedPreset() && options.twoSidedDesign === true;
      const originalSide = currentDesignSide();
      const sides = isTwoSidedDesign ? ['front', 'back'] : [originalSide];
      try {
        for (let index = 0; index < sides.length; index++) {
          if (isTwoSidedDesign) {
            setCurrentDesignSide(sides[index]);
            applyBusinessCardSideVisibility();
            canvas.renderAll();
          }
          const pageArtwork = isPrintPreset && bleedMm
            ? await makeFlyerBleedArtworkDataUrl(dpi, bleedMm)
            : canvasExportDataUrl('png', 1, 1, false);
          if (index > 0) pdf.addPage([pageW, pageH], W > H ? 'l' : 'p');
          const imageX = markSpace, imageY = markSpace;
          const imageW = mmW + bleedMm * 2, imageH = mmH + bleedMm * 2;
          pdf.addImage(pageArtwork, 'PNG', imageX, imageY, imageW, imageH);
          if (cropMarks) addPdfCropMarks(pdf, markSpace + bleedMm, markSpace + bleedMm, mmW, mmH, markSpace, bleedMm, pageW, pageH);
        }
      } finally {
        setCurrentDesignSide(originalSide);
        if (currentTwoSidedPreset()) applyBusinessCardSideVisibility();
        canvas.requestRenderAll();
      }
      const pdfSubject = isPrintPreset
        ? `${isInvitation ? 'Invitation' : 'Flyer'}${isTwoSidedDesign ? ' · front and back' : ''} · ${dpi} DPI · RGB raster${bleedMm ? ' · 3 mm edge-extended bleed' : ''}${cropMarks ? ' · crop marks' : ''}`
        : `${isTwoSidedDesign ? 'Two-sided business card · front and back · ' : 'Print artwork · '}${dpi} DPI`;
      pdf.setProperties({ title: name, subject: pdfSubject, creator: 'FlowvaEditor' });
      blob = pdf.output('blob'); mime = 'application/pdf';
    } else if (fmtName === 'video') {
      showBusy('Recording video…', 0); const r = await recordVideo(); blob = r.blob; mime = r.mime; ext = r.ext; hideBusy();
    } else {
      throw new Error('This export format is not supported in the current workspace.');
    }
    const filename = `${name}.${ext}`;
    download(blob, filename); toast(`Exported ${filename}`, 'ok');
    if (S.embedded) await sendToMarketplace(blob, mime, filename, fmtName);
  } catch (e) {
    console.error(e); hideBusy(); endPreview();
    toast(e.name === 'SecurityError' ? 'Export blocked: an image came from another website without permission (CORS). Upload it from your computer instead.' : (e.message || 'Export failed'), 'error');
  }
}

/* Professional Export Studio — raster sizing preserves the artwork aspect ratio. */
const exportStudio = $('#exportStudio');
function studioDimensions() {
  const W = canvas.getWidth(), H = canvas.getHeight();
  const requested = Math.round(Number($('#studioWidth').value) || W);
  const maxW = Math.min(8192, Math.floor(Math.sqrt(40000000 * W / H)), Math.floor(8192 * W / H));
  const outW = clamp(requested, 1, Math.max(1, maxW));
  const outH = Math.max(1, Math.round(outW * H / W));
  $('#studioWidth').value = outW; $('#studioHeight').value = outH;
  return { W, H, outW, outH };
}
const EXPORT_PRESENTATION = {
  png:  { icon: 'file-image', title: 'PNG image', output: 'Pixel dimensions', background: 'Canvas background or transparency', note: 'Lossless raster output. Supports a transparent page background.' },
  jpg:  { icon: 'image', title: 'JPEG image', output: 'Pixel dimensions', background: 'Flattened background', note: 'Compressed image output. Transparency is not supported.' },
  webp: { icon: 'globe', title: 'WebP image', output: 'Pixel dimensions', background: 'Flattened background', note: 'Web-optimised raster output. Transparency depends on browser encoder support.' },
  svg:  { icon: 'shapes', title: 'SVG vector artwork', output: 'Scalable SVG', background: 'Artwork objects retained', note: 'Scales without pixelation. Raster images remain embedded raster content and some effects may vary.' },
  pdf:  { icon: 'file-text', title: 'PDF document', output: 'PDF page size', background: 'Artwork background included', note: 'PDF page sized using the selected print resolution.' }
};
function updateStudioSummary() {
  if (!exportStudio) return;
  const format = $('#studioFormat').value, presentation = EXPORT_PRESENTATION[format] || EXPORT_PRESENTATION.png;
  const { W, H, outW, outH } = studioDimensions();
  const dpi = Number($('#studioDpi').value || 300);
  $('#rasterDimensions').hidden = ['pdf','svg'].includes(format);
  $('#jpgQualityField').hidden = !['jpg','webp'].includes(format);
  $('#transparentField').hidden = format !== 'png';
  $('#pdfDpiField').hidden = format !== 'pdf';
  const businessCardPdfField = $('#businessCardPdfField');
  if (businessCardPdfField) businessCardPdfField.hidden = format !== 'pdf' || activeCreatePreset?.id !== 'business-card';
  const invitationPdfField = $('#invitationPdfField');
  if (invitationPdfField) invitationPdfField.hidden = format !== 'pdf' || activeCreatePreset?.id !== 'invitation';
  const flyerPrintFields = $('#flyerPrintFields');
  if (flyerPrintFields) flyerPrintFields.hidden = format !== 'pdf' || !['flyer','invitation'].includes(activeCreatePreset?.id);
  const flyerPreflight = $('#flyerPreflight');
  if (flyerPreflight) {
    flyerPreflight.hidden = !['flyer','invitation'].includes(activeCreatePreset?.id) || format !== 'pdf';
    if (!flyerPreflight.hidden) {
      const warnings = flyerPreflightWarnings(dpi);
      flyerPreflight.innerHTML = `<strong>${activeCreatePreset?.id === 'invitation' ? 'Invitation' : 'Flyer'} print checks</strong><ul>${warnings.map(item => `<li>${esc(item)}</li>`).join('')}</ul>`;
    }
  }
  $('#studioCanvasSize').textContent = `${W} × ${H} px`;
  $('#studioOutputSize').textContent = format === 'pdf'
    ? (['flyer','invitation'].includes(activeCreatePreset?.id)
      ? `${(W / dpi * 25.4).toFixed(1)} × ${(H / dpi * 25.4).toFixed(1)} mm trim · ${(W / dpi * 25.4 + 2 * ((['flyer','invitation'].includes(activeCreatePreset?.id) && $('#studioFlyerBleed')?.checked ? 3 : 0) + (['flyer','invitation'].includes(activeCreatePreset?.id) && $('#studioFlyerCropMarks')?.checked ? 5 : 0))).toFixed(1)} × ${(H / dpi * 25.4 + 2 * ((['flyer','invitation'].includes(activeCreatePreset?.id) && $('#studioFlyerBleed')?.checked ? 3 : 0) + (['flyer','invitation'].includes(activeCreatePreset?.id) && $('#studioFlyerCropMarks')?.checked ? 5 : 0))).toFixed(1)} mm PDF sheet`
      : `${(W / dpi * 25.4).toFixed(1)} × ${(H / dpi * 25.4).toFixed(1)} mm`)
    : format === 'svg' ? 'Scalable vector document' : `${outW} × ${outH} px`;
  $('#studioPrintSize').textContent = format === 'pdf' ? `${(W / dpi).toFixed(2)} × ${(H / dpi).toFixed(2)} in · ${dpi} DPI` : format === 'svg' ? 'Resolution-independent' : format === 'png' && $('#studioTransparent').checked ? 'Transparent page background' : 'Pixel-based output';
  $('#studioBackground').textContent = format === 'png' && $('#studioTransparent').checked ? 'Transparent page background' : presentation.background;
  $('#studioQualityValue').textContent = `${$('#studioQuality').value}%`;
  $('#studioSummaryIcon').replaceChildren();
  const icon = document.createElement('i'); icon.setAttribute('data-lucide', presentation.icon); $('#studioSummaryIcon').append(icon);
  $('#studioSummaryIcon').setAttribute('aria-label', `${presentation.title} icon`);
  $('#studioSummaryTitle').textContent = `${presentation.title} summary`;
  $('#studioSummaryNote').textContent = format === 'pdf' && activeCreatePreset?.id === 'invitation' && $('#studioInvitationBothSides')?.checked
    ? 'Two-page invitation PDF: Front first and Back second. Each side is exported independently. Optional 3 mm bleed and crop marks.'
    : format === 'pdf' && activeCreatePreset?.id === 'business-card' && $('#studioBusinessCardBothSides')?.checked
      ? 'Business card PDF: Front on page 1 and Back on page 2. Each side is exported independently at the selected resolution.'
      : format === 'pdf' && ['flyer','invitation'].includes(activeCreatePreset?.id)
        ? `${activeCreatePreset?.id === 'invitation' ? 'Invitation' : 'Flyer'} PDF with optional 3 mm bleed and crop marks.`
      : presentation.note;
  if (format === 'pdf' && ((activeCreatePreset?.id === 'business-card' && $('#studioBusinessCardBothSides')?.checked) || (activeCreatePreset?.id === 'invitation' && $('#studioInvitationBothSides')?.checked))) {
    $('#studioOutputSize').textContent += ' · 2 pages';
    $('#studioPrintSize').textContent += ' per side';
  }
  icons();
}
function openExportStudio() {
  const recommended = activeCreatePreset?.recommendedExport || 'png';
  $('#studioFormat').value = EXPORT_PRESENTATION[recommended] ? recommended : 'png';
  $('#studioWidth').value = canvas.getWidth();
  $('#studioQuality').value = 92; $('#studioTransparent').checked = activeCreatePreset?.designProfile === 'identity';
  $('#studioDpi').value = '300';
  if ($('#studioFlyerBleed')) $('#studioFlyerBleed').checked = true;
  if ($('#studioInvitationBothSides')) $('#studioInvitationBothSides').checked = true;
  if ($('#studioFlyerCropMarks')) $('#studioFlyerCropMarks').checked = true;
  const businessCardPdf = $('#studioBusinessCardBothSides');
  if (businessCardPdf) businessCardPdf.checked = true;
  exportStudioReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : $('#exportBtn');
  exportStudio.inert = false;
  updateStudioSummary(); exportStudio.hidden = false; exportStudio.setAttribute('aria-hidden','false');
  document.body.classList.add('export-studio-open'); $('#closeExportStudio').focus(); icons();
}
function closeExportStudio() {
  if (!exportStudio || exportStudio.hidden) return;
  const returnTarget = exportStudioReturnFocus?.isConnected ? exportStudioReturnFocus : $('#exportBtn');
  if (exportStudio.contains(document.activeElement)) returnTarget?.focus();
  exportStudio.inert = true;
  exportStudio.setAttribute('aria-hidden','true');
  exportStudio.hidden = true;
  document.body.classList.remove('export-studio-open');
  exportStudioReturnFocus = null;
}
$('#exportBtn').onclick = e => { e.preventDefault(); e.stopPropagation(); openExportStudio(); };
$('#closeExportStudio').onclick = closeExportStudio;
$('#cancelExportStudio').onclick = closeExportStudio;
exportStudio.addEventListener('click', e => { if (e.target === exportStudio) closeExportStudio(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !exportStudio.hidden) closeExportStudio(); });
['studioFormat','studioWidth','studioQuality','studioTransparent','studioDpi','studioBusinessCardBothSides','studioInvitationBothSides','studioFlyerBleed','studioFlyerCropMarks'].forEach(id => { const node = $('#'+id); if (node) node.addEventListener('input', updateStudioSummary); });
$('#studioDpi').addEventListener('change', updateStudioSummary);
$('#runStudioExport').onclick = async () => {
  const format = $('#studioFormat').value;
  const opts = format === 'pdf' ? {
    dpi: Number($('#studioDpi').value),
    twoSidedDesign: (activeCreatePreset?.id === 'business-card' && !!$('#studioBusinessCardBothSides')?.checked) || (activeCreatePreset?.id === 'invitation' && !!$('#studioInvitationBothSides')?.checked),
    printBleed: ['flyer','invitation'].includes(activeCreatePreset?.id) && !!$('#studioFlyerBleed')?.checked,
    printCropMarks: ['flyer','invitation'].includes(activeCreatePreset?.id) && !!$('#studioFlyerCropMarks')?.checked,
  } : {
    width: studioDimensions().outW, quality: Number($('#studioQuality').value), transparent: format === 'png' && $('#studioTransparent').checked,
  };
  closeExportStudio(); await exportAs(format, opts);
};
async function sendToMarketplace(blob, mime, filename, format) {
  const target = window.opener || window.parent;
  if (S.embedded && target && target !== window && CONFIG.MARKETPLACE_ORIGIN) {
    const payload = { format, mime, filename, width: canvas.getWidth(), height: canvas.getHeight(), sourceFileUrl: S.sourceUrl, blob };
    target.postMessage({ type: 'FLOWVA_EXPORT_DONE', payload }, CONFIG.MARKETPLACE_ORIGIN);
    toast('Export sent to Flowva', 'ok');
  } else { toast('Export ready', 'ok'); }
}
$('#quickVideoExport').onclick = e => { e.preventDefault(); exportAs('video'); };

/* the marketplace can also push a file into the editor */
window.addEventListener('message', e => {
  if (!S.embedded || !CONFIG.MARKETPLACE_ORIGIN || e.source !== (window.opener || window.parent)) return;
  if (!e.origin || e.origin !== CONFIG.MARKETPLACE_ORIGIN) return;
  if (e.data && e.data.type === 'FLOWVA_LOAD_FILE' && typeof e.data.url === 'string' && /^https?:\/\//i.test(e.data.url)) { S.sourceUrl = e.data.url; loadFromUrl(e.data.url); }
});

/* ---------------------------------------------------------------
   12. TOP BAR, KEYBOARD SHORTCUTS, START-UP
---------------------------------------------------------------- */
const editorParams = new URLSearchParams(location.search);
const workspaceRegistry = window.FLOWVA_WORKSPACES;
const CREATE_CANVAS_PRESETS = Object.fromEntries(
  Object.entries(workspaceRegistry?.presets || {}).map(([id, preset]) => [id, {
    id, title: preset.editorTitle || preset.label, label: preset.label,
    dimensions: preset.dimensions, width: preset.width, height: preset.height,
    timeline: !!preset.timeline, category: preset.category,
    designProfile: preset.designProfile || 'general', recommendedExport: preset.recommendedExport || 'png',
    exportHint: preset.exportHint || '',
  }])
);
function resolveWorkspaceContext(workspaceId, presetId) {
  const defaultWorkspace = workspaceRegistry?.get('graphic-design') || null;
  const knownPreset = presetId ? CREATE_CANVAS_PRESETS[presetId] : null;
  let workspace = workspaceId ? workspaceRegistry?.get(workspaceId) : null;
  if (!workspaceId && knownPreset) workspace = workspaceRegistry?.get(knownPreset.category);
  const hasRequestedContext = !!(workspaceId || presetId);
  const invalidWorkspace = hasRequestedContext && (!workspace || workspace.status === 'planned');
  if (!hasRequestedContext || invalidWorkspace) workspace = defaultWorkspace;
  if (!workspace) return { workspaceId: 'graphic-design', presetId: null, workspace: null, preset: null };
  let preset = null;
  if (invalidWorkspace) {
    preset = CREATE_CANVAS_PRESETS['square-graphic'] || workspace.presets?.[0] || null;
  } else if (presetId) {
    preset = knownPreset && knownPreset.category === workspace.id
      ? knownPreset
      : (CREATE_CANVAS_PRESETS[workspace.presets?.[0]?.id] || null);
  }
  return { workspaceId: workspace.id, presetId: preset?.id || null, workspace, preset };
}
let activeWorkspaceContext = resolveWorkspaceContext(
  editorParams.get('workspace_id'),
  editorParams.get('preset_id') || editorParams.get('preset')
);
let activeCreatePreset = activeWorkspaceContext.preset;
function refreshWorkspaceContextLabel() {
  const workspaceName = activeWorkspaceContext?.workspace?.label || 'Graphic Design';
  const presetName = activeCreatePreset?.label || 'Custom canvas';
  const actualDimensions = `${canvas.getWidth()} × ${canvas.getHeight()} px`;
  const matchesPreset = activeCreatePreset && activeCreatePreset.width === canvas.getWidth() && activeCreatePreset.height === canvas.getHeight();
  const dimensions = matchesPreset ? activeCreatePreset.dimensions : `${actualDimensions}${activeCreatePreset ? ' · custom size' : ''}`;
  const nameNode = $('#workspaceContextName');
  const presetNode = $('#workspaceContextPreset');
  if (nameNode) nameNode.textContent = workspaceName;
  if (presetNode) presetNode.textContent = `${presetName} · ${dimensions}`;
  const contextNode = $('#workspaceContext');
  if (contextNode) contextNode.setAttribute('aria-label', `${workspaceName}, ${presetName}, ${dimensions}`);
}
function currentTwoSidedPreset() {
  return activeCreatePreset?.id === 'business-card' || activeCreatePreset?.id === 'invitation';
}
function currentDesignSide() {
  return activeCreatePreset?.id === 'invitation' ? activeInvitationSide : activeBusinessCardSide;
}
function setCurrentDesignSide(side) {
  if (activeCreatePreset?.id === 'invitation') activeInvitationSide = side;
  else activeBusinessCardSide = side;
}
function applyBusinessCardSideVisibility() {
  const enabled = currentTwoSidedPreset();
  const side = currentDesignSide();
  canvas.getObjects().forEach(obj => {
    if (enabled) {
      if (!obj.fvBusinessCardSide) obj.fvBusinessCardSide = 'front';
      if (obj.fvLayerVisible == null) obj.fvLayerVisible = obj.visible !== false;
      obj.visible = obj.fvBusinessCardSide === side && obj.fvLayerVisible !== false;
    } else if (obj.fvLayerVisible != null) {
      obj.visible = obj.fvLayerVisible !== false;
    }
  });
  renderBusinessCardSideControls();
}
function renderBusinessCardSideControls() {
  const businessHost = $('#businessCardSides');
  const invitationHost = $('#invitationSides');
  const host = activeCreatePreset?.id === 'invitation' ? invitationHost : businessHost;
  if (businessHost) businessHost.hidden = activeCreatePreset?.id !== 'business-card';
  if (invitationHost) invitationHost.hidden = activeCreatePreset?.id !== 'invitation';
  if (!host) return;
  const side = currentDesignSide();
  $$('[data-design-side]', host).forEach(button => {
    const active = button.dataset.designSide === side;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
    button.tabIndex = 0;
  });
  const note = host.querySelector('[data-side-note]');
  if (note) note.textContent = side === 'front'
    ? 'Design the front. Switch to Back to create the reverse side independently.'
    : 'Design the reverse side. Front-side objects stay separate and will not appear here.';
}
function switchBusinessCardSide(side) {
  if (!currentTwoSidedPreset() || !['front', 'back'].includes(side) || side === currentDesignSide()) return;
  endPreview();
  canvas.discardActiveObject();
  setCurrentDesignSide(side);
  applyBusinessCardSideVisibility();
  canvas.requestRenderAll();
  renderLayers(); renderProps();
  commit();
}
$$('[data-design-side]').forEach(button => {
  button.addEventListener('click', () => switchBusinessCardSide(button.dataset.designSide));
});
function refreshSharedToolVisibility() {
  const qrTool = $('#sharedQrTool');
  if (!qrTool) return;

  const workspace = activeWorkspaceContext?.workspace;
  const availableTools = workspace?.tools || [];
  const available = availableTools.includes('qr-code');
  const placement = activeCreatePreset?.id === 'invitation'
    ? 'invitation'
    : (workspace?.qrPlacement || '');
  const slotIds = {
    invitation: 'invitationBlocks',
    graphic: 'qrToolSlotGraphic',
    social: 'qrToolSlotSocial',
    documents: 'qrToolSlotDocuments'
  };
  const target = slotIds[placement] ? $('#' + slotIds[placement]) : null;
  ['qrToolSlotGraphic', 'qrToolSlotSocial', 'qrToolSlotDocuments'].forEach(id => {
    const slot = $('#' + id);
    if (slot) slot.hidden = true;
  });

  // Reuse one shared tool, but position it according to the active workflow.
  // Invitation retains its original RSVP-adjacent position; other workspaces
  // place QR after their higher-priority tools rather than at the top of Elements.
  if (available && target) {
    target.appendChild(qrTool);
    qrTool.hidden = false;
    target.hidden = false;
  } else {
    qrTool.hidden = true;
    ['qrToolSlotGraphic', 'qrToolSlotSocial', 'qrToolSlotDocuments'].forEach(id => {
      const slot = $('#' + id);
      if (slot) slot.hidden = true;
    });
  }
}
function applyWorkspaceContext(workspaceId, presetId) {
  activeWorkspaceContext = resolveWorkspaceContext(workspaceId, presetId);
  activeCreatePreset = activeWorkspaceContext.preset;
  refreshSharedToolVisibility();
  if (activeCreatePreset?.id === 'invitation') syncInvitationForm();
  document.body.classList.toggle('business-card-active', activeCreatePreset?.id === 'business-card');
  document.body.classList.toggle('flyer-active', activeCreatePreset?.id === 'flyer');
  document.body.classList.toggle('invitation-active', activeCreatePreset?.id === 'invitation');
  document.body.classList.toggle('poster-active', activeCreatePreset?.id === 'poster');
  applyBusinessCardSideVisibility();
  const timelineEnabled = !!activeWorkspaceContext.workspace && activeWorkspaceContext.workspace.editorType === 'timeline-canvas' && (!activeCreatePreset || activeCreatePreset.timeline !== false);
  document.body.classList.toggle('timeline-enabled', timelineEnabled);
  document.body.classList.toggle('preset-static', !timelineEnabled);
  const designProfile = activeCreatePreset?.designProfile || 'general';
  document.body.dataset.designProfile = designProfile;
  const bleedToggle = $('#toggleBleed');
  if (bleedToggle) {
    bleedToggle.hidden = designProfile !== 'print';
    bleedToggle.setAttribute('aria-label', designProfile === 'print' ? 'Show 3 mm print trim margin' : 'Print trim margin unavailable for this preset');
  }
  const safeAreaToggle = $('#toggleSafeArea');
  if (safeAreaToggle) {
    const safeLabel = safeAreaToggle.querySelector('span');
    if (safeLabel) safeLabel.textContent = designProfile === 'print' ? 'Safe area' : 'Safe area';
    safeAreaToggle.title = designProfile === 'print' ? 'Show print-safe area' : 'Show content-safe area';
  }
  const videoExport = $('#quickVideoExport'); if (videoExport) videoExport.hidden = !timelineEnabled;
  if (!timelineEnabled) document.body.classList.remove('sheet-tl');
  refreshWorkspaceContextLabel();
  return activeWorkspaceContext;
}
function applyProjectWorkspaceContext(project) {
  const metadata = project?.flowva || project?.workspace || null;
  const workspaceId = metadata?.workspaceId || metadata?.workspace?.id || metadata?.id || project?.workspaceId || null;
  const presetId = metadata?.presetId || metadata?.workspace?.presetId || metadata?.preset || project?.presetId || null;
  if (workspaceId || presetId) applyWorkspaceContext(workspaceId, presetId);
}
applyWorkspaceContext(activeWorkspaceContext.workspaceId, activeWorkspaceContext.presetId);
if (editorParams.get('project_name')) $('#projectName').value = editorParams.get('project_name').slice(0, 90);

$('#btnUndo').onclick = undo; $('#btnRedo').onclick = redo;
renderEditorAssetLibrary();
$('#closeSaveGuide')?.addEventListener('click', () => { const guide = $('#saveGuide'); if (guide) guide.hidden = true; });
$('#btnZoomIn').onclick = () => setZoom(S.zoom * 1.2); $('#btnZoomOut').onclick = () => setZoom(S.zoom / 1.2); $('#btnFit').onclick = fitZoom;
$('#btnSave').onclick = saveWorkingProject;
$('#btnDownloadProject').onclick = saveProjectFile;
$('#btnCloudSave').onclick = saveToWorkspace;
if (!CONFIG.BACKEND_ENABLED) $('#btnCloudSave').style.display = 'none';
$('#btnOpenProject').onclick = () => $('#projectInput').click();
$('#projectInput').onchange = async e => { const f = e.target.files[0]; if (f) { try { const raw = JSON.parse(await f.text()); const project = window.FlowvaProjectEngine ? FlowvaProjectEngine.unpackProject(raw) : raw; openProject(project); } catch (error) { toast(error.message || 'Invalid project file', 'error'); } } e.target.value = ''; };
$('#btnNew').onclick = () => {
  if (canvas.getObjects().length && !confirm('Start a new design? Unsaved changes will be lost.')) return;
  endPreview(); clearAll();
  activeBusinessCardSide = 'front';
  resizeCanvas(activeCreatePreset?.width || 1080, activeCreatePreset?.height || 1080);
  applyBusinessCardSideVisibility();
  $('#projectName').value = activeCreatePreset ? `Untitled ${activeCreatePreset.title.toLowerCase()}` : 'Untitled design';
  workspaceProjectId = null;
  const cleanUrl = new URL(location.href); cleanUrl.searchParams.delete('project_id');
  history.replaceState({}, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
  resetHistory(); renderProps();
};
$('#projectName').oninput = () => { S.dirty = true; hasUserChanges = true; setSaveStatus('Unsaved changes', 'pending'); };
scroller.addEventListener('wheel', e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); setZoom(S.zoom * (e.deltaY < 0 ? 1.08 : 0.92)); } }, { passive: false });
// re-fit on window resize, but not while typing (the phone keyboard opening also fires "resize")
window.addEventListener('resize', () => {
  if (isTypingInField(document.activeElement)) return;
  if (isFitted()) fitZoom();          // a zoom/pan the user chose is never overridden
});

document.addEventListener('keydown', e => {
  const tag = (e.target.tagName || '').toLowerCase(), o = canvas.getActiveObject();
  if (['input', 'textarea', 'select'].includes(tag) || (o && o.isEditing)) return;
  const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if (mod && k === 'y') { e.preventDefault(); redo(); }
  else if (mod && k === 'c') { copy(); }
  else if (mod && k === 'v') { e.preventDefault(); paste(); }
  else if (mod && k === 'd') { e.preventDefault(); duplicate(); }
  else if (mod && k === 's') { e.preventDefault(); saveWorkingProject(); }
  else if (mod && k === 'a') { e.preventDefault(); canvas.discardActiveObject(); const s = new fabric.ActiveSelection(canvas.getObjects().filter(x => x.visible !== false && !x.fvLocked), { canvas }); canvas.setActiveObject(s); canvas.requestRenderAll(); }
  else if (k === 'backspace' && o && o.type === 'group' && collectTextObjects(o).length) {
    // Backspace on a selected block usually means "I'm trying to erase its text", not "delete the block".
    e.preventDefault(); toast('Double-click the text to edit it. Press Delete to remove the whole block.');
  }
  else if (k === 'delete' || k === 'backspace') { e.preventDefault(); deleteSel(); }
  else if (k === ' ') { e.preventDefault(); tl.playing ? pause() : play(); }
  else if (k === 'escape') { canvas.discardActiveObject(); canvas.requestRenderAll(); }
  else if (o && k.startsWith('arrow') && !o.fvLocked) {
    e.preventDefault(); const d = e.shiftKey ? 10 : 1;
    o.set({ left: o.left + (k === 'arrowright' ? d : k === 'arrowleft' ? -d : 0), top: o.top + (k === 'arrowdown' ? d : k === 'arrowup' ? -d : 0) });
    o.setCoords(); canvas.requestRenderAll(); syncFields(); commit();
  }
});

/* ---- start ---- */
(async function init() {
  icons(); syncSizeSelect(); renderBrand(); renderUploads(); loadTemplatePanel();
  document.body.classList.toggle('embedded', S.embedded);
  if (activeCreatePreset && editorParams.get('fresh') === '1') {
    resizeCanvas(activeCreatePreset.width, activeCreatePreset.height);
    syncSizeSelect();
    applyWorkspaceContext(activeWorkspaceContext.workspaceId, activeWorkspaceContext.presetId);
    if (!editorParams.get('project_name')) $('#projectName').value = `Untitled ${activeCreatePreset.title.toLowerCase()}`;
  }
  loadFont('Inter').then(() => canvas.requestRenderAll());
  fitZoom(); renderProps();

  // expose the helpers FIRST so mobile.js (pinch-zoom etc.) can use them right away
  window.FlowvaEditor = { canvas, exportAs, loadFromUrl, setZoom, fitZoom, getZoom: () => S.zoom, isFitted };

  // 1) a link like ?file_url=... wins; 2) otherwise restore the last auto-save
  let recovery = null;
  const freshSession = editorParams.get('fresh') === '1';
  try { if (!freshSession) recovery = window.FlowvaProjectEngine?.loadRecovery ? await FlowvaProjectEngine.loadRecovery() : null; } catch (error) { console.warn('Could not read recovery data:', error); }
  const legacySaved = localStorage.getItem('flowva_autosave_v1');
  if (S.sourceUrl) { resetHistory(); await loadFromUrl(S.sourceUrl); }
  else if (workspaceProjectId) {
    let localProject = null;
    try { if (window.FlowvaProjectEngine?.getProject) localProject = await FlowvaProjectEngine.getProject(workspaceProjectId); } catch (e) { console.warn('Local project lookup failed:', e); }
    if (localProject) { if (localProject.content) openProject(localProject.content); else { if (localProject.title) $('#projectName').value = localProject.title; resetHistory(); } }
    else if (window.FlowvaAPI && CONFIG.BACKEND_ENABLED) {
      try { const result = await FlowvaAPI.projects.get(workspaceProjectId); if (result.data && result.data.payload) openProject(result.data.payload); else if (result.data && result.data.title) $('#projectName').value = result.data.title; else resetHistory(); }
      catch (e) { toast('Could not load workspace project: ' + e.message, 'error'); resetHistory(); }
    } else { toast('This project is not available in this browser.', 'error'); resetHistory(); }
  }
  else if (!freshSession && recovery?.snapshot) { try { openProject(recovery.snapshot); toast('Recovered your last editing session', 'ok'); } catch { resetHistory(); } }
  else if (!freshSession && legacySaved) { try { openProject(JSON.parse(legacySaved)); toast('Restored your last session', 'ok'); } catch { resetHistory(); } }
  else { resetHistory(); }
  // Do not create a Projects entry merely by opening the editor. A local project record is created only after an explicit browser Save. .flowva downloads remain portable files, not browser Projects entries.
  const assetId = editorParams.get('asset_id');
  if (assetId && window.FlowvaProjectEngine?.getAsset) {
    try { const asset = await FlowvaProjectEngine.getAsset(assetId); if (asset?.blob) await handleFile(new File([asset.blob], asset.name, { type: asset.type || asset.blob.type })); else toast('That asset is no longer available in this browser.', 'error'); }
    catch (e) { toast('Could not open this library asset: ' + e.message, 'error'); }
  }
  editorReadyForEdits = true;
  startRenderLoop();
  if (S.embedded && CONFIG.MARKETPLACE_ORIGIN) (window.opener || window.parent).postMessage({ type: 'FLOWVA_EDITOR_READY' }, CONFIG.MARKETPLACE_ORIGIN);
})();

})();