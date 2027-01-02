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
               'fvBusinessCardSide','fvLayerVisible','fvOriginalImageWidth','fvOriginalImageHeight','fvCropScaleX','fvCropScaleY','fvCropAppliedScaleX','fvCropAppliedScaleY','fvImageMask','fvImageAdjustments','fvTextEffectPreset','fvTextEffectOriginalFill','fvTextEffectOriginalStroke','fvTextEffectOriginalStrokeWidth','fvTextEffectOriginalShadow','fvIsCanvasBackground','fvFramePlaceholder','fvBrochureSection','fvBrochureTemplate','fvBrochureBg','fvFrameMask','fvFrameWidth','fvFrameHeight','fvPhotoFrameGroup','fvPhotoFrameKind','fvDuotone','fvFlyerBlock','fvPosterBlock','fvPosterLayeredSubject','fvPosterSubjectPlaceholder','fvQrConfig','fvQrVector','fvQrModuleCount','fvInvitationField','fvLhRole','fvLhPage','fvLhField','fvLhSep','fvLhHidden','fvLhBrandField','fvLhBrandRole','fvLhBrandProp','fvLhLogo','fvLhPageNum','fvLhTpl','fvLhJoin','fvLhStart','fvLhWm','fvLhPat','fvLhZoneFill','fvDelvaGeneration',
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
// Brochure Page: the fold-aware document (null for other presets and for pre-fold-aware brochure projects),
// which sheet face is being edited ('outside' | 'inside') and which panel is highlighted.
let brochureDoc = null;
let activeBrochureSide = 'outside';
let activeBrochurePanelId = null;
let brochureGuidesOn = true;
// Editor-only guide switches (remembered in this browser; never saved in the project and never exported).
const BROCHURE_GUIDE_DEFAULTS = { bleed: true, panels: true, folds: true, safe: true, labels: true, dim: true };
let brochureGuideOpts = { ...BROCHURE_GUIDE_DEFAULTS };
try { const saved = JSON.parse(localStorage.getItem('flowva_brochure_guides_v1') || 'null'); if (saved && typeof saved === 'object') Object.keys(BROCHURE_GUIDE_DEFAULTS).forEach(k => { if (typeof saved[k] === 'boolean') brochureGuideOpts[k] = saved[k]; }); } catch { /* storage unavailable: defaults */ }
let brochureLayoutCache = null;
// Letterhead (section 15): null outside the Letterhead preset. Declared here so history/restore code that runs early can read it.
let letterDoc = null;
let lhView = { page: 1, mode: 'letter', zone: 'hdr1' };       // page shown; mode = letter | stationery
let lhBusy = false, lhLastSig = '', lhCheckTimer = 0;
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
  // While the workspace has not been laid out yet (or is collapsed) its size is meaningless; fitting then
  // produces a wrong zoom that stays until the next tap. The ResizeObserver below re-fits once it has a real size.
  if (scroller.clientWidth < 80 || scroller.clientHeight < 80) return;
  const pad = window.innerWidth <= 900 ? 24 : 90;      // less empty margin on phones
  const reserve = isLetterheadActive() && letterDoc ? 68 : 0;   // room under the page for the Letterhead page bar, so it never covers the footer
  const aw = scroller.clientWidth - pad, ah = scroller.clientHeight - pad - reserve;
  setZoom(Math.min(aw / canvas.getWidth(), ah / canvas.getHeight(), 1.5));
  S.fitZoom = S.zoom;                                  // remember what "fitted" looked like
  scroller.scrollLeft = 0; scroller.scrollTop = 0;     // a fitted sheet is fully visible; never leave it scrolled to a corner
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
  if (document.body.classList.contains('business-card-active') || document.body.classList.contains('invitation-active') || document.body.classList.contains('brochure-active')) {
    // A user-created duplicate or paste belongs to the side currently being edited.
    // During project restore, preserve the side tag already stored in the file.
    // Brochure: Outside = 'front', Inside = 'back'.
    if (!S.restoring) o.fvBusinessCardSide = document.body.classList.contains('invitation-active') ? activeInvitationSide : document.body.classList.contains('brochure-active') ? brochureSideTag() : activeBusinessCardSide;
    else if (!o.fvBusinessCardSide) o.fvBusinessCardSide = 'front';
    if (o.fvLayerVisible == null) o.fvLayerVisible = true;
  }
  if (isLetterheadActive()) lhTagNewObject(o);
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
    ...((activeCreatePreset?.id === 'brochure-page' || activeCreatePreset?.id === 'brochure-bi-fold') && brochureDoc ? { brochure: { ...brochureDoc, activeSide: activeBrochureSide, activePanel: activeBrochurePanelId } } : {}),
    ...(isLetterheadActive() && letterDoc ? { letterhead: { doc: JSON.parse(JSON.stringify(letterDoc)), view: { ...lhView } } } : {}),
    removedCustomFonts: [...removedCustomFonts],
  };
  return json;
}
// Auto-save is intentionally silent; there is no visible status label in the editor chrome.
function setSaveStatus(message = 'Saved', state = 'saved') { const node = $('#saveStatus'); if (!node) return; const label = node.querySelector('span'); if (label) label.textContent = message; node.dataset.state = state; }
function commit() {
  if (S.restoring) return;
  if (letterDoc) lhScheduleCheck();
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
  // Brochure document: absent in other presets and in brochure projects saved before fold-aware brochures.
  const savedBrochure = json?.flowva?.brochure;
  brochureDoc = savedBrochure && typeof savedBrochure === 'object' ? brochureNormalizeDoc(savedBrochure) : null;
  brochureLayoutCache = null;
  activeBrochureSide = savedBrochure?.activeSide === 'inside' ? 'inside' : 'outside';
  activeBrochurePanelId = typeof savedBrochure?.activePanel === 'string' ? savedBrochure.activePanel : null;
  // Letterhead document (stationery, margins, fields, brand, body text): absent in other presets and in plain legacy projects.
  const savedLetter = json?.flowva?.letterhead;
  letterDoc = savedLetter?.doc && typeof savedLetter.doc === 'object' ? lhNormalizeDoc(savedLetter.doc) : null;
  lhView = letterDoc ? { page: Math.max(1, Number(savedLetter?.view?.page) || 1), mode: savedLetter?.view?.mode === 'stationery' ? 'stationery' : 'letter', zone: ['hdr1','hdrN','ftr','bg'].includes(savedLetter?.view?.zone) ? savedLetter.view.zone : 'hdr1' } : { page: 1, mode: 'letter', zone: 'hdr1' };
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
    if (letterDoc) lhAfterRestore();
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
function openPublishTemplate() {
  const modal = $('#publishTemplateModal');
  if (!modal) return;
  $('#publishTitle').value = $('#projectName').value || '';
  if ($('#publishCategory') && !$('#publishCategory').value.trim()) $('#publishCategory').value = activeWorkspaceContext?.workspace?.label || activeCreatePreset?.category || 'Design templates';
  modal.hidden = false;
  $('#publishTitle').focus();
}
function closePublishTemplate() {
  const modal = $('#publishTemplateModal');
  if (modal) modal.hidden = true;
}
function dataUrlToBlob(dataUrl) {
  const parts = String(dataUrl || '').split(',');
  if (parts.length !== 2 || !parts[0].startsWith('data:')) throw new Error('Could not prepare the project thumbnail.');
  const mime = parts[0].slice(5).split(';')[0] || 'image/jpeg';
  const binary = atob(parts[1]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}
async function publishEditableTemplate(event) {
  event?.preventDefault?.();
  const submit = $('#submitPublishTemplate');
  if (!window.FlowvaAPI?.templates?.publish) return toast('Marketplace publishing is unavailable.', 'error');
  const title = $('#publishTitle').value.trim();
  const description = $('#publishDescription').value.trim();
  const category = $('#publishCategory').value.trim();
  const priceLocal = Number($('#publishPrice').value);
  const currency = $('#publishCurrency').value.trim().toUpperCase();
  if (title.length < 3 || description.length < 10 || category.length < 2 || !Number.isFinite(priceLocal) || priceLocal <= 0 || !/^[A-Z]{3}$/.test(currency)) {
    return toast('Complete the title, description, category, price and 3-letter currency.', 'error');
  }
  submit.disabled = true;
  submit.textContent = 'Preparing editable project…';
  try {
    const payload = await portableSnapshot(true);
    const projectJson = JSON.stringify(payload);
    if (projectJson.length > 24 * 1024 * 1024) throw new Error('This editable project is larger than the marketplace upload limit. Reduce its embedded media and try again.');
    const safeName = title.replace(/[^a-z0-9._-]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 100) || 'flowva-template';
    const projectFile = new File([projectJson], safeName + '.flowva', { type: 'application/json' });
    const thumbnailBlob = dataUrlToBlob(makeThumbnail());
    const thumbnailFile = new File([thumbnailBlob], safeName + '-preview.jpg', { type: thumbnailBlob.type || 'image/jpeg' });
    const form = new FormData();
    form.append('file', projectFile);
    form.append('thumbnail', thumbnailFile);
    form.append('title', title);
    form.append('description', description);
    form.append('category', category);
    form.append('priceLocal', String(priceLocal));
    form.append('currency', currency);
    form.append('tags', JSON.stringify(['FlowvaCanvas', 'Editable template']));
    submit.textContent = 'Uploading for review…';
    const result = await FlowvaAPI.templates.publish(form);
    closePublishTemplate();
    toast('Template submitted for marketplace review. Status: ' + (result.data?.status || 'PENDING'), 'ok');
  } catch (error) {
    toast(error.message || 'Could not publish this editable template.', 'error');
  } finally {
    submit.disabled = false;
    submit.textContent = 'Submit for review';
  }
}

async function saveToWorkspace() {
  if (!window.FlowvaAPI) return toast('Workspace API is unavailable', 'error');
  try {
    setSaveStatus('Preparing editable media…', 'saving');
    const payload = await portableSnapshot(true);
    const data = { title: $('#projectName').value || 'Untitled design', payload, thumbnail: makeThumbnail() };
    const result = workspaceProjectId
      ? await FlowvaAPI.projects.update(workspaceProjectId, data)
      : await FlowvaAPI.projects.create(data);
    workspaceProjectId = result.data.id;
    const nextUrl = new URL(location.href);
    nextUrl.searchParams.set('project_id', workspaceProjectId);
    history.replaceState({}, '', nextUrl.pathname + nextUrl.search + nextUrl.hash);
    if (window.FlowvaProjectEngine?.saveRecovery) await FlowvaProjectEngine.saveRecovery(payload);
    S.dirty = false;
    setSaveStatus('Saved', 'saved');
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
    activeBrochureSide = 'outside'; activeBrochurePanelId = null;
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
function addVideo(url, name, mime = '', sourceBlob = null, generationMeta = null) {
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
    if (generationMeta && typeof generationMeta === 'object') img.fvDelvaGeneration = generationMeta;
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
  // Brochure: align within the safe area of the panel the object is in, not the whole sheet.
  const frame = brochureAlignFrame(o) || lhAlignFrame(o) || { x: 0, y: 0, w: W, h: H };
  const d = { left: [frame.x - r.left, 0], center: [frame.x + frame.w / 2 - (r.left + r.width / 2), 0], right: [frame.x + frame.w - (r.left + r.width), 0],
              top: [0, frame.y - r.top], middle: [0, frame.y + frame.h / 2 - (r.top + r.height / 2)], bottom: [0, frame.y + frame.h - (r.top + r.height)] }[kind];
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
  if (!o && isLetterheadActive() && letterDoc) { el.innerHTML = lhPropsSummary(); return icons(); }
  if (!o && isBrochureActive() && brochureDoc) {
    // The sheet size comes from the brochure setup; a free Width/Height box would break the panel geometry.
    const l = getBrochureLayout();
    el.innerHTML = sec('Brochure sheet', `<p class="hint">${esc(brochureContextLabel())}<br>Canvas ${l.canvas.w} × ${l.canvas.h} px including ${brochureFmtLen(l.bleedMm, l.doc.unit)} bleed. Change the format, paper or bleed in Brochure setup.</p><div class="fields"><button class="ghost wide" style="grid-column:1/-1" data-act="brochure-setup">Brochure setup…</button>${colF('Background', 'cbg', canvas.backgroundColor || '#ffffff')}</div>`)
      + `<p class="hint">Click any object to edit it. Click the sheet to choose which panel you are working in.</p>`;
    return icons();
  }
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
  if (b.dataset.act === 'brochure-setup') { openBrochureSetup({ invoker: b }); return; }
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
  const objs = (letterDoc && isLetterheadActive() ? allObjects.filter(lhObjectInEditSet) : currentTwoSidedPreset() ? allObjects.filter(o => (o.fvBusinessCardSide || 'front') === currentDesignSide()) : allObjects).slice().reverse();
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
    if (!gesture || e.pointerId !== gesture.id || !float.classList.contains('is-collapsed')) return;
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
  if (isBrochureActive() && brochureDoc) { const t = brochureSnapTargets(); targetsX.push(...t.x); targetsY.push(...t.y); }   // panel edges, folds, centres, safe margins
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
// Fabric also fires after:render while it draws OFFSCREEN copies (auto-save thumbnail, exports, previews) with a temporarily
// different canvas size. Those renders must never touch the on-screen overlay; resizing it then left the guides magnified
// (and the view looking "zoomed into a corner") until the next real render.
const isOffscreenRender = e => !!(e && e.ctx && e.ctx !== canvas.getContext());
canvas.on('after:render', e => {
  if (!precisionOverlay || isOffscreenRender(e)) return;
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
  // Letterhead: every page is exported (or the current one), with stationery, watermark and page numbers for that page.
  if (isLetterheadActive() && letterDoc && ['png', 'jpg', 'webp', 'svg', 'pdf'].includes(fmtName)) return exportLetterhead(fmtName, options);
  // Fold-aware brochures have their own print-aware export (trim + bleed, Outside/Inside pages, marks).
  if (isBrochureActive() && brochureDoc && ['png', 'jpg', 'webp', 'svg', 'pdf'].includes(fmtName)) return exportBrochure(fmtName, options);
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
  if (isLetterheadActive() && letterDoc) updateLetterheadStudio(format);
  else { const lf = $('#letterExportFields'); if (lf) lf.hidden = true; }
  if (isBrochureActive()) updateBrochureStudio(format);
  else { const bf = $('#brochureExportFields'); if (bf) bf.hidden = true; const dl = $('#pdfDpiField span'); if (dl) dl.textContent = 'PDF print resolution'; }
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
  if ($('#studioBrochureSides')) { $('#studioBrochureSides').value = 'both'; $('#studioBrochureBleed').checked = true; $('#studioBrochureMarks').checked = true; $('#studioBrochureGuideRef').checked = false; }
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
['studioLetterPages','studioFormat','studioWidth','studioQuality','studioTransparent','studioDpi','studioBusinessCardBothSides','studioInvitationBothSides','studioFlyerBleed','studioFlyerCropMarks','studioBrochureSides','studioBrochureBleed','studioBrochureMarks','studioBrochureGuideRef'].forEach(id => { const node = $('#'+id); if (node) node.addEventListener('input', updateStudioSummary); });
$('#studioDpi').addEventListener('change', updateStudioSummary);
$('#runStudioExport').onclick = async () => {
  const format = $('#studioFormat').value;
  if (isLetterheadActive() && letterDoc && format !== 'video') {
    closeExportStudio(); await exportLetterhead(format, { dpi: Number($('#studioDpi').value) || 300, pages: $('#studioLetterPages')?.value || 'all', quality: Number($('#studioQuality').value) }); return;
  }
  if (isBrochureActive() && brochureDoc && format !== 'video') {
    const opts = { dpi: Number($('#studioDpi').value) || 300, sides: $('#studioBrochureSides').value, bleed: !!$('#studioBrochureBleed').checked, marks: !!$('#studioBrochureMarks').checked,
      guideRef: !!$('#studioBrochureGuideRef').checked, quality: Number($('#studioQuality').value) };
    closeExportStudio(); await exportBrochure(format, opts); return;
  }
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
  const parentWindow = window.opener || window.parent;
  const fromMarket = !!CONFIG.MARKETPLACE_ORIGIN && e.origin === CONFIG.MARKETPLACE_ORIGIN;
  const fromDelva = !!CONFIG.DELVA_ORIGIN && e.origin === CONFIG.DELVA_ORIGIN;
  if (!S.embedded || e.source !== parentWindow || (!fromMarket && !fromDelva)) return;
  if (fromDelva && e.data && e.data.type === 'FLOWVA_DELVA_SESSION' && typeof e.data.accessToken === 'string') {
    window.FlowvaAPI?.setAccessToken(e.data.accessToken);
    e.source.postMessage({ type: 'FLOWVA_EDITOR_SESSION_READY' }, CONFIG.DELVA_ORIGIN);
    return;
  }
  if (fromMarket && e.data && e.data.type === 'FLOWVA_LOAD_FILE' && typeof e.data.url === 'string' && /^https?:\/\//i.test(e.data.url)) { S.sourceUrl = e.data.url; loadFromUrl(e.data.url); }
  // DELVA transfers a protected Blob only after Flowva authentication and
  // ownership checks. Never accept a browser-supplied ownership claim or URL.
  if (fromDelva && e.data && e.data.type === 'FLOWVA_DELVA_LOAD_VIDEO') {
    const blob = e.data.blob;
    const mime = typeof e.data.mime === 'string' ? e.data.mime.toLowerCase() : '';
    const name = typeof e.data.filename === 'string'
      ? e.data.filename.replace(/[^a-zA-Z0-9._ -]/g, '').slice(0, 120)
      : 'DELVA video.mp4';
    if (!(blob instanceof Blob) || blob.size < 1 || blob.size > 200 * 1024 * 1024) {
      toast('The DELVA video is missing or exceeds the 200 MB editor import limit.', 'error');
      return;
    }
    if (!['video/mp4', 'video/webm'].includes(mime) ||
        (blob.type && !['video/mp4', 'video/webm', 'application/octet-stream'].includes(blob.type.toLowerCase()))) {
      toast('DELVA sent an unsupported video format. Use MP4 or WebM.', 'error');
      return;
    }
    const url = URL.createObjectURL(blob);
    imageObjectUrls.add(url);
    const rawGeneration = e.data.generation && typeof e.data.generation === 'object' ? e.data.generation : {};
    const generationMeta = {
      prompt: typeof rawGeneration.prompt === 'string' ? rawGeneration.prompt.slice(0, 5000) : '',
      style: typeof rawGeneration.style === 'string' ? rawGeneration.style.slice(0, 40) : '',
      duration: typeof rawGeneration.duration === 'string' ? rawGeneration.duration.slice(0, 20) : '',
      aspectRatio: typeof rawGeneration.aspectRatio === 'string' ? rawGeneration.aspectRatio.slice(0, 10) : '',
      mood: typeof rawGeneration.mood === 'string' ? rawGeneration.mood.slice(0, 80) : '',
      camera: typeof rawGeneration.camera === 'string' ? rawGeneration.camera.slice(0, 120) : '',
      promptId: typeof rawGeneration.promptId === 'string' ? rawGeneration.promptId.slice(0, 100) : '',
      generatedAt: typeof rawGeneration.generatedAt === 'string' ? rawGeneration.generatedAt.slice(0, 40) : '',
    };
    addVideo(url, name || 'DELVA video.mp4', mime, blob, generationMeta);
  }
  // DELVA may request only a small, explicitly allowlisted set of canvas edits.
  // The user chooses Apply in DELVA; destructive actions are confirmed there too.
  if (fromDelva && e.data && e.data.type === 'FLOWVA_DELVA_COMMAND') {
    const commandId = typeof e.data.commandId === 'string' ? e.data.commandId.slice(0, 80) : '';
    const command = e.data.command && typeof e.data.command === 'object' ? e.data.command : {};
    let ok = false, message = 'That DELVA command is not supported.';
    try {
      if (command.type === 'add_text' && typeof command.text === 'string' && command.text.trim() && command.text.length <= 500 && ['heading', 'body'].includes(command.role)) {
        const fontSize = command.role === 'heading' ? 96 : 42;
        const item = new fabric.Textbox(command.text.trim(), {
          fontFamily: 'Inter', fontSize, fontWeight: command.role === 'heading' ? 'bold' : 'normal',
          fill: COLORS.dark, width: Math.min(800, canvas.getWidth() * 0.8), textAlign: 'left'
        });
        canvas.add(item); item.viewportCenter ? item.viewportCenter() : item.center();
        item.setCoords(); canvas.setActiveObject(item); canvas.requestRenderAll();
        commit(); renderProps(); renderLayers();
        ok = true; message = 'Text added to the FlowvaCanvas design.';
      } else if (command.type === 'replace_selected_text' && typeof command.text === 'string' && command.text.trim() && command.text.length <= 500) {
        const active = canvas.getActiveObject();
        const targets = [...new Set(collectTextObjects(active))];
        if (!targets.length) message = 'Select a text layer in FlowvaCanvas first.';
        else {
          targets.forEach(item => { item.set('text', command.text.trim()); item.initDimensions?.(); item.setCoords(); });
          canvas.requestRenderAll(); commit(); renderProps(); renderLayers();
          ok = true; message = 'Selected text updated in FlowvaCanvas.';
        }
      } else if (command.type === 'set_selected_text_color' && typeof command.color === 'string' && /^#[0-9a-f]{6}$/i.test(command.color)) {
        const active = canvas.getActiveObject();
        const targets = [...new Set(collectTextObjects(active))];
        if (!targets.length) message = 'Select a text layer in FlowvaCanvas first.';
        else {
          targets.forEach(item => { item.set('fill', command.color.toUpperCase()); item.setCoords(); });
          canvas.requestRenderAll(); commit(); renderProps(); renderLayers();
          ok = true; message = 'Selected text colour updated in FlowvaCanvas.';
        }
      } else if (command.type === 'delete_selected') {
        const targets = canvas.getActiveObjects();
        if (!targets.length) message = 'Select an object in FlowvaCanvas first.';
        else {
          canvas.discardActiveObject(); targets.forEach(item => canvas.remove(item));
          canvas.requestRenderAll(); commit(); renderProps(); renderLayers();
          ok = true; message = 'Selected object deleted from FlowvaCanvas.';
        }
      } else if (command.type === 'set_background' && typeof command.color === 'string' && /^#[0-9a-f]{6}$/i.test(command.color)) {
        canvas.backgroundColor = command.color.toUpperCase();
        canvas.requestRenderAll(); commit(); renderProps();
        ok = true; message = 'FlowvaCanvas page background updated.';
      }
    } catch (error) {
      message = 'FlowvaCanvas could not apply that command. Try again after selecting the relevant layer.';
    }
    if (commandId) e.source.postMessage({ type: 'FLOWVA_DELVA_COMMAND_RESULT', commandId, ok, message }, e.origin);
  }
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
// Letterhead is registered here too, so the editor still works if workspaces/registry.js does not list it yet (the registry entry wins when present).
if (workspaceRegistry?.get?.('graphic-design') && !CREATE_CANVAS_PRESETS.letterhead) CREATE_CANVAS_PRESETS.letterhead = {
  id: 'letterhead', title: 'Letterhead', label: 'Letterhead', dimensions: 'A4 · 210 × 297 mm', width: 1240, height: 1754, timeline: false,
  category: 'graphic-design', designProfile: 'print', recommendedExport: 'pdf', exportHint: 'Multi-page PDF, one page per sheet' };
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
  const dimensions = brochureContextLabel() || lhContextLabel() || (matchesPreset ? activeCreatePreset.dimensions : `${actualDimensions}${activeCreatePreset ? ' · custom size' : ''}`);
  const nameNode = $('#workspaceContextName');
  const presetNode = $('#workspaceContextPreset');
  if (nameNode) nameNode.textContent = workspaceName;
  if (presetNode) presetNode.textContent = `${presetName} · ${dimensions}`;
  const contextNode = $('#workspaceContext');
  if (contextNode) contextNode.setAttribute('aria-label', `${workspaceName}, ${presetName}, ${dimensions}`);
}
/* ---------------------------------------------------------------
   13. BROCHURE PAGE — fold-aware document model (Stages 1–2)
   One Fabric document holds the whole sheet. Outside = object side tag 'front' and
   Inside = 'back' (the same fvBusinessCardSide tag the two-sided presets use). Panels are
   geometric regions of the sheet; an object belongs to the panel containing its centre.
   The canvas includes the bleed margin, so artwork can genuinely extend past the trim.
---------------------------------------------------------------- */
/* BROCHURE-GEOMETRY-BEGIN (pure functions: no DOM and no canvas; unit-tested in Node) */
const BROCHURE_BASE_DPI = 150;                       // working resolution of the canvas (same scale as the A4 presets)
const BROCHURE_PX_PER_MM = BROCHURE_BASE_DPI / 25.4;
const BROCHURE_LIMITS = { minSideMm: 80, maxSideMm: 700, maxBleedMm: 10, maxSafeMm: 25, maxAllowanceMm: 30, minPanelMm: 25 };
// Portrait dimensions in millimetres. 'system' decides the default fold allowance.
const BROCHURE_PAPERS = {
  A4:     { label: 'A4',        w: 210,   h: 297,   system: 'metric' },
  A3:     { label: 'A3',        w: 297,   h: 420,   system: 'metric' },
  Letter: { label: 'US Letter', w: 215.9, h: 279.4, system: 'imperial' },
  Legal:  { label: 'US Legal',  w: 215.9, h: 355.6, system: 'imperial' },
  Custom: { label: 'Custom',    w: 210,   h: 297,   system: 'metric' },
};
const BROCHURE_FORMATS = {
  'bi-fold':   { label: 'Bi-fold',                 kind: 'zigzag', fixed: 2, blurb: '1 fold · 2 panels per side' },
  'tri-fold':  { label: 'Tri-fold (letter fold)',  kind: 'cfold',  fixed: 3, blurb: '2 folds · 3 panels per side · narrower folding flap' },
  'z-fold':    { label: 'Z-fold',                  kind: 'zigzag', fixed: 3, blurb: '2 folds in opposite directions · 3 panels per side' },
  'gate-fold': { label: 'Gate-fold',               kind: 'gate',   fixed: 3, blurb: '2 folds · two doors close over a wide centre panel' },
  'accordion': { label: 'Accordion-fold',          kind: 'zigzag', fixed: 0, blurb: '4–8 equal panels, folded in alternating directions' },
};
function brochureDefaultDoc() {
  return { format: 'tri-fold', paper: 'A4', orientation: 'landscape', customW: 210, customH: 297, unit: 'mm',
           bleedMm: 3, safeMm: 5, allowanceMm: null, panelCount: 4 };
}
function brochureNormalizeDoc(raw) {
  const base = brochureDefaultDoc(), L = BROCHURE_LIMITS;
  const d = { ...base, ...(raw && typeof raw === 'object' ? raw : {}) };
  const num = (v, fallback, lo, hi) => { v = Number(v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback; };
  if (!BROCHURE_FORMATS[d.format]) d.format = base.format;
  if (!BROCHURE_PAPERS[d.paper]) d.paper = base.paper;
  d.orientation = d.orientation === 'portrait' ? 'portrait' : 'landscape';
  d.unit = ['mm', 'cm', 'in'].includes(d.unit) ? d.unit : 'mm';
  d.customW = num(d.customW, base.customW, L.minSideMm, L.maxSideMm);
  d.customH = num(d.customH, base.customH, L.minSideMm, L.maxSideMm);
  d.bleedMm = num(d.bleedMm, base.bleedMm, 0, L.maxBleedMm);
  d.safeMm = num(d.safeMm, base.safeMm, 0, L.maxSafeMm);
  d.allowanceMm = (d.allowanceMm == null || d.allowanceMm === '') ? null : num(d.allowanceMm, 0, 0, L.maxAllowanceMm);
  d.panelCount = Math.round(num(d.panelCount, base.panelCount, 4, 8));
  return d;
}
function brochureSystem(doc) {
  return doc.paper === 'Custom' ? (doc.unit === 'in' ? 'imperial' : 'metric') : BROCHURE_PAPERS[doc.paper].system;
}
// Tri-fold: how much narrower the folding flap is than the other two panels (A4 → 97/100/100 mm,
// US Letter → 3⅝/3¹¹⁄₁₆/3¹¹⁄₁₆ in). Gate-fold: how much narrower each door is than a quarter of the sheet.
function brochureDefaultAllowanceMm(format, system) {
  const imperial = system === 'imperial';
  if (format === 'tri-fold') return imperial ? 25.4 / 16 : 3;
  if (format === 'gate-fold') return imperial ? 25.4 / 32 : 1.5;
  return 0;
}
// The sheet is the paper (trim size). Panels run along its LONG edge: a landscape sheet has vertical
// folds with panels side by side; a portrait sheet has horizontal folds with panels stacked.
function brochureSheetMm(doc) {
  const paper = BROCHURE_PAPERS[doc.paper];
  const a = doc.paper === 'Custom' ? doc.customW : paper.w, b = doc.paper === 'Custom' ? doc.customH : paper.h;
  const short = Math.min(a, b), long = Math.max(a, b);
  return doc.orientation === 'landscape'
    ? { w: long, h: short, axis: 'x', length: long }
    : { w: short, h: long, axis: 'y', length: long };
}
function brochurePanelCount(doc) {
  const f = BROCHURE_FORMATS[doc.format];
  return doc.format === 'accordion' ? doc.panelCount : f.fixed;
}
function brochureFaceLengths(doc, length) {
  const f = BROCHURE_FORMATS[doc.format], n = brochurePanelCount(doc);
  const allowance = doc.allowanceMm == null ? brochureDefaultAllowanceMm(doc.format, brochureSystem(doc)) : doc.allowanceMm;
  if (f.kind === 'cfold') {                    // 2·main + flap = length, main = flap + allowance
    const flap = (length - 2 * allowance) / 3, main = flap + allowance;
    return { outside: [flap, main, main], inside: [main, main, flap], allowance };
  }
  if (f.kind === 'gate') {                     // doors on both outer edges, one wide centre panel
    const door = length / 4 - allowance, centre = length - 2 * door;
    return { outside: [door, centre, door], inside: [door, centre, door], allowance };
  }
  const each = length / n;
  return { outside: Array(n).fill(each), inside: Array(n).fill(each), allowance: 0 };
}
/* Panel names. Positions run left→right (landscape) or top→bottom (portrait) as the face is viewed.
   Convention: the front cover is the LAST panel of the outside face, so the folded brochure opens
   like a book (hinge on the cover's leading edge). Turning the sheet over reverses positions, so
   the inside panel at position j is the back of the outside panel at position count-1-j. */
function brochureRoles(doc) {
  const f = BROCHURE_FORMATS[doc.format], n = brochurePanelCount(doc);
  if (f.kind === 'cfold') return { outside: ['Folding flap', 'Back cover', 'Front cover'], inside: ['Inside left', 'Inside center', 'Inside right'] };
  if (f.kind === 'gate') return {
    outside: ['Front cover · right door', 'Back cover', 'Front cover · left door'],
    inside: ['Inside left door', 'Inside center spread', 'Inside right door'] };
  // Zig-zag stacks (bi-fold, Z-fold, accordion): panel k from the front is face-up when k is even.
  // With an even panel count the back cover is on the outside face; with an odd count it is on the inside face.
  const even = n % 2 === 0, outside = [], inside = [];
  for (let i = 0; i < n; i++) {
    if (i === n - 1) outside.push('Front cover');
    else if (i === 0 && even) outside.push('Back cover');
    else outside.push(n === 3 ? (i === 0 ? 'Outside left' : 'Outside center') : `Outside panel ${i + 1}`);
  }
  for (let j = 0; j < n; j++) {
    if (j === n - 1 && !even) inside.push('Back cover');
    else if (n === 2) inside.push(j === 0 ? 'Inside left' : 'Inside right');
    else if (n === 3) inside.push(j === 0 ? 'Inside left' : 'Inside center');
    else inside.push(`Inside panel ${j + 1}`);
  }
  return { outside, inside };
}
function brochureBuildLayout(rawDoc) {
  const doc = brochureNormalizeDoc(rawDoc), L = BROCHURE_LIMITS, ppm = BROCHURE_PX_PER_MM;
  const sheet = brochureSheetMm(doc), lengths = brochureFaceLengths(doc, sheet.length), roles = brochureRoles(doc);
  const bleed = doc.bleedMm, count = lengths.outside.length, errors = [], faces = {};
  const widest = Math.max(...lengths.outside);
  ['outside', 'inside'].forEach(face => {
    const other = face === 'outside' ? 'inside' : 'outside';
    let cursor = 0; const panels = [], folds = [];
    lengths[face].forEach((len, i) => {
      const mm = sheet.axis === 'x' ? { x: cursor, y: 0, w: len, h: sheet.h } : { x: 0, y: cursor, w: sheet.w, h: len };
      panels.push({
        id: `${face}-${i}`, face, index: i, label: roles[face][i], mm, lengthMm: len,
        px: { x: (bleed + mm.x) * ppm, y: (bleed + mm.y) * ppm, w: mm.w * ppm, h: mm.h * ppm },
        backId: `${other}-${count - 1 - i}`, narrow: len < widest - 0.01,
      });
      if (i > 0) folds.push({ axis: sheet.axis, mm: cursor, px: (bleed + cursor) * ppm, between: [`${face}-${i - 1}`, `${face}-${i}`] });
      cursor += len;
    });
    if (lengths[face].some(v => v < L.minPanelMm)) errors.push(`A ${face} panel would be narrower than ${L.minPanelMm} mm. Use a larger sheet, fewer panels or a smaller fold allowance.`);
    faces[face] = { panels, folds };
  });
  if (lengths.outside.some(v => v <= 0)) errors.push('The fold allowance leaves no room for a panel.');
  return {
    doc, sheet, count, bleedMm: bleed, safeMm: doc.safeMm, pxPerMm: ppm, allowanceMm: lengths.allowance,
    canvas: { w: Math.round((sheet.w + 2 * bleed) * ppm), h: Math.round((sheet.h + 2 * bleed) * ppm) },
    trimPx: { x: bleed * ppm, y: bleed * ppm, w: sheet.w * ppm, h: sheet.h * ppm },
    faces, errors,
  };
}
function brochureAllPanels(layout) { return layout.faces.outside.panels.concat(layout.faces.inside.panels); }
function brochurePanelAtPx(layout, face, x, y) {
  const t = layout.trimPx;
  const cx = Math.min(t.x + t.w - 0.001, Math.max(t.x, x)), cy = Math.min(t.y + t.h - 0.001, Math.max(t.y, y));
  const panels = layout.faces[face].panels;
  return panels.find(p => cx >= p.px.x && cx < p.px.x + p.px.w && cy >= p.px.y && cy < p.px.y + p.px.h) || panels[panels.length - 1];
}
// Safe area of one panel: inset from the trim edge AND from the folds (all four sides of the panel).
function brochureSafeRectPx(layout, panel) {
  const inset = Math.min(layout.safeMm * layout.pxPerMm, panel.px.w / 2 - 1, panel.px.h / 2 - 1);
  return { x: panel.px.x + inset, y: panel.px.y + inset, w: Math.max(1, panel.px.w - 2 * inset), h: Math.max(1, panel.px.h - 2 * inset) };
}
function brochureToUnit(mm, unit) { return unit === 'in' ? mm / 25.4 : unit === 'cm' ? mm / 10 : mm; }
function brochureFromUnit(v, unit) { return unit === 'in' ? v * 25.4 : unit === 'cm' ? v * 10 : v; }
function brochureFmtLen(mm, unit) {
  return unit === 'in' ? `${(mm / 25.4).toFixed(3).replace(/0$/, '')} in` : unit === 'cm' ? `${(mm / 10).toFixed(2)} cm` : `${mm.toFixed(1)} mm`;
}
/* BROCHURE-GEOMETRY-END */


/* ----- Brochure: editor integration (uses the existing canvas, side tags, history and overlay canvas) ----- */
const brochureUI = { draft: null, fieldUnit: 'mm', returnFocus: null, first: false };
function isBrochureActive() { return (activeCreatePreset?.id === 'brochure-page' || activeCreatePreset?.id === 'brochure-bi-fold'); }
function brochureSideTag() { return activeBrochureSide === 'inside' ? 'back' : 'front'; }
function getBrochureLayout() {
  if (!brochureDoc) return null;
  const key = JSON.stringify(brochureDoc);
  if (brochureLayoutCache?.key !== key) brochureLayoutCache = { key, layout: brochureBuildLayout(brochureDoc) };
  return brochureLayoutCache.layout;
}
function brochurePanelById(id) {
  const layout = getBrochureLayout();
  return layout ? brochureAllPanels(layout).find(p => p.id === id) || null : null;
}
// The panel being edited. Always a panel of the visible face; repaired if the stored id is stale.
function activeBrochurePanel() {
  const layout = getBrochureLayout(); if (!layout) return null;
  let panel = brochurePanelById(activeBrochurePanelId);
  if (!panel || panel.face !== activeBrochureSide) {
    panel = layout.faces[activeBrochureSide].panels[layout.faces[activeBrochureSide].panels.length - 1];
    activeBrochurePanelId = panel.id;
  }
  return panel;
}
function brochurePanelOfObject(o, forcedFace) {
  const layout = getBrochureLayout(); if (!layout || !o) return null;
  const r = o.getBoundingRect(true, true);
  const face = forcedFace || ((o.fvBusinessCardSide || 'front') === 'back' ? 'inside' : 'outside');
  return brochurePanelAtPx(layout, face, r.left + r.width / 2, r.top + r.height / 2);
}
// Snap targets for the active face: every panel edge (trim and folds), centre and safe-margin edge.
function brochureSnapTargets() {
  const layout = getBrochureLayout(), x = [], y = [];
  if (!layout) return { x, y };
  layout.faces[activeBrochureSide].panels.forEach(p => {
    const s = brochureSafeRectPx(layout, p);
    x.push(p.px.x, p.px.x + p.px.w / 2, p.px.x + p.px.w, s.x, s.x + s.w); y.push(p.px.y, p.px.y + p.px.h / 2, p.px.y + p.px.h, s.y, s.y + s.h);
  });
  return { x, y };
}
function brochureAlignFrame(o) {
  if (!isBrochureActive() || !brochureDoc || !o) return null;
  const panel = brochurePanelOfObject(o, activeBrochureSide), layout = getBrochureLayout();
  return panel ? brochureSafeRectPx(layout, panel) : null;
}
function brochureContextLabel() {
  if (!isBrochureActive() || !brochureDoc) return null;
  const l = getBrochureLayout(), d = l.doc, u = d.unit;
  const paper = d.paper === 'Custom' ? 'Custom' : BROCHURE_PAPERS[d.paper].label;
  return `${BROCHURE_FORMATS[d.format].label.replace(' (letter fold)', '')} · ${paper} ${d.orientation} · ${brochureFmtLen(l.sheet.w, u).replace(/ \w+$/, '')} × ${brochureFmtLen(l.sheet.h, u)}`;
}

/* ---- face + panel navigation ---- */
function setBrochureSide(face, panelId) {
  if (!brochureDoc || !['outside', 'inside'].includes(face)) return;
  if (face === activeBrochureSide && !panelId) return;
  endPreview(); canvas.discardActiveObject();
  const previous = activeBrochurePanel();
  activeBrochureSide = face;
  // Turning the sheet over: land on the panel that is physically behind the one being edited.
  activeBrochurePanelId = panelId || (previous && previous.face !== face ? previous.backId : null) || `${face}-0`;
  applyBusinessCardSideVisibility();
  canvas.requestRenderAll(); renderLayers(); renderProps(); commit();
}
function selectBrochurePanel(id, { fit = false } = {}) {
  const panel = brochurePanelById(id); if (!panel) return;
  if (panel.face !== activeBrochureSide) setBrochureSide(panel.face, id);
  else if (activeBrochurePanelId !== id) { activeBrochurePanelId = id; renderBrochureBar(); canvas.requestRenderAll(); }
  if (fit) fitBrochurePanel(panel);
}
function fitBrochurePanel(panel) {
  panel = panel || activeBrochurePanel(); if (!panel) return;
  const pad = window.innerWidth <= 900 ? 20 : 60;
  setZoom(Math.min((scroller.clientWidth - pad) / panel.px.w, (scroller.clientHeight - pad) / panel.px.h, 3));
  requestAnimationFrame(() => {
    scroller.scrollLeft = stage.offsetLeft + (panel.px.x + panel.px.w / 2) * S.zoom - scroller.clientWidth / 2;
    scroller.scrollTop = stage.offsetTop + (panel.px.y + panel.px.h / 2) * S.zoom - scroller.clientHeight / 2;
  });
}
function selectBrochurePanelContent() {
  const panel = activeBrochurePanel(); if (!panel) return;
  const items = canvas.getObjects().filter(o => o.visible !== false && !o.fvLocked && brochurePanelOfObject(o)?.id === panel.id);
  canvas.discardActiveObject();
  if (!items.length) { canvas.requestRenderAll(); return toast(`There is nothing in “${panel.label}” yet.`); }
  canvas.setActiveObject(items.length === 1 ? items[0] : new fabric.ActiveSelection(items, { canvas }));
  canvas.requestRenderAll();
}
// Copy everything in the active panel into another panel (either face), keeping its position inside the panel.
function copyBrochurePanelContent(targetId) {
  const source = activeBrochurePanel(), target = brochurePanelById(targetId);
  if (!source || !target || source.id === target.id) return toast('Choose a different panel to copy into.');
  const items = canvas.getObjects().filter(o => o.visible !== false && brochurePanelOfObject(o)?.id === source.id);
  if (!items.length) return toast(`There is nothing in “${source.label}” to copy.`);
  const copyable = items.filter(o => o.fvType !== 'video' && o.fvType !== 'lottie');
  const dx = target.px.x - source.px.x, dy = target.px.y - source.px.y;
  canvas.discardActiveObject();
  Promise.all(copyable.map(o => new Promise(resolve => o.clone(resolve, PROPS)))).then(clones => {
    activeBrochureSide = target.face;           // objects are tagged with the face they are added to
    activeBrochurePanelId = target.id;
    let overflow = 0;
    clones.forEach(c => {
      c.fvId = uid(); c.set({ left: c.left + dx, top: c.top + dy, evented: true }); c.setCoords();
      canvas.add(c);
      const r = c.getBoundingRect(true, true);
      if (r.left < target.px.x - 1 || r.top < target.px.y - 1 || r.left + r.width > target.px.x + target.px.w + 1 || r.top + r.height > target.px.y + target.px.h + 1) overflow++;
    });
    applyBusinessCardSideVisibility();
    if (clones.length) canvas.setActiveObject(clones.length === 1 ? clones[0] : new fabric.ActiveSelection(clones, { canvas }));
    canvas.requestRenderAll(); renderLayers(); renderProps(); commit();
    const notes = [];
    if (items.length > copyable.length) notes.push(`${items.length - copyable.length} video/animation object(s) cannot be copied`);
    if (overflow) notes.push(`${overflow} object(s) are larger than “${target.label}” — resize or move them`);
    toast(`Copied ${clones.length} object(s) to “${target.label}”.${notes.length ? ' ' + notes.join('; ') + '.' : ''}`, notes.length ? 'info' : 'ok');
  });
}

/* ---- the docked panel bar ---- */
function renderBrochureBar() {
  const bar = $('#brochureBar'); if (!bar) return;
  const on = isBrochureActive(), quick = $('#brochureQuick');
  bar.hidden = !on; if (quick) quick.hidden = !on;
  const float = $('#brochureFloat'); if (float) {
    const show = on && window.matchMedia('(max-width:900px)').matches; float.hidden = !show;
    if (show && !float.dataset.shown) { float.dataset.shown = '1'; float.dispatchEvent(new CustomEvent('brochure-first-show')); }
    else if (!on) delete float.dataset.shown;
  }
  if (!on) {   // never leave a non-brochure preset sitting on the brochure-only tab
    const tab = $('.rail-btn[data-panel="brochure"]');
    if (tab?.classList.contains('active')) $('.rail-btn[data-panel="templates"]')?.click();
    syncBrochureBarOffset(); return;
  }
  const layout = getBrochureLayout();
  $('#brochureLegacy').hidden = !!layout; $('#brochureMain').hidden = !layout;
  if (layout) {
    const panel = activeBrochurePanel(), unit = layout.doc.unit;
    $$('[data-brochure-face]', bar).forEach(b => { const active = b.dataset.brochureFace === activeBrochureSide; b.classList.toggle('is-active', active); b.setAttribute('aria-pressed', String(active)); });
    $('#brochurePanels').innerHTML = layout.faces[activeBrochureSide].panels.map(p => {
      const active = p.id === panel.id;
      return `<button type="button" class="brochure-chip${active ? ' is-active' : ''}${p.narrow ? ' is-narrow' : ''}" data-brochure-panel="${p.id}" aria-pressed="${active}" title="${esc(p.label)} · ${brochureFmtLen(p.mm.w, unit)} × ${brochureFmtLen(p.mm.h, unit)}"><span>${esc(p.label)}</span><small>${brochureFmtLen(p.lengthMm, unit)}</small></button>`;
    }).join('');
    const back = brochurePanelById(panel.backId), count = layout.faces[activeBrochureSide].panels.length;
    $('#brochureInfo').innerHTML = `<strong>${esc(panel.label)}</strong> <span>${activeBrochureSide === 'outside' ? 'Outside' : 'Inside'} · panel ${panel.index + 1} of ${count} · ${brochureFmtLen(panel.mm.w, unit)} × ${brochureFmtLen(panel.mm.h, unit)}${panel.narrow ? ' · narrower for folding' : ''}</span> <span class="brochure-back">Back of this panel: ${esc(back?.label || '—')}</span>`;
    const others = brochureAllPanels(layout).filter(p => p.id !== panel.id);
    const select = $('#brochureCopyTarget'), previous = select.value;
    select.innerHTML = ['outside', 'inside'].map(face => `<optgroup label="${face === 'outside' ? 'Outside' : 'Inside'}">${others.filter(p => p.face === face).map(p => `<option value="${p.id}">${esc(p.label)}</option>`).join('')}</optgroup>`).join('');
    if (others.some(p => p.id === previous)) select.value = previous;
    const guides = $('#brochureGuidesBtn'); guides.classList.toggle('is-active', brochureGuidesOn); guides.setAttribute('aria-pressed', String(brochureGuidesOn));
    // compact strip shown on the other tabs
    if (quick) {
      $$('[data-bq-face]', quick).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.bqFace === activeBrochureSide)));
      const sel = $('#brochureQuickPanel');
      sel.innerHTML = layout.faces[activeBrochureSide].panels.map(p => `<option value="${p.id}"${p.id === panel.id ? ' selected' : ''}>${esc(p.label)} · ${p.index + 1}/${count}</option>`).join('');
      const qg = $('#brochureQuickGuides'); qg.setAttribute('aria-pressed', String(brochureGuidesOn));
    }
  }
  syncBrochureBarOffset();
}
function syncBrochureBarOffset() {   // the bar now lives in the Brochure tab, so the canvas no longer reserves space for it
  const ws = $('#workspace'); if (ws) ws.style.removeProperty('--brochure-bar-h');
}
/* Phones: the bar moves into a floating, collapsible, draggable toolbar (brochure preset only); wider screens keep the Brochure tab. */
(() => {
  const mq = window.matchMedia('(max-width:900px)'), float = $('#brochureFloat'), grip = $('#brochureFloatGrip'), body = $('#brochureFloatBody'),
    bar = $('#brochureBar'), tab = $('.panel[data-panel="brochure"]'), workspace = $('#workspace');
  if (!mq || !float || !grip || !body || !bar || !tab || !workspace) return;
  let gesture = null;
  const keepInside = () => {
    const w = workspace.getBoundingClientRect(), r = float.getBoundingClientRect();
    if (float.classList.contains('is-collapsed')) float.style.left = Math.max(0, Math.min(Math.max(0, w.width - r.width), r.left - w.left)) + 'px';
    float.style.top = Math.max(0, Math.min(Math.max(0, w.height - r.height), r.top - w.top)) + 'px';
  };
  const setCollapsed = collapsed => {
    if (collapsed) setMore(false);
    float.classList.toggle('is-collapsed', collapsed); float.setAttribute('aria-expanded', String(!collapsed));
    grip.setAttribute('aria-label', collapsed ? 'Open brochure tools; hold and drag to move' : 'Close brochure tools; hold and drag to move');
    grip.title = collapsed ? 'Tap to open brochure tools; hold and drag to move' : 'Close brochure tools';
    if (!collapsed) grip.setAttribute('aria-label', 'Close brochure tools');
    grip.innerHTML = `<i data-lucide="${collapsed ? 'book-open' : 'chevron-down'}"></i>`; try { icons(); } catch { /* ignore */ }
    if (!collapsed) requestAnimationFrame(keepInside);
  };
  // "More" popover: lives INSIDE the bar so the bar's delegated click/change listeners keep working for every moved button.
  const pop = document.createElement('div'); pop.id = 'brochureMorePop'; pop.className = 'brochure-more-pop'; pop.hidden = true; pop.setAttribute('role', 'group'); pop.setAttribute('aria-label', 'More brochure tools');
  bar.appendChild(pop);
  const moreBtn = document.createElement('button'); moreBtn.type = 'button'; moreBtn.id = 'brochureMoreBtn'; moreBtn.className = 'brochure-more-btn';
  moreBtn.setAttribute('aria-label', 'More brochure tools'); moreBtn.setAttribute('aria-haspopup', 'true'); moreBtn.setAttribute('aria-expanded', 'false'); moreBtn.setAttribute('aria-controls', 'brochureMorePop'); moreBtn.title = 'More: guides, templates, setup, fit, copy';
  moreBtn.innerHTML = '<i data-lucide="more-horizontal"></i>';
  const actions = bar.querySelector('.brochure-top-actions'); if (actions) actions.appendChild(moreBtn);
  const MOVE = ['brochureInfo', 'brochureGuidesBtn', 'brochureGuideOptions', 'brochureTemplatesBtn', 'brochureSetupBtn', 'brochureFit', 'brochureFitAll', 'brochureSelectContent', 'brochureCopyTarget', 'brochureCopyBtn', 'brochureGuideMenu'];
  const markers = new Map();
  const arrange = phone => {
    if (phone && !markers.size) MOVE.forEach(id => { const n = document.getElementById(id); if (!n) return; const m = document.createComment(id); n.parentNode.insertBefore(m, n); markers.set(id, m); pop.appendChild(n); });
    else if (!phone && markers.size) { markers.forEach((m, id) => { const n = document.getElementById(id); if (n && m.parentNode) m.parentNode.insertBefore(n, m); m.remove(); }); markers.clear(); setMore(false); }
    try { icons(); } catch { /* ignore */ }
  };
  const setMore = open => { pop.hidden = !open; moreBtn.setAttribute('aria-expanded', String(open)); };
  moreBtn.addEventListener('click', e => { e.stopPropagation(); setMore(pop.hidden); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !pop.hidden) { setMore(false); moreBtn.focus(); } });
  const place = () => {
    const phone = mq.matches;
    (phone ? body : tab).appendChild(bar);            // same element, same listeners
    arrange(phone);
    float.hidden = !(phone && isBrochureActive());
    if (phone && $('.rail-btn[data-panel="brochure"]')?.classList.contains('active')) $('.rail-btn[data-panel="templates"]')?.click();
  };
  grip.addEventListener('pointerdown', e => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const r = float.getBoundingClientRect(), w = workspace.getBoundingClientRect();
    gesture = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x: e.clientX - r.left, y: e.clientY - r.top, w, moved: false };
    grip.setPointerCapture(e.pointerId); e.preventDefault();
  });
  grip.addEventListener('pointermove', e => {
    if (!gesture || e.pointerId !== gesture.id || !float.classList.contains('is-collapsed')) return;
    if (!gesture.moved && Math.hypot(e.clientX - gesture.sx, e.clientY - gesture.sy) < 7) return;
    gesture.moved = true;
    const r = float.getBoundingClientRect();
    float.style.left = Math.max(0, Math.min(Math.max(0, gesture.w.width - r.width), e.clientX - gesture.w.left - gesture.x)) + 'px';
    float.style.top = Math.max(0, Math.min(Math.max(0, gesture.w.height - r.height), e.clientY - gesture.w.top - gesture.y)) + 'px';
  });
  grip.addEventListener('pointerup', e => { if (!gesture || e.pointerId !== gesture.id) return; const dragged = gesture.moved; gesture = null; if (!dragged) setCollapsed(!float.classList.contains('is-collapsed')); });
  grip.addEventListener('pointercancel', () => { gesture = null; });
  grip.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setCollapsed(!float.classList.contains('is-collapsed')); } });
  window.addEventListener('resize', () => { if (!float.hidden) keepInside(); });
  // Keep the canvas visible: tapping the canvas, or starting a dialog/zoom action from the toolbar, folds the toolbar back to its grip.
  // The dock only closes with its own close button (the handle). The More popover closes after an action.
  float.addEventListener('click', e => { if (e.target.closest('#brochureMorePop button:not(#brochureGuidesBtn):not(#brochureGuideOptions)')) setMore(false); });
  float.addEventListener('brochure-first-show', () => { if (mq.matches) setCollapsed(false); });   // starts open
  mq.addEventListener('change', () => { place(); renderBrochureBar(); }); place();
})();
(() => {
  const quick = $('#brochureQuick'); if (!quick) return;   // same actions as the Brochure tab, for use from any other tab
  quick.addEventListener('click', e => {
    const face = e.target.closest('[data-bq-face]'), btn = e.target.closest('button[id]');
    if (face) return setBrochureSide(face.dataset.bqFace);
    if (!btn) return;
    if (btn.id === 'brochureQuickGuides') { brochureGuidesOn = !brochureGuidesOn; renderBrochureBar(); canvas.requestRenderAll(); }
    else if (btn.id === 'brochureQuickPreview') openBrochurePreview(btn, brochurePV.view);
  });
  quick.addEventListener('change', e => { if (e.target.id === 'brochureQuickPanel') selectBrochurePanel(e.target.value); });
})();
(() => {
  const bar = $('#brochureBar'); if (!bar) return;
  if (window.ResizeObserver) new ResizeObserver(() => syncBrochureBarOffset()).observe(bar);
  bar.addEventListener('click', e => {
    const face = e.target.closest('[data-brochure-face]'), chip = e.target.closest('[data-brochure-panel]'), btn = e.target.closest('button[id]');
    if (face) return setBrochureSide(face.dataset.brochureFace);
    if (chip) return selectBrochurePanel(chip.dataset.brochurePanel);
    if (!btn) return;
    if (btn.id === 'brochureFit') fitBrochurePanel();
    else if (btn.id === 'brochureFitAll') fitZoom();
    else if (btn.id === 'brochureSelectContent') selectBrochurePanelContent();
    else if (btn.id === 'brochureCopyBtn') copyBrochurePanelContent($('#brochureCopyTarget').value);
    else if (btn.id === 'brochureGuidesBtn') { brochureGuidesOn = !brochureGuidesOn; renderBrochureBar(); canvas.requestRenderAll(); }
    else if (btn.id === 'brochureGuideOptions') toggleBrochureGuideMenu();
    else if (btn.id === 'brochureSetupBtn' || btn.id === 'brochureLegacySetup') openBrochureSetup({ invoker: btn });
  });
  bar.addEventListener('change', e => {
    const box = e.target.closest('[data-guide]'); if (!box) return;
    brochureGuideOpts[box.dataset.guide] = box.checked;
    try { localStorage.setItem('flowva_brochure_guides_v1', JSON.stringify(brochureGuideOpts)); } catch { /* ignore */ }
    if (!brochureGuidesOn) { brochureGuidesOn = true; renderBrochureBar(); }
    canvas.requestRenderAll();
  });
  document.addEventListener('pointerdown', e => { const m = $('#brochureGuideMenu'); if (m && !m.hidden && !e.target.closest('#brochureGuideMenu, #brochureGuideOptions')) toggleBrochureGuideMenu(false); });
  document.addEventListener('keydown', e => { const m = $('#brochureGuideMenu'); if (e.key === 'Escape' && m && !m.hidden) { toggleBrochureGuideMenu(false); $('#brochureGuideOptions')?.focus(); } });
  // Double-tap on a touch screen must never zoom the canvas onto one panel; touch users have the Fit panel button.
  let lastPointer = 'mouse'; bar.addEventListener('pointerdown', e => { lastPointer = e.pointerType || 'mouse'; }, true);
  bar.addEventListener('dblclick', e => { if (lastPointer === 'touch' || lastPointer === 'pen') return; const chip = e.target.closest('[data-brochure-panel]'); if (chip) selectBrochurePanel(chip.dataset.brochurePanel, { fit: true }); });
})();
function toggleBrochureGuideMenu(force) {
  const menu = $('#brochureGuideMenu'), btn = $('#brochureGuideOptions'); if (!menu || !btn) return;
  const open = typeof force === 'boolean' ? force : menu.hidden;
  menu.hidden = !open; btn.setAttribute('aria-expanded', String(open));
  if (open) $$('[data-guide]', menu).forEach(box => { box.checked = !!brochureGuideOpts[box.dataset.guide]; });
}
// Clicking the sheet makes the panel under the pointer the active one. Programmatic selections
// (e.g. from the Layers list) move the highlight to the object's panel.
canvas.on('mouse:down', e => {
  if (!isBrochureActive() || !brochureDoc || !e.e) return;
  const layout = getBrochureLayout(), p = canvas.getPointer(e.e);
  const panel = brochurePanelAtPx(layout, activeBrochureSide, p.x, p.y);
  if (panel && panel.id !== activeBrochurePanelId) { activeBrochurePanelId = panel.id; renderBrochureBar(); canvas.requestRenderAll(); }
});
['selection:created', 'selection:updated'].forEach(name => canvas.on(name, e => {
  if (!isBrochureActive() || !brochureDoc || e?.e) return;
  const o = canvas.getActiveObject(); if (!o || o.type === 'activeSelection') return;
  const panel = brochurePanelOfObject(o);
  if (panel && panel.id !== activeBrochurePanelId && panel.face === activeBrochureSide) { activeBrochurePanelId = panel.id; renderBrochureBar(); canvas.requestRenderAll(); }
}));

/* ---- editor-only guides, drawn on the existing pointer-events:none precision overlay (never exported) ---- */
function drawBrochureGuides(c) {
  const layout = getBrochureLayout(); if (!layout) return;
  const g = brochureGuideOpts, w = canvas.getWidth(), h = canvas.getHeight(), k = 1 / Math.max(S.zoom, 0.2), t = layout.trimPx;
  const face = layout.faces[activeBrochureSide], active = activeBrochurePanel();
  c.save();
  if (g.bleed) { c.fillStyle = 'rgba(240,68,56,0.13)'; c.beginPath(); c.rect(0, 0, w, h); c.rect(t.x, t.y, t.w, t.h); c.fill('evenodd'); }   // bleed zone (outside the trim)
  if (g.dim) face.panels.forEach(p => { if (p.id !== active.id) { c.fillStyle = 'rgba(30,25,60,0.07)'; c.fillRect(p.px.x, p.px.y, p.px.w, p.px.h); } });
  if (g.panels) { c.fillStyle = 'rgba(108,92,231,0.06)'; c.fillRect(active.px.x, active.px.y, active.px.w, active.px.h); }
  if (g.safe) { c.setLineDash([8 * k, 5 * k]); c.lineWidth = 1.5 * k; c.strokeStyle = '#00a86b'; face.panels.forEach(p => { const s = brochureSafeRectPx(layout, p); c.strokeRect(s.x, s.y, s.w, s.h); }); }   // safe margins
  if (g.panels) {
    c.setLineDash([]); c.lineWidth = 1.25 * k; c.strokeStyle = 'rgba(76,58,220,0.55)'; face.panels.forEach(p => c.strokeRect(p.px.x, p.px.y, p.px.w, p.px.h));   // panel boundaries
    c.lineWidth = 1.5 * k; c.strokeStyle = 'rgba(20,20,30,0.8)'; c.strokeRect(t.x, t.y, t.w, t.h);   // trim edge
    c.lineWidth = 3 * k; c.strokeStyle = '#6c5ce7'; c.strokeRect(active.px.x, active.px.y, active.px.w, active.px.h);   // active panel
  }
  if (g.folds) {   // fold lines last so they stay visible
    c.setLineDash([14 * k, 8 * k]); c.lineWidth = 2.25 * k; c.strokeStyle = '#e8590c';
    face.folds.forEach(f => { c.beginPath(); if (f.axis === 'x') { c.moveTo(f.px, t.y); c.lineTo(f.px, t.y + t.h); } else { c.moveTo(t.x, f.px); c.lineTo(t.x + t.w, f.px); } c.stroke(); });
    c.setLineDash([]);
  }
  if (g.labels) {
    const fs = Math.max(11, 12 * k);
    c.font = `600 ${fs}px Inter, Arial, sans-serif`; c.textBaseline = 'top';
    face.panels.forEach(p => {
      c.save(); c.beginPath(); c.rect(p.px.x, p.px.y, p.px.w, p.px.h); c.clip();
      const isActive = p.id === active.id, text = p.label, tw = c.measureText(text).width, pad = 5 * k;
      c.fillStyle = isActive ? '#6c5ce7' : 'rgba(255,255,255,0.88)'; c.fillRect(p.px.x + 6 * k, p.px.y + 6 * k, tw + 2 * pad, fs + 2 * pad);
      c.fillStyle = isActive ? '#fff' : '#4a4570'; c.fillText(text, p.px.x + 6 * k + pad, p.px.y + 6 * k + pad);
      c.restore();
    });
  }
  c.restore();
}
canvas.on('after:render', e => {   // registered after the precision overlay's own handler, which clears the overlay first
  if (!precisionOverlay || isOffscreenRender(e) || !isBrochureActive() || !brochureDoc || !brochureGuidesOn) return;
  const c = precisionOverlay.getContext('2d'); if (c) drawBrochureGuides(c);
});

/* ---- applying a brochure document (format, paper, bleed...) ---- */
function applyBrochureDoc(rawDoc, opts = {}) {
  const doc = brochureNormalizeDoc(rawDoc), layout = brochureBuildLayout(doc);
  if (layout.errors.length) { toast(layout.errors[0], 'error'); return false; }
  const previous = getBrochureLayout();
  const oldTrim = previous ? previous.trimPx : { x: 0, y: 0, w: canvas.getWidth(), h: canvas.getHeight() }, newTrim = layout.trimPx;
  const objects = canvas.getObjects();
  // Existing artwork keeps its place relative to the trim edge (or is scaled to the new sheet if requested).
  const scale = opts.scaleContent && objects.length ? Math.min(newTrim.w / oldTrim.w, newTrim.h / oldTrim.h) : 1;
  const offX = scale !== 1 ? (newTrim.w - oldTrim.w * scale) / 2 : 0, offY = scale !== 1 ? (newTrim.h - oldTrim.h * scale) / 2 : 0;
  if (objects.length) {
    canvas.discardActiveObject();
    objects.forEach(o => {
      o.set({ left: newTrim.x + offX + (o.left - oldTrim.x) * scale, top: newTrim.y + offY + (o.top - oldTrim.y) * scale });
      if (scale !== 1) o.set({ scaleX: o.scaleX * scale, scaleY: o.scaleY * scale });
      o.dirty = true;
    });
  }
  const panelIndex = brochurePanelById(activeBrochurePanelId)?.index ?? 0;
  brochureDoc = doc; brochureLayoutCache = null;
  resizeCanvas(layout.canvas.w, layout.canvas.h);
  const faceLayout = getBrochureLayout().faces[activeBrochureSide];
  activeBrochurePanelId = faceLayout.panels[Math.min(panelIndex, faceLayout.panels.length - 1)].id;
  applyBusinessCardSideVisibility();
  canvas.requestRenderAll(); renderLayers(); renderProps(); refreshWorkspaceContextLabel();
  if (!opts.skipCommit) commit();
  return true;
}

/* ---- setup dialog ---- */
const BROCHURE_FORMAT_NOTES = {
  'bi-fold': 'Outside: back cover | front cover. Inside: the back of the front cover is on the left.',
  'tri-fold': 'The folding flap tucks in first, so it (and Inside right, which is behind it) is narrower than the other panels.',
  'z-fold': 'The front cover is on the Outside; the back cover is on the Inside face (right).',
  'gate-fold': 'Two doors fold in over the wide centre panel. The Outside shows the doors’ outer sides and the back cover.',
  'accordion': 'Panels alternate fold direction. With an even panel count both covers are on the Outside; with an odd count the back cover is on the Inside.',
};
function brochureSchematicSvg(layout) {
  const W = 128, rowH = 18, gap = 5, pad = 2, scale = (W - 2 * pad) / layout.sheet.length, H = pad * 2 + rowH * 2 + gap;
  const rows = ['outside', 'inside'].map((face, r) => {
    const y = pad + r * (rowH + gap);
    return layout.faces[face].panels.map(p => {
      const start = layout.sheet.axis === 'x' ? p.mm.x : p.mm.y, front = p.label.startsWith('Front cover');
      return `<rect x="${(pad + start * scale).toFixed(1)}" y="${y}" width="${(p.lengthMm * scale).toFixed(1)}" height="${rowH}" fill="${front ? '#d9d4ff' : p.label === 'Back cover' ? '#ffe3d0' : '#f6f5ff'}" stroke="#6c5ce7" stroke-width="1"/>`;
    }).join('');
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" aria-hidden="true" focusable="false">${rows}</svg>`;
}
const brochureFieldIds = { paper: 'bsPaper', orientation: 'bsOrientation', unit: 'bsUnit', customW: 'bsCustomW', customH: 'bsCustomH', bleedMm: 'bsBleed', safeMm: 'bsSafe', allowanceMm: 'bsAllowance', panelCount: 'bsPanelCount' };
function brochureNumText(mm, unit) { const v = brochureToUnit(mm, unit); return String(unit === 'in' ? +v.toFixed(3) : unit === 'cm' ? +v.toFixed(2) : +v.toFixed(1)); }
function writeBrochureForm() {
  const d = brochureUI.draft, unit = d.unit, layout = brochureBuildLayout(d);
  $('#bsPaper').value = d.paper; $('#bsOrientation').value = d.orientation; $('#bsUnit').value = unit; $('#bsPanelCount').value = String(d.panelCount);
  $('#bsCustomW').value = brochureNumText(d.customW, unit); $('#bsCustomH').value = brochureNumText(d.customH, unit);
  $('#bsBleed').value = brochureNumText(d.bleedMm, unit); $('#bsSafe').value = brochureNumText(d.safeMm, unit);
  const auto = brochureDefaultAllowanceMm(d.format, brochureSystem(d));
  $('#bsAllowance').value = d.allowanceMm == null ? '' : brochureNumText(d.allowanceMm, unit); $('#bsAllowance').placeholder = `Auto (${brochureNumText(auto, unit)})`;
  $$('.bs-unit').forEach(n => { n.textContent = unit; });
  brochureUI.fieldUnit = unit;
}
function readBrochureForm() {
  const d = brochureUI.draft, from = brochureUI.fieldUnit, num = id => { const v = parseFloat($('#' + id).value); return Number.isFinite(v) ? v : null; };
  d.paper = $('#bsPaper').value; d.orientation = $('#bsOrientation').value; d.panelCount = Number($('#bsPanelCount').value) || 4;
  const cw = num('bsCustomW'), ch = num('bsCustomH'), bl = num('bsBleed'), sf = num('bsSafe'), al = num('bsAllowance');
  if (cw != null) d.customW = brochureFromUnit(cw, from); if (ch != null) d.customH = brochureFromUnit(ch, from);
  if (bl != null) d.bleedMm = brochureFromUnit(bl, from); if (sf != null) d.safeMm = brochureFromUnit(sf, from);
  d.allowanceMm = al == null ? null : brochureFromUnit(al, from);
  const nextUnit = $('#bsUnit').value;
  if (nextUnit !== d.unit) { d.unit = nextUnit; brochureUI.draft = brochureNormalizeDoc(d); writeBrochureForm(); return; }   // re-display values in the new unit
  brochureUI.draft = brochureNormalizeDoc(d);
}
function updateBrochureSetup() {
  const d = brochureUI.draft, layout = brochureBuildLayout(d), unit = d.unit, f = BROCHURE_FORMATS[d.format];
  $$('.brochure-format-card').forEach(card => {
    const id = card.dataset.brochureFormat, active = id === d.format;
    card.classList.toggle('is-active', active); card.setAttribute('aria-checked', String(active)); card.tabIndex = active ? 0 : -1;
    card.querySelector('.schem').innerHTML = brochureSchematicSvg(brochureBuildLayout({ ...d, format: id, allowanceMm: active ? d.allowanceMm : null }));
  });
  $('#bsAccordionField').hidden = d.format !== 'accordion';
  $('#bsCustomFields').hidden = d.paper !== 'Custom';
  const allowanceField = $('#bsAllowanceField'); allowanceField.hidden = !['tri-fold', 'gate-fold'].includes(d.format);
  $('#bsAllowanceLabel').textContent = d.format === 'gate-fold' ? 'Door reduction (each door is narrower than a quarter sheet by)' : 'Flap step (the folding flap is narrower by)';
  const sheet = layout.sheet, withBleed = `${brochureFmtLen(sheet.w + 2 * d.bleedMm, unit).replace(/ \w+$/, '')} × ${brochureFmtLen(sheet.h + 2 * d.bleedMm, unit)}`;
  const faceRow = face => `<tr><th scope="row">${face === 'outside' ? 'Outside' : 'Inside'}</th><td>${layout.faces[face].panels.map(p => `<span class="bs-pill${p.narrow ? ' narrow' : ''}">${esc(p.label)} <b>${brochureFmtLen(p.lengthMm, unit)}</b></span>`).join('')}</td></tr>`;
  const warn = [];
  layout.errors.forEach(msg => warn.push(msg));
  if (d.bleedMm === 0) warn.push('No bleed: backgrounds and images must stop exactly at the trim edge, which risks white slivers after cutting.');
  $('#brochureSummary').innerHTML = `<p><strong>${esc(f.label)}</strong> · sheet ${brochureFmtLen(sheet.w, unit).replace(/ \w+$/, '')} × ${brochureFmtLen(sheet.h, unit)} (${sheet.axis === 'x' ? 'vertical folds, panels side by side' : 'horizontal folds, panels stacked'}) · with bleed ${withBleed}</p>
    <table>${faceRow('outside')}${faceRow('inside')}</table>
    <p class="bs-note">${esc(BROCHURE_FORMAT_NOTES[d.format])}</p>
    <p class="bs-note">Working canvas ${layout.canvas.w} × ${layout.canvas.h} px at ${BROCHURE_BASE_DPI} DPI (exports can render at a higher resolution). When printing double-sided, flip on the short edge.</p>
    ${warn.map(w => `<p class="bs-warn">${esc(w)}</p>`).join('')}`;
  $('#brochureSetupApply').disabled = layout.errors.length > 0;
}
function openBrochureSetup({ invoker = null, first = false } = {}) {
  const dialog = $('#brochureSetup'); if (!dialog || !isBrochureActive()) return;
  const active = invoker || document.activeElement;
  brochureUI.returnFocus = active instanceof HTMLElement && !dialog.contains(active) ? active : $('#brochureSetupBtn');
  brochureUI.draft = brochureNormalizeDoc(brochureDoc || brochureDefaultDoc()); if (first && activeCreatePreset?.id === 'brochure-bi-fold') brochureUI.draft.format = 'bi-fold'; brochureUI.first = first;
  $('#brochureSetupTitle').textContent = first ? 'Choose your brochure format' : 'Brochure setup';
  $('#brochureSetupCancel').textContent = first ? 'Keep Tri-fold · A4' : 'Cancel';
  $('#bsScaleField').hidden = canvas.getObjects().length === 0;
  $('#bsScale').checked = false;
  if (!$('#brochureFormatGrid').children.length) {
    $('#brochureFormatGrid').innerHTML = Object.entries(BROCHURE_FORMATS).map(([id, f]) => `<button type="button" class="brochure-format-card" role="radio" data-brochure-format="${id}"><span class="schem"></span><strong>${esc(f.label)}</strong><small>${esc(f.blurb)}</small></button>`).join('');
  }
  writeBrochureForm(); updateBrochureSetup();
  dialog.inert = false; dialog.hidden = false; dialog.setAttribute('aria-hidden', 'false');
  ($('.brochure-format-card.is-active') || $('#brochureSetupApply')).focus({ preventScroll: true });
}
function closeBrochureSetup() {
  const dialog = $('#brochureSetup'); if (!dialog || dialog.hidden) return;
  const candidate = brochureUI.returnFocus, target = candidate?.isConnected && !dialog.contains(candidate) ? candidate : $('#brochureSetupBtn');
  if (dialog.contains(document.activeElement)) target?.focus({ preventScroll: true });
  dialog.inert = true; dialog.setAttribute('aria-hidden', 'true'); dialog.hidden = true; brochureUI.returnFocus = null;
}
(() => {
  const dialog = $('#brochureSetup'); if (!dialog) return;
  dialog.addEventListener('click', e => {
    if (e.target === dialog) return closeBrochureSetup();
    const card = e.target.closest('[data-brochure-format]');
    if (card) { brochureUI.draft.format = card.dataset.brochureFormat; brochureUI.draft.allowanceMm = null; writeBrochureForm(); updateBrochureSetup(); card.focus({ preventScroll: true }); }
  });
  dialog.addEventListener('keydown', e => {   // radio-group arrow navigation across the format cards
    const card = e.target.closest?.('[data-brochure-format]');
    if (!card || !['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    const cards = $$('.brochure-format-card'), i = cards.indexOf(card), step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
    cards[(i + step + cards.length) % cards.length].click();
  });
  Object.values(brochureFieldIds).forEach(id => {
    const node = $('#' + id); if (!node) return;
    node.addEventListener('input', () => { if (!brochureUI.draft) return; readBrochureForm(); updateBrochureSetup(); });
    node.addEventListener('change', () => { if (!brochureUI.draft) return; readBrochureForm(); writeBrochureForm(); updateBrochureSetup(); });
  });
  $('#brochureSetupClose')?.addEventListener('click', closeBrochureSetup);
  $('#brochureSetupCancel')?.addEventListener('click', closeBrochureSetup);
  $('#brochureSetupApply')?.addEventListener('click', () => {
    const hadDoc = !!brochureDoc, changed = JSON.stringify(brochureNormalizeDoc(brochureUI.draft)) !== JSON.stringify(brochureDoc);
    const hasObjects = canvas.getObjects().length > 0;
    if (applyBrochureDoc(brochureUI.draft, { scaleContent: $('#bsScale').checked })) {
      closeBrochureSetup();
      if (changed && hasObjects) toast(hadDoc ? 'Brochure updated. Existing artwork kept its place on the sheet — review each panel.' : 'Brochure format applied. Your existing artwork is on the Outside face.', 'ok');
    }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !dialog.hidden) closeBrochureSetup(); });
})();

/* ==================================================================
   14. BROCHURE PAGE — templates and content sections (Stage 4)
   Everything below builds ordinary Fabric objects (Textbox / Rect / Circle / Group) on the existing
   canvas. Nothing is bundled as an image: every template is generated for the CURRENT brochure layout
   (format, paper, bleed, safe margin), so panels of any size and order are filled correctly.
   ================================================================== */
const BROCHURE_PT = BROCHURE_BASE_DPI / 72;                    // canvas pixels per typographic point
const BROCHURE_SECTION_INFO = {
  cover:       { label: 'Front cover',          weight: 1 },
  back:        { label: 'Back cover',           weight: 1 },
  flap:        { label: 'Folding flap teaser',  weight: 1 },
  intro:       { label: 'Introduction',         weight: 1.1 },
  about:       { label: 'About the company',    weight: 1.2 },
  services:    { label: 'Services',             weight: 1.3 },
  products:    { label: 'Products',             weight: 1.3 },
  features:    { label: 'Features & benefits',  weight: 1.2 },
  pricing:     { label: 'Pricing',              weight: 1.25 },
  testimonial: { label: 'Testimonial',          weight: .85 },
  contact:     { label: 'Contact details',      weight: .9 },
  cta:         { label: 'Call to action',       weight: .85 },
  gallery:     { label: 'Photo feature',        weight: 1.1 },
};
const BROCHURE_INSERTABLE = ['intro', 'about', 'services', 'products', 'features', 'pricing', 'testimonial', 'contact', 'cta', 'gallery', 'cover', 'back'];
/* Sample copy is compact on purpose: [heading, body] pairs, [name, description, price] triples, etc. */
const BROCHURE_CATEGORIES = [
  { id: 'business', label: 'Business & corporate', inside: ['intro', 'about', 'services', 'features', 'testimonial', 'cta'],
    palette: { ink: '#16243B', muted: '#5B6B80', accent: '#2F6BFF', hi: '#7FA6FF', soft: '#EEF3FF', paper: '#FFFFFF', line: '#D7E0F2', bold: '#10213D' }, fonts: { head: 'Georgia', body: 'Inter' },
    d: { brand: 'Northbridge Partners', tag: 'Strategy · Growth · Delivery', title: 'Building businesses that last', sub: 'Practical advice and hands-on delivery for growing companies.',
      flap: 'Open to see how we work', intro: ['Welcome', 'Ready to grow with confidence', 'We help ambitious teams turn plans into measurable results. This brochure shows how we work and what you can expect.'],
      about: ['About us', 'Founded by operators with two decades of experience across finance, operations and technology.', [['15+', 'Years'], ['300+', 'Clients'], ['98%', 'Retention']]],
      services: ['Our services', [['Strategy', 'Clear priorities and a roadmap you can act on.'], ['Operations', 'Processes that save time and cost.'], ['Technology', 'Systems that scale with your team.']]],
      products: ['Packages', [['Review', 'A focused assessment of your business.', 'GHS 1,500'], ['Programme', 'Hands-on support for 3 months.', 'GHS 4,500'], ['Partnership', 'Ongoing senior-level advice.', 'Custom']]],
      features: ['Why choose us', ['Experienced senior team', 'Transparent fixed-price scopes', 'Measurable results', 'Dedicated support']],
      pricing: ['Pricing', [['Starter', 'GHS 1,500', 'One-off business review'], ['Growth', 'GHS 4,500', 'Monthly advisory plan'], ['Premium', 'Custom', 'Full partnership']]],
      testimonial: ['“They delivered ahead of schedule and made our whole team better.”', 'Ama Mensah', 'Operations Director'],
      cta: ['Let’s talk', 'Book a free 30-minute consultation with our team.', 'Get in touch'], gallery: ['Our people', 'A senior team that stays involved from the first meeting to the final result.'], contact: ['hello@yourcompany.com', 'www.yourcompany.com', '12 Example Street, Accra'] } },
  { id: 'profile', label: 'Company profile', inside: ['intro', 'about', 'features', 'services', 'testimonial', 'cta'],
    palette: { ink: '#1F2933', muted: '#66727F', accent: '#0F8B8D', hi: '#6ED3D4', soft: '#EAF6F6', paper: '#FFFFFF', line: '#D2E6E6', bold: '#0B3C49' }, fonts: { head: 'Georgia', body: 'Inter' },
    d: { brand: 'Meridian Group', tag: 'Company profile 2026', title: 'Who we are and what we stand for', sub: 'An introduction to our story, our values and our work.',
      flap: 'Our story in brief', intro: ['Company profile', 'A trusted partner since 2008', 'Meridian Group delivers dependable solutions for clients across the region, guided by integrity and craft.'],
      about: ['Our story', 'We began as a team of five. Today more than 120 people work with us across three offices.', [['2008', 'Founded'], ['120+', 'People'], ['3', 'Offices']]],
      services: ['What we do', [['Consulting', 'Independent advice tailored to your goals.'], ['Delivery', 'Projects managed from plan to handover.'], ['Support', 'Long-term care after launch.']]],
      products: ['Divisions', [['Advisory', 'Strategy and planning.', ''], ['Projects', 'Delivery and construction.', ''], ['Services', 'Maintenance and support.', '']]],
      features: ['Our values', ['Integrity in every decision', 'Quality we are proud of', 'People first', 'Respect for the environment']],
      pricing: ['Engagement models', [['Project', 'Fixed fee', 'Defined scope and timeline'], ['Retainer', 'Monthly', 'Ongoing access to our team'], ['Custom', 'On request', 'Built around your needs']]],
      testimonial: ['“Professional, reliable and always a step ahead of what we asked for.”', 'Kojo Asante', 'Managing Director, Client'],
      cta: ['Work with us', 'Tell us about your next project and we will respond within one working day.', 'Contact us'], gallery: ['Our headquarters', 'Where our teams meet, plan and deliver for clients.'], contact: ['info@yourcompany.com', 'www.yourcompany.com', 'Head office, Accra'] } },
  { id: 'travel', label: 'Travel & tourism', inside: ['intro', 'features', 'products', 'pricing', 'testimonial', 'cta'],
    palette: { ink: '#14343B', muted: '#5D7A80', accent: '#F2784B', hi: '#FFB08F', soft: '#FFF1EA', paper: '#FFFEFB', line: '#F5DDD0', bold: '#0E4F5C' }, fonts: { head: 'Georgia', body: 'Inter' },
    d: { brand: 'Horizon Escapes', tag: 'Tours · Stays · Experiences', title: 'Discover your next adventure', sub: 'Handpicked journeys, local guides and unforgettable places.',
      flap: 'Where will you go?', intro: ['Welcome aboard', 'Travel that feels personal', 'From coastal getaways to cultural city breaks, every trip is planned around you.'],
      about: ['Why travel with us', 'Local experts, small groups and itineraries that leave room to explore.', [['40+', 'Destinations'], ['12k', 'Travellers'], ['4.9', 'Rating']]],
      services: ['What is included', [['Guides', 'Friendly local experts at every stop.'], ['Stays', 'Comfortable hotels chosen by our team.'], ['Transfers', 'Smooth travel between destinations.']]],
      products: ['Popular trips', [['Coastal escape', '5 days of beaches and seafood.', 'GHS 3,200'], ['Heritage trail', '4 days of history and culture.', 'GHS 2,800'], ['Safari weekend', '3 days with wildlife guides.', 'GHS 2,400']]],
      features: ['Trip highlights', ['Sunrise boat tours', 'Local food tastings', 'Guided cultural walks', 'Free time to explore']],
      pricing: ['Prices per person', [['Weekend', 'GHS 1,900', '2 nights, breakfast included'], ['Week', 'GHS 4,200', '6 nights, half board'], ['Premium', 'GHS 6,800', 'Private guide and transfers']]],
      testimonial: ['“Every detail was taken care of. It was the best holiday we have had.”', 'Efua & Daniel', 'Coastal escape guests'],
      cta: ['Book your trip', 'Reserve early and save 10% on selected departures.', 'Book now'], gallery: ['Hidden beaches', 'Quiet shores and clear water, away from the crowds.'], contact: ['bookings@yourtravel.com', 'www.yourtravel.com', 'Travel desk, Accra'] } },
  { id: 'education', label: 'Education', inside: ['intro', 'about', 'services', 'pricing', 'testimonial', 'cta'],
    palette: { ink: '#24214A', muted: '#68648A', accent: '#6C5CE7', hi: '#B2A8FF', soft: '#F1EFFD', paper: '#FFFFFF', line: '#E0DCF5', bold: '#2B2564' }, fonts: { head: 'Georgia', body: 'Inter' },
    d: { brand: 'Bright Path Academy', tag: 'Learn · Grow · Lead', title: 'Where learning gets personal', sub: 'Small classes, caring teachers and programmes that prepare students for what comes next.',
      flap: 'Admissions are open', intro: ['Welcome', 'A place to learn with confidence', 'We combine strong teaching with a supportive community so every student can thrive.'],
      about: ['About the school', 'Founded by teachers, we focus on clear goals, regular feedback and real-world skills.', [['20:1', 'Class ratio'], ['95%', 'Pass rate'], ['30+', 'Clubs']]],
      services: ['Programmes', [['Primary', 'A strong foundation in literacy and numeracy.'], ['Secondary', 'Rigorous subjects and exam preparation.'], ['Short courses', 'Evening and weekend skills training.']]],
      products: ['Courses', [['Foundation', 'Core subjects for beginners.', 'GHS 900'], ['Intermediate', 'Build skills and confidence.', 'GHS 1,200'], ['Advanced', 'Exam and career preparation.', 'GHS 1,600']]],
      features: ['Why families choose us', ['Qualified, caring teachers', 'Modern learning spaces', 'Sports, arts and clubs', 'Regular parent updates']],
      pricing: ['Fees per term', [['Primary', 'GHS 1,800', 'Tuition and materials'], ['Secondary', 'GHS 2,400', 'Tuition and labs'], ['Short course', 'GHS 600', 'Per 8-week course']]],
      testimonial: ['“My daughter looks forward to school every day. The teachers truly know her.”', 'Abena Owusu', 'Parent'],
      cta: ['Apply today', 'Visit us on an open day or start your application online.', 'Enrol now'], gallery: ['Campus life', 'Classrooms, clubs and playing fields in one welcoming place.'], contact: ['admissions@yourschool.edu', 'www.yourschool.edu', 'School Road, Accra'] } },
  { id: 'realestate', label: 'Real estate', inside: ['intro', 'features', 'products', 'pricing', 'testimonial', 'cta'],
    palette: { ink: '#1E2A32', muted: '#64737D', accent: '#B8892B', hi: '#E9C77B', soft: '#F8F3E7', paper: '#FFFFFF', line: '#E9DFC6', bold: '#16313A' }, fonts: { head: 'Georgia', body: 'Inter' },
    d: { brand: 'Keystone Properties', tag: 'Buy · Sell · Rent', title: 'Find the place you will love', sub: 'Homes, apartments and investment property, with honest advice every step of the way.',
      flap: 'Featured properties inside', intro: ['Welcome home', 'Property made simple', 'Our agents know the neighbourhoods and the market, so you can decide with confidence.'],
      about: ['About us', 'An independent agency with deep local knowledge and a record of happy owners and tenants.', [['500+', 'Homes sold'], ['12', 'Agents'], ['10 yrs', 'In business']]],
      services: ['Our services', [['Sales', 'Pricing, marketing and negotiation.'], ['Lettings', 'Tenant search and management.'], ['Valuations', 'Free, no-obligation appraisals.']]],
      products: ['Featured listings', [['Riverside apartment', '2 bed · 2 bath · parking', 'GHS 980,000'], ['Garden townhouse', '3 bed · 3 bath · garden', 'GHS 1,450,000'], ['City studio', '1 bed · secure building', 'GHS 420,000']]],
      features: ['Property highlights', ['Secure gated community', 'Close to schools and transport', 'Modern fitted kitchens', 'Flexible payment plans']],
      pricing: ['Prices from', [['Studio', 'GHS 420,000', 'Ready to move in'], ['Apartment', 'GHS 980,000', 'Two bedrooms'], ['Townhouse', 'GHS 1,450,000', 'Three bedrooms and garden']]],
      testimonial: ['“They found our dream home in three weeks and handled everything.”', 'The Boateng family', 'New homeowners'],
      cta: ['Book a viewing', 'See your favourite property in person this week.', 'Arrange a visit'], gallery: ['Living spaces', 'Light, open rooms designed for everyday life.'], contact: ['homes@youragency.com', 'www.youragency.com', 'Showroom, East Legon, Accra'] } },
  { id: 'restaurant', label: 'Restaurant & hospitality', inside: ['intro', 'products', 'pricing', 'features', 'testimonial', 'cta'],
    palette: { ink: '#2B1D16', muted: '#7B665B', accent: '#C4472B', hi: '#F2A58F', soft: '#FBEFE8', paper: '#FFFCF8', line: '#F0D9CD', bold: '#3A1F17' }, fonts: { head: 'Georgia', body: 'Inter' },
    d: { brand: 'Saffron & Salt', tag: 'Kitchen · Bar · Events', title: 'Good food, good company', sub: 'Seasonal dishes, warm hospitality and a table waiting for you.',
      flap: 'See the menu inside', intro: ['Welcome', 'Made fresh, served with care', 'Our chefs cook with local produce and a love of bold flavour.'],
      about: ['Our story', 'A family kitchen that grew into a neighbourhood favourite.', [['2012', 'Opened'], ['40', 'Dishes'], ['4.8', 'Rating']]],
      services: ['Dining options', [['Dine in', 'Relaxed tables indoors and on the terrace.'], ['Private events', 'Space for up to 60 guests.'], ['Catering', 'Our menu at your venue.']]],
      products: ['Signature dishes', [['Grilled tilapia', 'Charred lime, pepper sauce, banku.', 'GHS 95'], ['Jollof platter', 'Smoky rice, chicken, plantain.', 'GHS 80'], ['Mango cheesecake', 'Fresh mango, toasted crumb.', 'GHS 45']]],
      features: ['What makes us different', ['Locally sourced ingredients', 'Vegetarian and vegan choices', 'Live music on Fridays', 'Free parking']],
      pricing: ['Set menus', [['Lunch', 'GHS 120', 'Starter and main'], ['Dinner', 'GHS 220', 'Three courses'], ['Tasting', 'GHS 380', 'Seven small plates']]],
      testimonial: ['“The best meal we have had all year, and the service was wonderful.”', 'Nana Yaa', 'Guest review'],
      cta: ['Reserve a table', 'Book online or call us. Groups and celebrations welcome.', 'Book now'], gallery: ['From our kitchen', 'Every plate is prepared to order by our chefs.'], contact: ['table@yourrestaurant.com', 'www.yourrestaurant.com', '5 Garden Lane, Accra'] } },
  { id: 'product', label: 'Product & services', inside: ['intro', 'products', 'features', 'pricing', 'testimonial', 'cta'],
    palette: { ink: '#1A1A2E', muted: '#5F6075', accent: '#E8453C', hi: '#FF9A93', soft: '#FFF0EF', paper: '#FFFFFF', line: '#F6D6D3', bold: '#16213E' }, fonts: { head: 'Inter', body: 'Inter' },
    d: { brand: 'Nimbus Devices', tag: 'Design · Performance · Care', title: 'Meet the new standard', sub: 'Thoughtfully designed products that make everyday work easier.',
      flap: 'See what is new', intro: ['Introducing', 'Made to work as hard as you do', 'Our range combines reliable hardware with simple software and friendly support.'],
      about: ['About the brand', 'We design in-house and test every product for years of daily use.', [['5 yrs', 'Warranty'], ['2M', 'Customers'], ['24/7', 'Support']]],
      services: ['Services', [['Installation', 'Set up by our certified technicians.'], ['Maintenance', 'Scheduled checks and fast repairs.'], ['Training', 'Get your team confident quickly.']]],
      products: ['The range', [['Nimbus One', 'Compact and efficient.', 'GHS 1,200'], ['Nimbus Pro', 'Extra power for demanding work.', 'GHS 2,400'], ['Nimbus Max', 'Our flagship model.', 'GHS 3,900']]],
      features: ['Key features', ['All-day battery life', 'Fast, secure performance', 'Easy setup in minutes', 'Recyclable packaging']],
      pricing: ['Choose your plan', [['Basic', 'GHS 1,200', 'Device and 1-year warranty'], ['Plus', 'GHS 2,400', 'Device, setup and 3-year warranty'], ['Complete', 'GHS 3,900', 'Everything, plus priority support']]],
      testimonial: ['“Setup took ten minutes and it has not missed a beat since.”', 'Kwame Adjei', 'Verified buyer'],
      cta: ['Order today', 'Free delivery on orders placed this month.', 'Shop now'], gallery: ['Designed to last', 'Premium materials and careful finishing in every detail.'], contact: ['sales@yourbrand.com', 'www.yourbrand.com', 'Showroom, Osu, Accra'] } },
  { id: 'healthcare', label: 'Healthcare', inside: ['intro', 'services', 'features', 'about', 'testimonial', 'cta'],
    palette: { ink: '#17324D', muted: '#5E7387', accent: '#1593A5', hi: '#7ADBE8', soft: '#E9F6F8', paper: '#FFFFFF', line: '#CFE7EB', bold: '#0E3A5C' }, fonts: { head: 'Inter', body: 'Inter' },
    d: { brand: 'CarePoint Clinic', tag: 'Family · Preventive · Specialist care', title: 'Caring for you and your family', sub: 'Friendly doctors, modern facilities and care you can trust.',
      flap: 'Our services inside', intro: ['Welcome', 'Your health, our priority', 'From routine check-ups to specialist treatment, our team is here for every stage of life.'],
      about: ['About the clinic', 'Our licensed doctors and nurses combine expertise with a warm, unhurried approach.', [['25', 'Doctors'], ['15 yrs', 'Serving you'], ['24/7', 'Emergency line']]],
      services: ['Our services', [['General practice', 'Check-ups, vaccines and treatment.'], ['Maternity', 'Care before, during and after birth.'], ['Diagnostics', 'On-site laboratory and imaging.']]],
      products: ['Health packages', [['Basic check', 'Essential screening tests.', 'GHS 250'], ['Family plan', 'Cover for up to four people.', 'GHS 900'], ['Executive', 'Full screening and review.', 'GHS 1,500']]],
      features: ['Why patients trust us', ['Short waiting times', 'Qualified, caring staff', 'Clean, modern facilities', 'Clear, honest advice']],
      pricing: ['Consultation fees', [['General', 'GHS 150', 'Doctor consultation'], ['Specialist', 'GHS 300', 'Referral appointment'], ['Package', 'GHS 900', 'Annual family plan']]],
      testimonial: ['“Everyone was kind and explained everything clearly. I felt looked after.”', 'Akosua Frimpong', 'Patient'],
      cta: ['Book an appointment', 'Call us or book online. Walk-ins are welcome.', 'Book now'], gallery: ['Our facilities', 'Bright, clean and comfortable spaces designed around patients.'], contact: ['care@yourclinic.com', 'www.yourclinic.com', 'Clinic Road, Accra'] } },
  { id: 'events', label: 'Events & promotions', inside: ['intro', 'features', 'about', 'pricing', 'testimonial', 'cta'],
    palette: { ink: '#231942', muted: '#6E6490', accent: '#FF5C8A', hi: '#FFA3BE', soft: '#FFEFF4', paper: '#FFFFFF', line: '#F6D5E0', bold: '#231942' }, fonts: { head: 'Inter', body: 'Inter' },
    d: { brand: 'Spark Live 2026', tag: 'Music · Food · Culture', title: 'Three days. One unforgettable festival.', sub: 'Live performances, street food and community, all in one place.',
      flap: 'Get your tickets', intro: ['You are invited', 'Be part of the experience', 'Join thousands of people for performances, workshops and good company.'],
      about: ['About the event', 'Now in its fifth year, Spark brings together artists, makers and fans from across the region.', [['3', 'Days'], ['60+', 'Artists'], ['10k', 'Guests']]],
      services: ['Programme', [['Friday', 'Opening night and headline concert.'], ['Saturday', 'Workshops, markets and live sets.'], ['Sunday', 'Family day and closing celebration.']]],
      products: ['Attractions', [['Main stage', 'Headline artists nightly.', ''], ['Food court', '30 local vendors.', ''], ['Art market', 'Handmade goods and crafts.', '']]],
      features: ['What to expect', ['Live music on three stages', 'Street food from 30 vendors', 'Workshops and talks', 'Family-friendly spaces']],
      pricing: ['Tickets', [['Day pass', 'GHS 150', 'Single-day entry'], ['Weekend', 'GHS 350', 'All three days'], ['VIP', 'GHS 800', 'Priority entry and lounge']]],
      testimonial: ['“The atmosphere was unreal. We are already planning to come back.”', 'Last year’s guest', 'Festival goer'],
      cta: ['Get your tickets', 'Early-bird prices end soon. Secure your spot today.', 'Buy tickets'], gallery: ['Last year’s highlights', 'Great crowds, great music and memories to keep.'], contact: ['tickets@yourevent.com', 'www.yourevent.com', 'Festival grounds, Accra'] } },
];
const BROCHURE_VARIANTS = [{ id: 'clean', label: 'Clean', note: 'Light covers and white inside pages' }, { id: 'bold', label: 'Bold', note: 'Dark covers and back panel' }];
let brochureStyle = { category: 'business', variant: 'clean', scope: 'all' };
try { const s = JSON.parse(localStorage.getItem('flowva_brochure_style_v1') || 'null'); if (s && BROCHURE_CATEGORIES.some(c => c.id === s.category)) brochureStyle = { ...brochureStyle, category: s.category, variant: s.variant === 'bold' ? 'bold' : 'clean' }; } catch { /* ignore */ }
function brochureSaveStyle() { try { localStorage.setItem('flowva_brochure_style_v1', JSON.stringify({ category: brochureStyle.category, variant: brochureStyle.variant })); } catch { /* ignore */ } }
const brochureCategory = id => BROCHURE_CATEGORIES.find(c => c.id === id) || BROCHURE_CATEGORIES[0];

/* ---- flow context: stacks text/shapes down a rectangle and measures real text heights ---- */
function brochureFlow(rect, cat, dark, shrink, base, slots) {
  const P = cat.palette, F = cat.fonts, scale = base * shrink, pt = n => n * BROCHURE_PT * scale;
  const legible = n => n < 14 ? n * 1.32 : n * 1.12;   // sample copy is set larger so it stays readable on screen and in the preview
  const c = { rect, cat, P, F, dark, shrink, scale, pt, objs: [], slots, y: rect.y, ix: 0 };
  c.ink = dark ? '#FFFFFF' : P.ink; c.muted = dark ? '#CBD3E4' : P.muted; c.hi = dark ? P.hi : P.accent;
  c.width = () => rect.w - 2 * c.ix;
  c.gap = n => { c.y += pt(n); return c; };
  c.text = (str, size, o = {}) => {
    const x = rect.x + c.ix + (o.x || 0), w = Math.max(10, o.w ?? (c.width() - (o.x || 0)));
    const make = fs => new fabric.Textbox(String(str), { left: x, top: c.y, width: w, fontFamily: o.font || F.body, fontSize: fs, fill: o.fill || c.ink,
      fontWeight: o.weight || 'normal', fontStyle: o.italic ? 'italic' : 'normal', textAlign: o.align || 'left', lineHeight: o.lh || 1.25, charSpacing: o.spacing || 0, splitByGrapheme: false, objectCaching: false });
    let fs = pt(legible(size)), t = make(fs);
    // Fabric widens a Textbox to fit its longest word; shrink the type instead so nothing leaves the panel.
    for (let k = 0; k < 12 && t.width > w + 1 && fs > 6; k++) { fs *= .9; t = make(fs); }
    c.objs.push(t);
    if (!o.stay) c.y += t.height + pt(o.after ?? 4);
    return t;
  };
  c.kicker = (str, o = {}) => c.text(String(str).toUpperCase(), 7.5, { weight: 'bold', fill: c.hi, spacing: 160, after: 5, ...o });
  c.bar = (w = 26, after = 6) => { c.objs.push(new fabric.Rect({ left: rect.x + c.ix, top: c.y, width: pt(w), height: Math.max(2, pt(2.4)), fill: c.hi, objectCaching: false })); c.y += pt(2.4) + pt(after); };
  c.heading = str => { c.bar(); return c.text(str, 16, { font: F.head, weight: 'bold', after: 6, lh: 1.15 }); };
  c.card = (fn, o = {}) => {
    const pad = pt(o.pad ?? 7), at = c.objs.length, y0 = c.y;
    c.ix += pad; c.y += pad; fn(); c.y += pad - pt(o.trim ?? 3); c.ix -= pad;
    const r = new fabric.Rect({ left: rect.x + c.ix, top: y0, width: c.width(), height: Math.max(4, c.y - y0), rx: pt(5), ry: pt(5), fill: o.fill || P.soft, stroke: o.stroke || undefined, strokeWidth: o.stroke ? Math.max(1, pt(.6)) : 0, objectCaching: false });
    c.objs.splice(at, 0, r); c.y += pt(o.after ?? 6); return r;
  };
  c.photo = (h, label) => {
    const w = c.width(), x = rect.x + c.ix; h = Math.max(pt(30), h);
    c.slots.push({ x, y: c.y, w, h, label, dark }); c.y += h; return h;
  };
  c.footer = (str, size, o = {}) => {
    const t = c.text(str, size, { ...o, stay: true }); t.set({ top: rect.y + rect.h - t.height }); t.setCoords?.(); return t;
  };
  c.used = () => c.y - rect.y;
  return c;
}

/* ---- section builders: each fills one rectangle using the flow context and the category's sample copy ---- */
const BROCHURE_SECTIONS = {
  cover(c, d) {
    c.kicker(d.brand, { align: 'left' }); c.gap(4);
    c.photo(c.rect.h * .36 * c.shrink, 'Cover photo'); c.gap(10);
    c.text(d.title, 26, { font: c.F.head, weight: 'bold', lh: 1.08, after: 6 }); c.bar(); c.text(d.sub, 10.5, { fill: c.muted, lh: 1.35 });
    c.footer(d.tag.toUpperCase(), 7.5, { spacing: 140, weight: 'bold', fill: c.hi });
  },
  coverL(c, d) {
    c.y += c.rect.h * .1 * c.shrink; c.kicker(d.brand); c.gap(6);
    c.text(d.title, 29, { font: c.F.head, weight: 'bold', lh: 1.06, after: 8 }); c.bar(34);
    c.footer(d.tag.toUpperCase(), 7.5, { spacing: 140, weight: 'bold', fill: c.hi });
  },
  coverR(c, d) {
    c.photo(c.rect.h * .5 * c.shrink, 'Cover photo'); c.gap(10);
    c.text(d.sub, 11, { fill: c.muted, lh: 1.4 });
  },
  back(c, d) {
    const r = c.pt(15), cx = c.rect.x + c.rect.w / 2;
    c.objs.push(new fabric.Circle({ left: cx - r, top: c.y, radius: r, fill: c.hi, objectCaching: false }));
    const ini = new fabric.Textbox(d.brand.charAt(0), { left: cx - r, top: c.y + r - c.pt(15) * .62, width: 2 * r, fontFamily: c.F.head, fontSize: c.pt(15), fontWeight: 'bold', fill: c.dark ? c.P.bold : '#FFFFFF', textAlign: 'center', objectCaching: false });
    c.objs.push(ini); c.y += 2 * r + c.pt(8);
    c.text(d.brand, 14, { font: c.F.head, weight: 'bold', align: 'center', after: 2 }); c.text(d.tag, 8.5, { fill: c.muted, align: 'center', after: 14 });
    [['Email', d.contact[0]], ['Web', d.contact[1]], ['Visit', d.contact[2]], ['Call', '+233 00 000 0000']].forEach(([k, v]) => { c.kicker(k, { align: 'center', after: 2 }); c.text(v, 9.5, { weight: 'bold', align: 'center', after: 7 }); });
    c.footer('© ' + d.brand, 7, { fill: c.muted, align: 'center' });
  },
  flap(c, d) {
    c.kicker('Discover'); c.text(d.flap, 14, { font: c.F.head, weight: 'bold', lh: 1.15, after: 6 }); c.bar(20, 8);
    d.features[1].slice(0, 3).forEach(t => { c.objs.push(new fabric.Circle({ left: c.rect.x, top: c.y + c.pt(3.5), radius: c.pt(2), fill: c.hi, objectCaching: false })); c.text(t, 8.5, { x: c.pt(9), fill: c.muted, after: 5 }); });
    c.footer('OPEN HERE  →', 7.5, { weight: 'bold', fill: c.hi, spacing: 120 });
  },
  intro(c, d) { c.kicker(d.intro[0]); c.text(d.intro[1], 19, { font: c.F.head, weight: 'bold', lh: 1.12, after: 6 }); c.bar(); c.text(d.intro[2], 9.5, { fill: c.muted, lh: 1.4 }); },
  about(c, d) {
    c.heading(d.about[0]); c.text(d.about[1], 9.5, { fill: c.muted, lh: 1.4, after: 8 });
    const cols = d.about[2], w = c.width() / cols.length, top = c.y; let h = 0;
    cols.forEach(([n, l], i) => { c.y = top; const a = c.text(n, 17, { font: c.F.head, weight: 'bold', fill: c.hi, x: i * w, w: w - c.pt(4), after: 0 }); const b = c.text(l.toUpperCase(), 7, { fill: c.muted, x: i * w, w: w - c.pt(4), spacing: 80, after: 0 }); h = Math.max(h, c.y - top); });
    c.y = top + h + c.pt(4);
  },
  services(c, d) {
    c.heading(d.services[0]);
    d.services[1].forEach(([t, s]) => {
      const y0 = c.y; c.text(t, 10.5, { weight: 'bold', x: c.pt(8), after: 2 }); c.text(s, 9, { fill: c.muted, x: c.pt(8), lh: 1.35, after: 0 });
      c.objs.push(new fabric.Rect({ left: c.rect.x + c.ix, top: y0, width: Math.max(2, c.pt(2.4)), height: c.y - y0, fill: c.hi, objectCaching: false })); c.gap(8);
    });
  },
  products(c, d) {
    c.heading(d.products[0]);
    d.products[1].forEach(([t, s, p]) => c.card(() => {
      const half = c.width() * .62, a = c.text(t, 10.5, { weight: 'bold', w: half, after: 0, stay: true });
      const b = p ? c.text(p, 10.5, { weight: 'bold', fill: c.P.accent, x: half, w: c.width() - half, align: 'right', after: 0, stay: true }) : null;
      c.y += Math.max(a.height, b ? b.height : 0) + c.pt(2); c.text(s, 8.5, { fill: c.P.muted, lh: 1.35, after: 0 });
    }, { fill: c.P.soft, after: 5 }));
  },
  features(c, d) {
    c.heading(d.features[0]);
    d.features[1].forEach(t => { c.objs.push(new fabric.Circle({ left: c.rect.x + c.ix, top: c.y + c.pt(3.4), radius: c.pt(2.4), fill: c.hi, objectCaching: false })); c.text(t, 9.5, { x: c.pt(10), after: 5 }); });
  },
  pricing(c, d) {
    c.heading(d.pricing[0]);
    d.pricing[1].forEach(([n, p, s], i) => {
      const star = i === 1, fill = star ? c.P.accent : c.P.soft, txt = star ? '#FFFFFF' : c.P.ink, sub = star ? '#FFFFFF' : c.P.muted;
      c.card(() => {
        const half = c.width() * .5, a = c.text(n, 10, { weight: 'bold', fill: txt, w: half, after: 0, stay: true });
        const b = c.text(p, 12, { weight: 'bold', fill: star ? '#FFFFFF' : c.P.accent, x: half, w: c.width() - half, align: 'right', after: 0, stay: true });
        c.y += Math.max(a.height, b.height) + c.pt(2); c.text(s, 8.5, { fill: sub, after: 0 });
      }, { fill, pad: 6, after: 5 });
    });
  },
  testimonial(c, d) {
    c.card(() => {
      c.text('“', 34, { font: c.F.head, fill: c.P.accent, after: -8, lh: 1 }); c.text(d.testimonial[0], 11, { font: c.F.head, italic: true, fill: c.P.ink, lh: 1.35, after: 8 });
      c.text(d.testimonial[1], 9, { weight: 'bold', fill: c.P.ink, after: 1 }); c.text(d.testimonial[2], 8, { fill: c.P.muted, after: 0 });
    }, { fill: c.P.soft, pad: 9, after: 0 });
  },
  contact(c, d) {
    c.heading('Contact us');
    [['Call', '+233 00 000 0000'], ['Email', d.contact[0]], ['Web', d.contact[1]], ['Visit', d.contact[2]]].forEach(([k, v]) => { c.kicker(k, { after: 1 }); c.text(v, 9.5, { weight: 'bold', after: 6 }); });
  },
  cta(c, d) {
    c.card(() => {
      c.text(d.cta[0], 16, { font: c.F.head, weight: 'bold', fill: '#FFFFFF', after: 4 }); c.text(d.cta[1], 9.5, { fill: '#FFFFFF', lh: 1.35, after: 8 });
      const bw = Math.min(c.width(), c.pt(98)), bh = c.pt(22), y0 = c.y;
      c.objs.push(new fabric.Rect({ left: c.rect.x + c.ix, top: y0, width: bw, height: bh, rx: bh / 2, ry: bh / 2, fill: '#FFFFFF', objectCaching: false }));
      const t = c.text(d.cta[2], 9.5, { weight: 'bold', fill: c.P.accent, align: 'center', w: bw, stay: true }); t.set({ top: y0 + (bh - t.height) / 2 }); c.y = y0 + bh;
    }, { fill: c.P.accent, pad: 10, after: 0 });
  },
  gallery(c, d) {
    c.photo(c.rect.h * .52 * c.shrink, d.gallery[0]); c.gap(8);
    c.text(d.gallery[0], 14, { font: c.F.head, weight: 'bold', after: 3 }); c.text(d.gallery[1], 9.5, { fill: c.muted, lh: 1.4 });
  },
};
function brochurePhotoSlot(s, cat) {
  const P = cat.palette, shape = flyerFrameMask('frame-rounded', s.w, s.h);
  shape.set({ fill: s.dark ? 'rgba(255,255,255,.12)' : P.soft, stroke: s.dark ? P.hi : P.accent, strokeWidth: Math.max(2, s.w / 220), strokeDashArray: [Math.max(8, s.w / 36), Math.max(5, s.w / 60)], strokeUniform: true });
  const label = new fabric.Textbox('ADD PHOTO', { left: 0, top: 0, originX: 'center', originY: 'center', width: s.w * .7, textAlign: 'center', fontFamily: cat.fonts.body, fontSize: Math.max(12, Math.min(s.w, s.h) * .07), fontWeight: 'bold', fill: s.dark ? '#FFFFFF' : P.accent, charSpacing: 120, lineHeight: 1.1, objectCaching: false });
  const g = new fabric.Group([shape, label], { left: s.x + s.w / 2, top: s.y + s.h / 2, originX: 'center', originY: 'center', objectCaching: false, subTargetCheck: true });
  g.fvFramePlaceholder = true; g.fvFrameMask = 'frame-rounded'; g.fvFrameWidth = s.w; g.fvFrameHeight = s.h; g.fvName = `Photo · ${s.label}`;
  return g;
}

/* ---- which sections go in which panel, for the CURRENT format ---- */
function brochureTemplatePlan(layout, cat) {
  const plan = {}, out = layout.faces.outside.panels, inn = layout.faces.inside.panels;
  let filler = 0; const fillers = ['gallery', 'testimonial'];
  out.forEach(p => {
    const l = p.label;
    plan[p.id] = l === 'Front cover' ? ['cover'] : l.includes('left door') ? ['coverL'] : l.includes('right door') ? ['coverR'] : l === 'Back cover' ? ['back'] : l === 'Folding flap' ? ['flap'] : [fillers[filler++ % fillers.length]];
  });
  const open = [];
  inn.forEach(p => { if (p.label === 'Back cover') plan[p.id] = ['back']; else open.push(p); });
  let seq = cat.inside.slice(); while (seq.length < open.length) seq.push('gallery');
  const total = Math.min(seq.length, open.length * 3), sum = open.reduce((a, p) => a + p.lengthMm, 0);
  const raw = open.map(p => Math.max(1, total * p.lengthMm / sum)), counts = raw.map(v => Math.max(1, Math.floor(v)));
  let left = total - counts.reduce((a, b) => a + b, 0);
  const order = raw.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0; left > 0 && k < 40; k++, left--) counts[order[k % order.length][1]]++;
  while (left < 0) { const i = counts.indexOf(Math.max(...counts)); counts[i]--; left++; }
  let at = 0; open.forEach((p, i) => { plan[p.id] = seq.slice(at, at + Math.min(3, counts[i])); at += Math.min(3, counts[i]); });
  return plan;
}
function brochureSplitRect(rect, kinds) {
  if (kinds.length === 1) return [rect];
  const gap = 4 * BROCHURE_PX_PER_MM, wide = rect.w > rect.h * 1.15, ws = kinds.map(k => BROCHURE_SECTION_INFO[k]?.weight || 1), sum = ws.reduce((a, b) => a + b, 0);
  const span = (wide ? rect.w : rect.h) - gap * (kinds.length - 1); let cur = wide ? rect.x : rect.y;
  return kinds.map((k, i) => { const len = span * ws[i] / sum, r = wide ? { x: cur, y: rect.y, w: len, h: rect.h } : { x: rect.x, y: cur, w: rect.w, h: len }; cur += len + gap; return r; });
}
// Build one section. The text is measured with real Fabric metrics and shrunk step by step until it fits its rectangle.
function brochureBuildSection(kind, rect, cat, variant, panel) {
  const dark = variant === 'bold' && ['cover', 'coverL', 'coverR', 'back', 'flap'].includes(kind);
  const base = Math.min(1.25, Math.max(.6, rect.w / (82 * BROCHURE_PX_PER_MM)));
  let built = null;
  for (const shrink of [1, .94, .88, .82, .76, .7, .64, .58]) {
    const slots = [], c = brochureFlow(rect, cat, dark, shrink, base, slots);
    BROCHURE_SECTIONS[kind](c, cat.d);
    built = { c, slots, fits: c.used() <= rect.h + 2 };
    if (built.fits) break;
  }
  const bottom = rect.y + rect.h + 2;
  const objs = built.fits ? built.c.objs : built.c.objs.filter(o => o.top < bottom && !(o.top + (o.height || 0) * (o.scaleY || 1) > bottom + 4 && o.type === 'textbox'));
  return { objs, slots: built.slots.filter(s => s.y < bottom), fits: built.fits };
}
function brochurePanelBackground(layout, panel, kinds, cat, variant) {
  const P = cat.palette, b = layout.bleedMm * layout.pxPerMm, W = layout.canvas.w, H = layout.canvas.h, r = panel.px;
  const x0 = panel.mm.x <= .01 ? 0 : r.x, y0 = panel.mm.y <= .01 ? 0 : r.y;
  const x1 = panel.mm.x + panel.mm.w >= layout.sheet.w - .01 ? W : r.x + r.w, y1 = panel.mm.y + panel.mm.h >= layout.sheet.h - .01 ? H : r.y + r.h;
  const cover = kinds.some(k => ['cover', 'coverL', 'coverR', 'back', 'flap'].includes(k));
  const fill = cover ? (variant === 'bold' ? P.bold : P.soft) : P.paper;
  const rect = new fabric.Rect({ left: x0, top: y0, width: x1 - x0, height: y1 - y0, fill, objectCaching: false });
  rect.fvName = `Background · ${panel.label}`; rect.fvBrochureBg = true; return rect;
}
function brochureAddToFace(face, obj) {   // objects are tagged with the active face when they are added
  activeBrochureSide = face; canvas.add(obj);
}
function brochurePanelIsEmpty(panel) {
  const tag = panel.face === 'inside' ? 'back' : 'front';
  return !canvas.getObjects().some(o => (o.fvBusinessCardSide || 'front') === tag && brochurePanelOfObject(o, panel.face)?.id === panel.id);
}
function brochureInsetRect(layout, panel, extraMm = 3) {
  const s = brochureSafeRectPx(layout, panel), e = Math.min(extraMm * layout.pxPerMm, s.w / 4, s.h / 4);
  return { x: s.x + e, y: s.y + e, w: s.w - 2 * e, h: s.h - 2 * e };
}
function applyBrochureTemplate(catId, variant, scope) {
  if (!isBrochureActive() || !brochureDoc) return false;
  const layout = getBrochureLayout(), cat = brochureCategory(catId), plan = brochureTemplatePlan(layout, cat);
  const all = brochureAllPanels(layout), targets = scope === 'empty' ? all.filter(brochurePanelIsEmpty) : all;
  if (!targets.length) { toast('Every panel already has content. Choose “Replace everything” to apply a template over it.'); return false; }
  endPreview(); canvas.discardActiveObject();
  const keepSide = activeBrochureSide, keepPanel = activeBrochurePanelId;
  if (scope !== 'empty') { S.restoring = true; try { canvas.getObjects().slice().forEach(o => canvas.remove(o)); } finally { S.restoring = false; } }
  let overflow = 0, count = 0;
  const slotsToAdd = [];
  targets.forEach(panel => {
    const kinds = plan[panel.id] || [], pieces = [];
    brochureAddToFace(panel.face, brochurePanelBackground(layout, panel, kinds, cat, variant));
    const rects = brochureSplitRect(brochureInsetRect(layout, panel), kinds);
    kinds.forEach((kind, i) => {
      const built = brochureBuildSection(kind, rects[i], cat, variant, panel);
      if (!built.fits) overflow++;
      if (built.objs.length) {
        const g = new fabric.Group(built.objs, { subTargetCheck: true, interactive: true, objectCaching: false });
        g.fvName = `${BROCHURE_SECTION_INFO[kind === 'coverL' || kind === 'coverR' ? 'cover' : kind].label} · ${panel.label}`; g.fvBrochureSection = kind; g.fvBrochureTemplate = cat.id;
        brochureAddToFace(panel.face, g); count++;
      }
      built.slots.forEach(s => slotsToAdd.push({ panel, s }));
    });
  });
  slotsToAdd.forEach(({ panel, s }) => brochureAddToFace(panel.face, brochurePhotoSlot(s, cat)));   // photo slots stay top-level so a dropped photo can fill them
  activeBrochureSide = keepSide; activeBrochurePanelId = keepPanel;
  applyBusinessCardSideVisibility(); canvas.requestRenderAll(); renderLayers(); renderProps(); renderBrochureBar(); commit();
  const what = `${cat.label} · ${variant === 'bold' ? 'Bold' : 'Clean'}`;
  toast(`${what} template applied to ${targets.length} panel${targets.length === 1 ? '' : 's'}. Double-click any text to edit it; select a “Add photo” frame and upload or drop an image.${overflow ? ` ${overflow} section(s) were tight on space — check them.` : ''}`, overflow ? 'info' : 'ok');
  return true;
}
// One content section into the ACTIVE panel (Elements → Brochure content). It is placed under whatever is already there when it fits.
function addBrochureSection(kind) {
  if (!isBrochureActive() || !brochureDoc || !BROCHURE_SECTIONS[kind]) return;
  const layout = getBrochureLayout(), panel = activeBrochurePanel(), cat = brochureCategory(brochureStyle.category), variant = brochureStyle.variant;
  endPreview(); canvas.discardActiveObject();
  const full = brochureInsetRect(layout, panel), isCover = ['cover', 'back'].includes(kind);
  const frac = isCover ? 1 : Math.min(1, .62 * (BROCHURE_SECTION_INFO[kind].weight || 1));
  const tag = panel.face === 'inside' ? 'back' : 'front';
  let bottom = full.y;
  canvas.getObjects().forEach(o => { if (o.fvBrochureBg || (o.fvBusinessCardSide || 'front') !== tag || brochurePanelOfObject(o, panel.face)?.id !== panel.id) return; const r = o.getBoundingRect(true, true); bottom = Math.max(bottom, r.top + r.height); });
  const gap = 4 * layout.pxPerMm; let rect = { x: full.x, y: full.y, w: full.w, h: full.h * frac };
  if (!isCover && bottom > full.y && bottom + gap + rect.h <= full.y + full.h + 1) rect.y = bottom + gap;
  const built = brochureBuildSection(kind, rect, cat, variant, panel);
  if (!built.objs.length) return toast('That section does not fit in this panel.', 'error');
  const g = new fabric.Group(built.objs, { subTargetCheck: true, interactive: true, objectCaching: false });
  g.fvName = `${BROCHURE_SECTION_INFO[kind].label} · ${panel.label}`; g.fvBrochureSection = kind; g.fvBrochureTemplate = cat.id;
  const keepSide = activeBrochureSide; brochureAddToFace(panel.face, g);
  built.slots.forEach(s => canvas.add(brochurePhotoSlot(s, cat)));
  activeBrochureSide = keepSide; applyBusinessCardSideVisibility();
  canvas.setActiveObject(g); canvas.requestRenderAll(); renderLayers(); renderProps(); commit();
  toast(`${BROCHURE_SECTION_INFO[kind].label} added to “${panel.label}”. Double-click its text to edit, drag to move.${built.fits ? '' : ' It is tight on space here — resize or move it.'}`, built.fits ? 'ok' : 'info');
}

/* ---- Templates dialog ---- */
const brochureTplUI = { returnFocus: null };
function brochureTemplateSvg(layout, cat, variant) {
  const P = cat.palette, plan = brochureTemplatePlan(layout, cat), W = 150, rowH = 22, gap = 5, pad = 2, scale = (W - 2 * pad) / layout.sheet.length, H = pad * 2 + rowH * 2 + gap;
  const rows = ['outside', 'inside'].map((face, r) => layout.faces[face].panels.map(p => {
    const kinds = plan[p.id] || [], cover = kinds.some(k => ['cover', 'coverL', 'coverR', 'back', 'flap'].includes(k)), start = layout.sheet.axis === 'x' ? p.mm.x : p.mm.y;
    const bg = cover ? (variant === 'bold' ? P.bold : P.soft) : P.paper, fg = cover && variant === 'bold' ? '#fff' : P.ink;
    const x = pad + start * scale, y = pad + r * (rowH + gap), w = p.lengthMm * scale;
    const lines = [0, 1, 2].map(i => `<rect x="${(x + 3).toFixed(1)}" y="${y + 6 + i * 4}" width="${Math.max(2, w * (i === 0 ? .55 : .75) - 6).toFixed(1)}" height="1.6" rx=".8" fill="${i === 0 ? P.accent : fg}" opacity="${i === 0 ? 1 : .35}"/>`).join('');
    const photo = kinds.some(k => ['cover', 'coverR', 'gallery'].includes(k)) ? `<rect x="${(x + 3).toFixed(1)}" y="${y + 3}" width="${Math.max(2, w - 6).toFixed(1)}" height="7" rx="1.5" fill="${P.accent}" opacity=".35"/>` : '';
    return `<rect x="${x.toFixed(1)}" y="${y}" width="${w.toFixed(1)}" height="${rowH}" fill="${bg}" stroke="#bdb6e6" stroke-width=".7"/>${photo || lines}`;
  }).join('')).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" aria-hidden="true" focusable="false">${rows}</svg>`;
}
function renderBrochureTemplates() {
  const layout = getBrochureLayout(); if (!layout) return;
  $('#btCats').innerHTML = BROCHURE_CATEGORIES.map(c => `<button type="button" class="bt-cat${c.id === brochureStyle.category ? ' is-active' : ''}" data-bt-cat="${c.id}" aria-pressed="${c.id === brochureStyle.category}">${esc(c.label)}</button>`).join('');
  const cat = brochureCategory(brochureStyle.category);
  $('#btGrid').innerHTML = BROCHURE_VARIANTS.map(v => `<article class="bt-card${v.id === brochureStyle.variant ? ' is-active' : ''}"><div class="bt-prev">${brochureTemplateSvg(layout, cat, v.id)}</div><div class="bt-meta"><strong>${esc(cat.label)} · ${v.label}</strong><small>${esc(v.note)}</small></div><button type="button" class="primary" data-bt-apply="${v.id}">Use this template</button></article>`).join('');
  $$('input[name="btScope"]').forEach(r => { r.checked = r.value === brochureStyle.scope; });
  $('#btFormat').textContent = `Built for your ${brochureContextLabel() || 'brochure'}. Every panel on both faces is filled in the correct fold order.`;
}
function openBrochureTemplates(invoker) {
  const dialog = $('#brochureTemplates'); if (!dialog || !isBrochureActive() || !brochureDoc) return toast('Set up the brochure format first.');
  brochureTplUI.returnFocus = invoker instanceof HTMLElement && !dialog.contains(invoker) ? invoker : $('#brochureTemplatesBtn');
  renderBrochureTemplates(); dialog.inert = false; dialog.hidden = false; dialog.setAttribute('aria-hidden', 'false');
  ($('.bt-cat.is-active') || $('#brochureTemplatesClose')).focus({ preventScroll: true });
}
function closeBrochureTemplates() {
  const dialog = $('#brochureTemplates'); if (!dialog || dialog.hidden) return;
  const t = brochureTplUI.returnFocus; if (dialog.contains(document.activeElement)) (t?.isConnected && !dialog.contains(t) ? t : $('#brochureTemplatesBtn'))?.focus({ preventScroll: true });
  dialog.inert = true; dialog.setAttribute('aria-hidden', 'true'); dialog.hidden = true; brochureTplUI.returnFocus = null;
}
(() => {
  const dialog = $('#brochureTemplates'); if (!dialog) return;
  dialog.addEventListener('click', e => {
    if (e.target === dialog || e.target.closest('#brochureTemplatesClose, #brochureTemplatesClose2')) return closeBrochureTemplates();
    const cat = e.target.closest('[data-bt-cat]'); if (cat) { brochureStyle.category = cat.dataset.btCat; brochureSaveStyle(); renderBrochureTemplates(); $(`[data-bt-cat="${brochureStyle.category}"]`)?.focus({ preventScroll: true }); return; }
    const apply = e.target.closest('[data-bt-apply]'); if (!apply) return;
    brochureStyle.variant = apply.dataset.btApply; brochureSaveStyle();
    const scope = (document.querySelector('input[name="btScope"]:checked') || {}).value || 'all'; brochureStyle.scope = scope;
    if (scope === 'all' && canvas.getObjects().length && !confirm('Replace everything on both faces of the brochure with this template? You can undo this afterwards.')) return;
    if (applyBrochureTemplate(brochureStyle.category, brochureStyle.variant, scope)) closeBrochureTemplates();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !dialog.hidden) closeBrochureTemplates(); });
})();
(() => {   // template entry points: docked bar, left Templates panel, Elements → Brochure content
  document.addEventListener('click', e => {
    const open = e.target.closest('#brochureTemplatesBtn, #brochureTplEntry'); if (open) return openBrochureTemplates(open);
    const sec = e.target.closest('[data-brochure-section]'); if (sec) addBrochureSection(sec.dataset.brochureSection);
  });
  const catSel = $('#brochureBlockCategory'), varSel = $('#brochureBlockVariant');
  if (catSel) { catSel.innerHTML = BROCHURE_CATEGORIES.map(c => `<option value="${c.id}">${esc(c.label)}</option>`).join(''); catSel.value = brochureStyle.category; catSel.addEventListener('change', () => { brochureStyle.category = catSel.value; brochureSaveStyle(); }); }
  if (varSel) { varSel.value = brochureStyle.variant; varSel.addEventListener('change', () => { brochureStyle.variant = varSel.value === 'bold' ? 'bold' : 'clean'; brochureSaveStyle(); }); }
})();

/* =====================================================================
   BROCHURE — Stage 5 (folded / opened / flat preview) and Stage 6 (print export)
   Everything below reuses the one Fabric canvas: faces are rendered from the real objects by
   briefly applying the face's visibility, then the editor state is restored.
   ===================================================================== */

/* BROCHURE-FOLD-MODEL-BEGIN (pure functions: no DOM and no canvas; unit-tested in Node) */
/* How the sheet folds, seen from the INSIDE face (inside panel j sits at position j, left→right or top→bottom).
   Every fold is a rigid 180° turn. `valley` = the child swings toward its parent's front (inside) face.
   Root = the panel that stays flat (inside position 1, which is the back of the back cover for 2/3-panel folds).
   z = stacking level in the folded state (+ = toward the viewer, who sees the front cover on top). */
function brochureFoldModel(layout) {
  const kind = BROCHURE_FORMATS[layout.doc.format].kind, panels = layout.faces.inside.panels, n = panels.length;
  const nodes = panels.map((panel, i) => ({ index: i, panel, parent: null, side: null, valley: true, depth: 0, sign: 1, z: 0, dz: 0 }));
  const link = (child, parent, valley) => {
    const c = nodes[child], par = nodes[parent];
    c.parent = parent; c.side = child > parent ? 'after' : 'before'; c.valley = valley;
    c.depth = par.depth + 1; c.sign = -par.sign; c.z = par.z + par.sign * (valley ? 1 : -1);
  };
  if (kind === 'cfold') { link(2, 1, true); link(0, 1, true); nodes[0].z = 2; }          // the cover lies over the flap
  else if (kind === 'gate') { link(0, 1, true); link(2, 1, true); }                       // both doors close over the centre
  else {                                                                                   // zig-zag: valley, mountain, valley…
    link(0, 1, true);
    for (let k = 2; k < n; k++) link(k, k - 1, (k - 1) % 2 === 0);
  }
  nodes.forEach(nd => { if (nd.parent != null) nd.dz = nd.sign * (nd.z - nodes[nd.parent].z); });
  let top = 0; nodes.forEach((nd, i) => { if (nd.z > nodes[top].z) top = i; });
  return { root: 1, nodes, top, axis: layout.sheet.axis };
}
/* Cross-section of the folded sheet (u along the fold axis, z toward the viewer), in mm. progress 0 = flat, 1 = folded. */
function brochureFoldPose(layout, model, progress, thickMm = 0.4) {
  const nodes = model.nodes, axis = model.axis, theta = Math.PI * progress, out = new Array(nodes.length);
  const startOf = nd => axis === 'x' ? nd.panel.mm.x : nd.panel.mm.y, root = nodes[model.root];
  out[model.root] = { O: [startOf(root), 0], a: 0, len: root.panel.lengthMm };
  nodes.map((nd, i) => i).sort((a, b) => nodes[a].depth - nodes[b].depth).forEach(i => {
    const nd = nodes[i]; if (nd.parent == null) return;
    const par = out[nd.parent], len = nd.panel.lengthMm, sf = nd.valley ? 1 : -1;
    let a, O;
    if (nd.side === 'after') { a = par.a + sf * theta; O = [par.O[0] + Math.cos(par.a) * par.len, par.O[1] + Math.sin(par.a) * par.len]; }
    else { a = par.a - sf * theta; O = [par.O[0] - Math.cos(a) * len, par.O[1] - Math.sin(a) * len]; }
    const off = nd.dz * thickMm * progress;
    out[i] = { O: [O[0] - Math.sin(a) * off, O[1] + Math.cos(a) * off], a, len };
  });
  return out.map(o => ({ ...o, A: o.O, B: [o.O[0] + Math.cos(o.a) * o.len, o.O[1] + Math.sin(o.a) * o.len], frontZ: Math.cos(o.a) }));
}
/* BROCHURE-FOLD-MODEL-END */

/* ---- rendering one face of the brochure from the real objects ---- */
function brochureFaceCanvas(face, { multiplier = 1, area = 'trim' } = {}) {
  const layout = getBrochureLayout(), tag = face === 'inside' ? 'back' : 'front', t = layout.trimPx;
  const region = area === 'bleed' ? { left: 0, top: 0, width: canvas.getWidth(), height: canvas.getHeight() } : { left: t.x, top: t.y, width: t.w, height: t.h };
  const objects = canvas.getObjects(), saved = objects.map(o => o.visible);
  objects.forEach(o => { o.visible = (o.fvBusinessCardSide || 'front') === tag && o.fvLayerVisible !== false; });
  try { return canvas.toCanvasElement(multiplier, region); }
  finally { objects.forEach((o, i) => { o.visible = saved[i]; }); canvas.requestRenderAll(); }
}
const brochurePreviewMultiplier = layout => clamp(4096 / Math.max(layout.trimPx.w, layout.trimPx.h), 1, 2.5);   // sharper preview artwork, capped so big sheets stay light
const brochureBlobUrl = c => new Promise(resolve => c.toBlob(b => resolve(b ? URL.createObjectURL(b) : ''), 'image/png'));

/* ---- Stage 5: preview dialog ---- */
const brochurePV = { urls: null, view: 'outside', fold: 1, yaw: -24, tilt: 14, flip: false, layout: null, model: null, token: 0, returnFocus: null, lines: true, rig: null };
const BP_VIEWS = { outside: 'Outside (flat)', inside: 'Inside (flat)', folded: 'Folded', opened: 'Opened' };
function brochureFaceBg(url, panel, sheet) {   // CSS that shows one panel of a face image on an element the size of that panel
  const dx = sheet.w - panel.mm.w, dy = sheet.h - panel.mm.h;
  const px = dx > 0.01 ? panel.mm.x / dx * 100 : 0, py = dy > 0.01 ? panel.mm.y / dy * 100 : 0;
  return `background-image:url('${url}');background-size:${sheet.w / panel.mm.w * 100}% ${sheet.h / panel.mm.h * 100}%;background-position:${px}% ${py}%`;
}
function brochureRevokePreview() {
  if (brochurePV.urls) Object.values(brochurePV.urls).forEach(u => { try { URL.revokeObjectURL(u); } catch { /* ignore */ } });
  brochurePV.urls = null; brochurePV.rig = null;
}
function brochurePreviewCaption(layout, view) {
  const unit = layout.doc.unit, fmt = BROCHURE_FORMATS[layout.doc.format].label.replace(' (letter fold)', '');
  const list = face => layout.faces[face].panels.map(p => `${p.label} (${brochureFmtLen(p.lengthMm, unit)})`).join(' → ');
  if (view === 'outside') return `Outside face, ${layout.sheet.axis === 'x' ? 'left to right' : 'top to bottom'}: ${list('outside')}. This is exactly what is exported as the Outside page.`;
  if (view === 'inside') return `Inside face, ${layout.sheet.axis === 'x' ? 'left to right' : 'top to bottom'}: ${list('inside')}. This is exactly what is exported as the Inside page.`;
  const model = brochureFoldModel(layout), top = model.nodes[model.top].panel, topBack = brochurePanelById(top.backId);
  const kind = BROCHURE_FORMATS[layout.doc.format].kind;
  const how = kind === 'cfold' ? 'The folding flap tucks in first, then the front cover closes over it.' : kind === 'gate' ? 'Both doors close over the wide centre panel.' : layout.doc.format === 'bi-fold' ? 'The front cover folds over the inside.' : 'The panels fold in alternating directions like a zig-zag.';
  return `${fmt}: ${how} Folded, you see ${topBack?.label || 'the front cover'} on top. The preview uses your actual artwork from both faces; it is a guide, not a print file.`;
}
async function openBrochurePreview(invoker, view) {
  const dialog = $('#brochurePreview'); if (!dialog || !isBrochureActive() || !brochureDoc) return toast('Set up the brochure format first.');
  const layout = getBrochureLayout(); if (layout.errors.length) return toast(layout.errors[0], 'error');
  brochurePV.returnFocus = invoker instanceof HTMLElement && !dialog.contains(invoker) ? invoker : $('#brochurePreviewBtn');
  brochurePV.view = BP_VIEWS[view] ? view : (brochurePV.view || 'outside'); brochurePV.layout = layout; brochurePV.model = brochureFoldModel(layout);
  brochurePV.fold = brochurePV.view === 'opened' ? 0.3 : brochurePV.view === 'folded' ? 1 : brochurePV.fold; brochurePV.flip = false;
  const token = ++brochurePV.token; endPreview(); brochureRevokePreview();
  $('#bpSub').textContent = `${brochureContextLabel() || ''} · your artwork on both faces`;
  $('#bpStage').innerHTML = '<p class="bp-wait">Rendering your artwork…</p>';
  dialog.inert = false; dialog.hidden = false; dialog.setAttribute('aria-hidden', 'false'); icons();
  $('#brochurePreviewClose').focus({ preventScroll: true });
  await sleep(30);
  try {
    const urls = {}; for (const face of ['outside', 'inside']) urls[face] = await brochureBlobUrl(brochureFaceCanvas(face, { multiplier: brochurePreviewMultiplier(layout), area: 'trim' }));
    if (token !== brochurePV.token) { Object.values(urls).forEach(u => URL.revokeObjectURL(u)); return; }
    brochurePV.urls = urls; renderBrochurePreview();
  } catch (e) { console.error(e); $('#bpStage').innerHTML = '<p class="bp-wait">The preview could not be drawn. Close this and try again.</p>'; }
}
function closeBrochurePreview() {
  const dialog = $('#brochurePreview'); if (!dialog || dialog.hidden) return;
  brochurePV.token++; const t = brochurePV.returnFocus;
  if (dialog.contains(document.activeElement)) (t?.isConnected && !dialog.contains(t) ? t : $('#brochurePreviewBtn'))?.focus({ preventScroll: true });
  dialog.inert = true; dialog.setAttribute('aria-hidden', 'true'); dialog.hidden = true;
  brochureRevokePreview(); $('#bpStage').replaceChildren(); brochurePV.returnFocus = null;
}
function renderBrochurePreview() {
  const layout = brochurePV.layout, urls = brochurePV.urls; if (!layout || !urls) return;
  const view = brochurePV.view, is3d = view === 'folded' || view === 'opened', stage = $('#bpStage');
  $$('[data-bp-view]').forEach(b => { const on = b.dataset.bpView === view; b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', String(on)); });
  ['bpFoldWrap', 'bpYawWrap', 'bpFlip'].forEach(id => { $('#' + id).hidden = !is3d; });
  $('#bpLinesWrap').hidden = is3d;
  $('#bpCaption').textContent = brochurePreviewCaption(layout, view);
  const rect = stage.getBoundingClientRect(), availW = Math.max(240, rect.width - 24), availH = Math.max(200, rect.height - 24), sheet = layout.sheet;
  if (!is3d) {
    const face = view, ratio = sheet.w / sheet.h, vertical = sheet.axis === 'y', labelH = vertical ? 0 : 38, labelW = vertical ? 96 : 0;
    let w = Math.min(availW - labelW, (availH - labelH) * ratio); w = Math.max(160, w); const h = w / ratio;
    const panels = layout.faces[face].panels, len = sheet.length;
    const lines = brochurePV.lines ? layout.faces[face].folds.map(f => vertical
      ? `<i class="bp-fold bp-fold-h" style="top:${f.mm / len * 100}%"></i>` : `<i class="bp-fold" style="left:${f.mm / len * 100}%"></i>`).join('') : '';
    const labels = panels.map(p => `<span style="flex:${p.lengthMm}">${esc(p.label)}</span>`).join('');
    stage.className = 'bp-stage bp-stage-flat';
    stage.innerHTML = `<figure class="bp-flat${vertical ? ' bp-flat-v' : ''}" style="width:${w + labelW}px"><div class="bp-sheet" style="width:${w}px;height:${h}px"><img src="${urls[face]}" alt="${esc(BP_VIEWS[face])} artwork of the brochure, ${panels.length} panels"><div class="bp-fold-layer">${lines}</div></div>`
      + `<figcaption class="bp-labels${vertical ? ' bp-labels-v' : ''}" style="${vertical ? `height:${h}px` : ''}">${labels}</figcaption></figure>`;
    return;
  }
  // ---- 3D: one element per inside panel; front = inside artwork, back = the outside panel behind it ----
  const k = Math.min(availW * 0.88 / sheet.w, availH * 0.86 / sheet.h), model = brochurePV.model, axis = sheet.axis, nodes = model.nodes;
  const thick = Math.max(1.4, 0.45 * k), outside = layout.faces.outside.panels, count = nodes.length;
  const build = i => {
    const nd = nodes[i], p = nd.panel, w = p.mm.w * k, h = p.mm.h * k, back = outside[count - 1 - i];
    const el = document.createElement('div'); el.className = 'bp-node'; el.style.cssText = `width:${w}px;height:${h}px`;
    el.innerHTML = `<div class="bp-face bp-front" style="${brochureFaceBg(urls.inside, p, sheet)}"></div><div class="bp-face bp-back" style="${axis === 'x' ? 'transform:rotateY(180deg);' : 'transform:rotateX(180deg);'}${brochureFaceBg(urls.outside, back, sheet)}"></div>`;
    nd.el = el; nd.w = w; nd.h = h; return el;
  };
  const els = nodes.map((_, i) => build(i));
  nodes.forEach((nd, i) => {
    if (nd.parent == null) return;
    const par = nodes[nd.parent], el = els[i]; el.style.position = 'absolute';
    if (axis === 'x') { el.style.top = '0'; if (nd.side === 'after') { el.style.left = par.w + 'px'; el.style.transformOrigin = '0 50%'; } else { el.style.left = -nd.w + 'px'; el.style.transformOrigin = '100% 50%'; } }
    else { el.style.left = '0'; if (nd.side === 'after') { el.style.top = par.h + 'px'; el.style.transformOrigin = '50% 0'; } else { el.style.top = -nd.h + 'px'; el.style.transformOrigin = '50% 100%'; } }
    els[nd.parent].appendChild(el);
  });
  const rootNd = nodes[model.root], rootEl = els[model.root]; rootEl.style.position = 'absolute';
  const rootCenterMm = (axis === 'x' ? rootNd.panel.mm.x : rootNd.panel.mm.y) + rootNd.panel.lengthMm / 2;
  stage.className = 'bp-stage bp-stage-3d';
  stage.innerHTML = '<div class="bp-persp"><div class="bp-rig"></div></div>';
  const rig = stage.querySelector('.bp-rig'); rig.appendChild(rootEl);
  brochurePV.rig = { rig, nodes, els, k, thick, axis, rootCenterMm, rootW: rootNd.w, rootH: rootNd.h, length: sheet.length };
  stage.setAttribute('role', 'img'); stage.setAttribute('aria-label', `${BP_VIEWS[view]} 3D preview of the brochure`);
  applyBrochureFold();
}
function applyBrochureFold() {
  const r = brochurePV.rig; if (!r) return;
  const p = brochurePV.fold, theta = 180 * p, { nodes, els, axis, k, thick } = r;
  nodes.forEach((nd, i) => {
    if (nd.parent == null) return;
    const sf = nd.valley ? 1 : -1, deg = sf * theta, after = nd.side === 'after';
    const rot = axis === 'x' ? `rotateY(${after ? -deg : deg}deg)` : `rotateX(${after ? deg : -deg}deg)`;
    els[i].style.transform = `${rot} translateZ(${(nd.dz * thick * p).toFixed(2)}px)`;
  });
  // the sheet is centred when flat and the folded stack is centred when closed
  const shift = (1 - p) * (r.rootCenterMm - r.length / 2) * k;
  const root = els[brochurePV.model.root];
  if (axis === 'x') { root.style.left = (shift - r.rootW / 2) + 'px'; root.style.top = (-r.rootH / 2) + 'px'; }
  else { root.style.left = (-r.rootW / 2) + 'px'; root.style.top = (shift - r.rootH / 2) + 'px'; }
  const flip = brochurePV.flip ? 180 : 0;
  r.rig.style.transform = axis === 'x' ? `rotateX(${brochurePV.tilt}deg) rotateY(${brochurePV.yaw + flip}deg)` : `rotateY(${brochurePV.yaw}deg) rotateX(${brochurePV.tilt + flip}deg)`;
  const out = $('#bpFoldOut'); if (out) out.textContent = Math.round(p * 100) + '%';
}
(() => {
  const dialog = $('#brochurePreview'); if (!dialog) return;
  dialog.addEventListener('click', e => {
    if (e.target === dialog || e.target.closest('#brochurePreviewClose, #brochurePreviewClose2')) return closeBrochurePreview();
    const v = e.target.closest('[data-bp-view]');
    if (v) { const view = v.dataset.bpView; brochurePV.view = view; if (view === 'folded') brochurePV.fold = 1; else if (view === 'opened') brochurePV.fold = 0.3; brochurePV.flip = false; $('#bpFold').value = Math.round(brochurePV.fold * 100); renderBrochurePreview(); return; }
    if (e.target.closest('#bpFlip')) { brochurePV.flip = !brochurePV.flip; const rig = brochurePV.rig?.rig; if (rig) { rig.classList.add('bp-animate'); applyBrochureFold(); setTimeout(() => rig.classList.remove('bp-animate'), 500); } return; }
    if (e.target.closest('#brochurePreviewExport')) { closeBrochurePreview(); openExportStudio(); }
  });
  $('#bpFold').addEventListener('input', e => { brochurePV.fold = Number(e.target.value) / 100; applyBrochureFold(); });
  $('#bpYaw').addEventListener('input', e => { brochurePV.yaw = Number(e.target.value); applyBrochureFold(); });
  $('#bpLines').addEventListener('change', e => { brochurePV.lines = e.target.checked; renderBrochurePreview(); });
  let drag = null;   // drag the 3D stage to turn the brochure
  dialog.addEventListener('pointerdown', e => { if (!e.target.closest('.bp-stage-3d')) return; drag = { x: e.clientX, y: e.clientY, yaw: brochurePV.yaw, tilt: brochurePV.tilt }; });
  window.addEventListener('pointermove', e => {
    if (!drag || !brochurePV.rig) return;
    brochurePV.yaw = clamp(drag.yaw + (e.clientX - drag.x) * 0.4, -80, 80); brochurePV.tilt = clamp(drag.tilt - (e.clientY - drag.y) * 0.3, -40, 50);
    $('#bpYaw').value = Math.round(brochurePV.yaw); applyBrochureFold();
  });
  window.addEventListener('pointerup', () => { drag = null; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !dialog.hidden) closeBrochurePreview(); });
  if (window.ResizeObserver) { let t = 0; new ResizeObserver(() => { if (dialog.hidden || !brochurePV.urls) return; clearTimeout(t); t = setTimeout(renderBrochurePreview, 120); }).observe($('#bpStage')); }
  document.addEventListener('click', e => { const open = e.target.closest('#brochurePreviewBtn'); if (open) openBrochurePreview(open, brochurePV.view); });
})();

/* ---- Stage 6: print export ---- */
// Pixels are at the canvas' 150 DPI working scale; multiplier = dpi / 150. Very large sheets are capped (reported to the user).
function brochureExportScale(layout, dpi, area) {
  const w = area === 'bleed' ? layout.canvas.w : layout.trimPx.w, h = area === 'bleed' ? layout.canvas.h : layout.trimPx.h;
  const wanted = dpi / BROCHURE_BASE_DPI, cap = Math.min(16000 / Math.max(w, h), Math.sqrt(100e6 / (w * h)));
  const mult = Math.max(0.25, Math.min(wanted, cap));
  return { mult, dpi: Math.round(mult * BROCHURE_BASE_DPI), capped: mult < wanted - 0.001, outW: Math.round(w * mult), outH: Math.round(h * mult) };
}
function brochureExportPlan(layout, opts = {}) {
  const sides = opts.sides === 'outside' ? ['outside'] : opts.sides === 'inside' ? ['inside'] : ['outside', 'inside'];
  const bleedMm = (opts.bleed !== false && layout.bleedMm > 0) ? layout.bleedMm : 0, area = bleedMm > 0 ? 'bleed' : 'trim';
  const dpi = clamp(Number(opts.dpi) || 300, 72, 600), fmtName = opts.format || 'pdf';
  const marks = fmtName === 'pdf' && opts.marks !== false, markSpace = marks ? 5 : 0;
  const artW = layout.sheet.w + 2 * bleedMm, artH = layout.sheet.h + 2 * bleedMm;
  return { sides, bleedMm, area, dpi, marks, markSpace, artW, artH, pageW: artW + 2 * markSpace, pageH: artH + 2 * markSpace, scale: brochureExportScale(layout, dpi, area) };
}
function brochureFaceObjects(face) {
  const tag = face === 'inside' ? 'back' : 'front';
  return canvas.getObjects().filter(o => (o.fvBusinessCardSide || 'front') === tag && o.fvLayerVisible !== false);
}
function brochurePreflight(layout, plan) {
  const out = [], px = layout.pxPerMm, W = layout.canvas.w, H = layout.canvas.h, t = layout.trimPx, edge = 1.5;
  plan.sides.forEach(face => {
    const name = face === 'outside' ? 'Outside' : 'Inside', objects = brochureFaceObjects(face), panels = layout.faces[face].panels, folds = layout.faces[face].folds;
    if (!objects.length) { out.push(`${name} has no artwork, so that page will be blank.`); return; }
    let beyond = 0, atTrim = 0, crossFold = 0, unsafe = 0, lowRes = 0;
    objects.forEach(o => {
      const r = o.getBoundingRect(true, true), right = r.left + r.width, bottom = r.top + r.height;
      if (r.left < -1 || r.top < -1 || right > W + 1 || bottom > H + 1) beyond++;
      const area = r.width * r.height, backdrop = !!o.fvBrochureBg || area >= 0.8 * Math.min(t.w * t.h, layout.faces[face].panels.reduce((m, p) => Math.max(m, p.px.w * p.px.h), 0));
      if (layout.bleedMm > 0 && plan.bleedMm > 0 && !o.fvBrochureBg && area > 0.15 * t.w * t.h) {   // a large object that stops exactly at the trim edge leaves a white sliver when cut
        if ((Math.abs(r.left - t.x) < edge) || (Math.abs(right - (t.x + t.w)) < edge) || (Math.abs(r.top - t.y) < edge) || (Math.abs(bottom - (t.y + t.h)) < edge)) atTrim++;
      }
      if (!backdrop) {
        const m = 2 * px;
        if (folds.some(f => { const a = f.axis === 'x' ? r.left : r.top, b = f.axis === 'x' ? right : bottom; return a < f.px - m && b > f.px + m; })) crossFold++;
        const c = brochurePanelAtPx(layout, face, r.left + r.width / 2, r.top + r.height / 2), s = brochureSafeRectPx(layout, c);
        if (r.left < s.x - 1 || r.top < s.y - 1 || right > s.x + s.w + 1 || bottom > s.y + s.h + 1) unsafe++;
      }
      if (o.type === 'image' && o._element && o.width && o.height && (o._element.naturalWidth < o.width * (o.scaleX || 1) * 0.98 || o._element.naturalHeight < o.height * (o.scaleY || 1) * 0.98)) lowRes++;
    });
    if (beyond) out.push(`${name}: ${beyond} object(s) extend past the bleed edge (the excess is cut off).`);
    if (atTrim) out.push(`${name}: ${atTrim} large object(s) stop exactly at the trim edge. Extend them into the bleed so no white sliver shows after cutting.`);
    if (crossFold) out.push(`${name}: ${crossFold} object(s) cross a fold line. Text or faces across a fold can crease or be hard to read.`);
    if (unsafe) out.push(`${name}: ${unsafe} object(s) reach outside the safe margin of their panel and may be trimmed or hidden in the fold.`);
    if (lowRes) out.push(`${name}: ${lowRes} image(s) may be enlarged beyond their source resolution.`);
    objects.filter(o => o.fvQrConfig).forEach((o, i) => { const mm = o.getScaledWidth() / px; if (mm < 20) out.push(`${name}: QR code ${i + 1} is about ${mm.toFixed(1)} mm wide; 20 mm or larger is safer. Always scan-test a printed proof.`); });
  });
  if (layout.bleedMm === 0) out.push('This brochure has no bleed. Set a bleed (usually 3 mm) in Setup if your printer needs one.');
  else if (!plan.bleedMm) out.push('Bleed is switched off for this export; the artwork is cut exactly at the trim edge.');
  if (plan.scale.capped) out.push(`This sheet is very large, so the export is limited to about ${plan.scale.dpi} DPI.`);
  else if (plan.dpi < 300) out.push(`Exporting at ${plan.dpi} DPI; 300 DPI is recommended for print.`);
  return out;
}
const BROCHURE_DUPLEX_ADVICE = 'Print double-sided, flipping on the short edge';

function brochureAddFoldMarks(pdf, layout, face, plan) {   // short ticks in the slug area, outside the bleed, at every fold of this face
  const ms = plan.markSpace; if (!ms) return;
  const trimX = ms + plan.bleedMm, trimY = ms + plan.bleedMm, tw = layout.sheet.w, th = layout.sheet.h;
  pdf.setDrawColor(20, 20, 20); pdf.setLineWidth(0.15);
  layout.faces[face].folds.forEach(f => {
    if (f.axis === 'x') { const x = trimX + f.mm; pdf.line(x, ms - 3.4, x, ms - 1.4); pdf.line(x, plan.pageH - ms + 1.4, x, plan.pageH - ms + 3.4); }
    else { const y = trimY + f.mm; pdf.line(ms - 3.4, y, ms - 1.4, y); pdf.line(plan.pageW - ms + 1.4, y, plan.pageW - ms + 3.4, y); }
  });
  void tw; void th;
}
function brochureReferencePage(layout, face, canvasEl) {   // artwork + editor-style guides drawn on a copy; for checking only
  const mult = canvasEl.width / layout.canvas.w, c = canvasEl.getContext('2d'), t = layout.trimPx, fp = layout.faces[face];
  c.save(); c.scale(mult, mult);
  c.fillStyle = 'rgba(240,68,56,0.16)'; c.beginPath(); c.rect(0, 0, layout.canvas.w, layout.canvas.h); c.rect(t.x, t.y, t.w, t.h); c.fill('evenodd');
  c.setLineDash([]); c.lineWidth = 1.2; c.strokeStyle = 'rgba(76,58,220,0.65)'; fp.panels.forEach(p => c.strokeRect(p.px.x, p.px.y, p.px.w, p.px.h));
  c.setLineDash([8, 5]); c.lineWidth = 1.5; c.strokeStyle = '#00a86b'; fp.panels.forEach(p => { const s = brochureSafeRectPx(layout, p); c.strokeRect(s.x, s.y, s.w, s.h); });
  c.setLineDash([14, 8]); c.lineWidth = 2.5; c.strokeStyle = '#e8590c';
  fp.folds.forEach(f => { c.beginPath(); if (f.axis === 'x') { c.moveTo(f.px, t.y); c.lineTo(f.px, t.y + t.h); } else { c.moveTo(t.x, f.px); c.lineTo(t.x + t.w, f.px); } c.stroke(); });
  c.setLineDash([]); c.lineWidth = 1.6; c.strokeStyle = 'rgba(20,20,30,0.85)'; c.strokeRect(t.x, t.y, t.w, t.h);
  c.font = '600 13px Inter, Arial, sans-serif'; c.textBaseline = 'top';
  fp.panels.forEach(p => { const tw = c.measureText(p.label).width; c.fillStyle = 'rgba(255,255,255,0.9)'; c.fillRect(p.px.x + 6, p.px.y + 6, tw + 10, 20); c.fillStyle = '#3b2fc9'; c.fillText(p.label, p.px.x + 11, p.px.y + 11); });
  c.restore(); return canvasEl;
}
async function brochureBuildPdf(layout, plan, onProgress) {
  const { jsPDF } = window.jspdf, orient = plan.pageW >= plan.pageH ? 'l' : 'p';
  const pdf = new jsPDF({ orientation: orient, unit: 'mm', format: [plan.pageW, plan.pageH], compress: true });
  for (let i = 0; i < plan.sides.length; i++) {
    const face = plan.sides[i]; onProgress?.(face, i);
    await sleep(20);
    const c = brochureFaceCanvas(face, { multiplier: plan.scale.mult, area: plan.area });
    if (i > 0) pdf.addPage([plan.pageW, plan.pageH], orient);
    pdf.addImage(c.toDataURL('image/png'), 'PNG', plan.markSpace, plan.markSpace, plan.artW, plan.artH);
    c.width = c.height = 0;
    if (plan.marks) {
      addPdfCropMarks(pdf, plan.markSpace + plan.bleedMm, plan.markSpace + plan.bleedMm, layout.sheet.w, layout.sheet.h, plan.markSpace, plan.bleedMm, plan.pageW, plan.pageH);
      brochureAddFoldMarks(pdf, layout, face, plan);
      pdf.setFontSize(4.5); pdf.setTextColor(60); pdf.text(`${face === 'outside' ? 'OUTSIDE' : 'INSIDE'} · page ${i + 1}/${plan.sides.length} · ${layout.doc.format} · ${layout.sheet.w.toFixed(1)} × ${layout.sheet.h.toFixed(1)} mm trim · ${plan.bleedMm} mm bleed · ${BROCHURE_DUPLEX_ADVICE.toLowerCase()}`, plan.markSpace + 1, plan.pageH - 0.8);
    }
  }
  const trimTxt = `${layout.sheet.w.toFixed(1)} × ${layout.sheet.h.toFixed(1)} mm`;
  pdf.setProperties({ title: safeName(), creator: 'FlowvaEditor',
    subject: `Brochure · ${BROCHURE_FORMATS[layout.doc.format].label} · ${trimTxt} trim · ${plan.sides.join(' + ')} · ${plan.scale.dpi} DPI · RGB raster${plan.bleedMm ? ` · ${plan.bleedMm} mm bleed` : ''}${plan.marks ? ' · crop and fold marks' : ''}` });
  return pdf.output('blob');
}
async function brochureBuildReferencePdf(layout, plan) {
  const { jsPDF } = window.jspdf, head = 12, w = plan.artW, h = plan.artH + head, orient = w >= h ? 'l' : 'p';
  const pdf = new jsPDF({ orientation: orient, unit: 'mm', format: [w, h], compress: true });
  for (let i = 0; i < plan.sides.length; i++) {
    const face = plan.sides[i]; await sleep(20);
    const c = brochureReferencePage(layout, face, brochureFaceCanvas(face, { multiplier: 1, area: 'bleed' }));
    if (i > 0) pdf.addPage([w, h], orient);
    pdf.setFillColor(255, 255, 255); pdf.rect(0, 0, w, head, 'F'); pdf.setTextColor(30);
    pdf.setFontSize(9); pdf.text(`FOLD-GUIDE REFERENCE — NOT FOR PRINT · ${face === 'outside' ? 'Outside' : 'Inside'} · ${BROCHURE_FORMATS[layout.doc.format].label}`, 3, 5);
    pdf.setFontSize(6.5); pdf.setTextColor(90); pdf.text('Orange dashes: folds · Green dashes: safe margin · Blue: panels · Black: trim edge · Red tint: bleed. ' + BROCHURE_DUPLEX_ADVICE + '.', 3, 9.5);
    pdf.addImage(c.toDataURL('image/png'), 'PNG', 0, head, plan.artW, plan.artH); c.width = c.height = 0;
  }
  pdf.setProperties({ title: safeName() + ' fold-guide reference', subject: 'Reference only, not print artwork', creator: 'FlowvaEditor' });
  return pdf.output('blob');
}
function brochureSvgFor(layout, face, plan) {
  const t = layout.trimPx, region = plan.area === 'bleed' ? { x: 0, y: 0, width: layout.canvas.w, height: layout.canvas.h } : { x: t.x, y: t.y, width: t.w, height: t.h };
  const tag = face === 'inside' ? 'back' : 'front', objects = canvas.getObjects(), saved = objects.map(o => [o.visible, o.excludeFromExport]);
  objects.forEach(o => { const on = (o.fvBusinessCardSide || 'front') === tag && o.fvLayerVisible !== false; o.visible = on; o.excludeFromExport = !on; });
  try { return canvas.toSVG({ viewBox: region, width: plan.artW.toFixed(2) + 'mm', height: plan.artH.toFixed(2) + 'mm' }); }
  finally { objects.forEach((o, i) => { o.visible = saved[i][0]; if (saved[i][1] === undefined) delete o.excludeFromExport; else o.excludeFromExport = saved[i][1]; }); canvas.requestRenderAll(); }
}

/* Minimal store-only ZIP writer (no dependency): bundles a brochure's several files into ONE download. */
const ZIP_CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const zipCrc32 = u8 => { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = ZIP_CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
async function buildZipBlob(files) {   // files: [{ filename, blob }]
  const enc = new TextEncoder(), parts = [], central = []; let offset = 0;
  const d = new Date(), dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const f of files) {
    const data = new Uint8Array(await f.blob.arrayBuffer()), name = enc.encode(f.filename), crc = zipCrc32(data);
    const lh = new DataView(new ArrayBuffer(30)); lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
    lh.setUint16(10, dosTime, true); lh.setUint16(12, dosDate, true); lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
    parts.push(lh.buffer, name, data);
    const ch = new DataView(new ArrayBuffer(46)); ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
    ch.setUint16(12, dosTime, true); ch.setUint16(14, dosDate, true); ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true); ch.setUint32(42, offset, true);
    central.push(ch.buffer, name); offset += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((a, b) => a + (b.byteLength ?? b.length), 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end.buffer], { type: 'application/zip' });
}
async function exportBrochure(fmtName, options = {}) {
  const layout = getBrochureLayout(); if (!layout) throw new Error('Set up the brochure format before exporting.');
  const plan = brochureExportPlan(layout, { ...options, format: fmtName }), name = safeName(), files = [];
  endPreview(); canvas.discardActiveObject(); canvas.requestRenderAll(); await sleep(40);
  try {
    if (fmtName === 'pdf') {
      showBusy('Building print PDF…', 5);
      const blob = await brochureBuildPdf(layout, plan, (face, i) => showBusy(`Rendering ${face === 'outside' ? 'Outside' : 'Inside'} page…`, 10 + i * 40));
      files.push({ blob, mime: 'application/pdf', filename: `${name}.pdf` });
    } else if (fmtName === 'svg') {
      plan.sides.forEach(face => files.push({ blob: new Blob([brochureSvgFor(layout, face, plan)], { type: 'image/svg+xml;charset=utf-8' }), mime: 'image/svg+xml', filename: `${name}-${face}.svg` }));
    } else {
      const mime = fmtName === 'jpg' ? 'image/jpeg' : fmtName === 'webp' ? 'image/webp' : 'image/png', quality = clamp(Number(options.quality ?? 92), 60, 100) / 100;
      for (let i = 0; i < plan.sides.length; i++) {
        const face = plan.sides[i]; showBusy(`Rendering ${face === 'outside' ? 'Outside' : 'Inside'}…`, 10 + i * 40); await sleep(20);
        let c = brochureFaceCanvas(face, { multiplier: plan.scale.mult, area: plan.area });
        if (mime !== 'image/png') { const flat = document.createElement('canvas'); flat.width = c.width; flat.height = c.height; const x = flat.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, flat.width, flat.height); x.drawImage(c, 0, 0); c.width = c.height = 0; c = flat; }
        const blob = await new Promise(res => c.toBlob(res, mime, quality)); c.width = c.height = 0;
        if (!blob) throw new Error('This browser could not encode that image format. Choose PNG instead.');
        if (mime === 'image/webp' && blob.type !== 'image/webp') throw new Error('WebP encoding is not available in this browser. Choose PNG or JPEG instead.');
        files.push({ blob, mime: blob.type, filename: `${name}-${face}.${fmtName}` });
      }
    }
    if (options.guideRef) { showBusy('Building fold-guide reference…', 85); files.push({ blob: await brochureBuildReferencePdf(layout, plan), mime: 'application/pdf', filename: `${name}-fold-guide-reference.pdf` }); }
    if (files.length > 1) {   // one download instead of several: no "allow multiple downloads" prompt
      showBusy('Packaging files…', 92);
      const zip = await buildZipBlob(files);
      files.length = 0; files.push({ blob: zip, mime: 'application/zip', filename: `${name}-brochure-print-files.zip` });
    }
    hideBusy();
    download(files[0].blob, files[0].filename);
    toast(`Exported ${files[0].filename}`, 'ok');
    if (S.embedded) for (const f of files) await sendToMarketplace(f.blob, f.mime, f.filename, fmtName);
  } catch (e) {
    console.error(e); hideBusy(); canvas.requestRenderAll();
    toast(e.name === 'SecurityError' ? 'Export blocked: an image came from another website without permission (CORS). Upload it from your computer instead.' : (e.message || 'Export failed'), 'error');
  }
}

/* Export dialog behaviour for brochures (the dialog itself is the existing Export Studio). */
function updateBrochureStudio(format) {
  const fields = $('#brochureExportFields'), note = $('#studioSummaryNote'), layout = brochureDoc ? getBrochureLayout() : null;
  if (!layout) {
    if (fields) fields.hidden = true;
    note.textContent = 'This brochure has no fold-aware setup yet, so it exports as one flat sheet. Open Setup and choose "Set up brochure format" first; then trim size, bleed and the Outside/Inside pages are exported correctly.';
    return;
  }
  const isPdf = format === 'pdf', isSvg = format === 'svg', raster = ['png', 'jpg', 'webp'].includes(format), unit = layout.doc.unit;
  fields.hidden = false;
  ['rasterDimensions', 'transparentField', 'flyerPrintFields', 'businessCardPdfField', 'invitationPdfField'].forEach(id => { const n = $('#' + id); if (n) n.hidden = true; });
  $('#pdfDpiField').hidden = isSvg; $('#pdfDpiField span').textContent = 'Print resolution';
  $('#studioBrochureMarksWrap').hidden = !isPdf; $('#studioBrochureBleedWrap').hidden = layout.bleedMm <= 0;
  const plan = brochureExportPlan(layout, { format, sides: $('#studioBrochureSides').value, bleed: $('#studioBrochureBleed').checked, dpi: Number($('#studioDpi').value) || 300, marks: $('#studioBrochureMarks').checked });
  const pre = $('#flyerPreflight'); pre.hidden = false;
  const checks = brochurePreflight(layout, plan);   // advice only: never blocks the export, collapsed by default
  pre.innerHTML = checks.length
    ? `<details class="export-checks"><summary>Print tips (${checks.length}) — optional</summary><ul>${checks.map(item => `<li>${esc(item)}</li>`).join('')}</ul></details>`
    : '<p class="export-checks-ok">Ready to print.</p>';
  const n = plan.sides.length, mm = v => v.toFixed(1);
  $('#studioCanvasSize').textContent = `${layout.canvas.w} × ${layout.canvas.h} px (sheet + bleed)`;
  $('#studioOutputSize').textContent = isPdf ? `${mm(plan.pageW)} × ${mm(plan.pageH)} mm page · ${n} page${n > 1 ? 's' : ''} (Outside first)`
    : isSvg ? `${mm(plan.artW)} × ${mm(plan.artH)} mm · ${n} file${n > 1 ? 's' : ''}` : `${plan.scale.outW} × ${plan.scale.outH} px · ${n} file${n > 1 ? 's' : ''}`;
  $('#studioPrintSize').textContent = `${brochureFmtLen(layout.sheet.w, unit)} × ${brochureFmtLen(layout.sheet.h, unit)} trim${plan.bleedMm ? ` + ${plan.bleedMm} mm bleed` : ''}${isSvg ? '' : ` · ${plan.scale.dpi} DPI`}`;
  $('#studioBackground').textContent = 'Paper colour and artwork backgrounds included';
  note.textContent = (isPdf ? `Print PDF at the real physical size: page 1 is the Outside, page 2 the Inside${plan.marks ? ', with crop marks and fold marks outside the bleed' : ''}. ` : isSvg ? 'One SVG per side at the real physical size. ' : 'One image per side, cropped to the trim' + (plan.bleedMm ? ' plus bleed' : '') + '. ')
    + (plan.sides.length > 1 && !isPdf || $('#studioBrochureGuideRef').checked ? 'Several files are packed into one ZIP. ' : '') + `${BROCHURE_DUPLEX_ADVICE}. Fold lines, safe margins and other guides are never included` + ($('#studioBrochureGuideRef').checked ? ', except in the separate reference file you asked for.' : '.');
  void raster;
}

function currentTwoSidedPreset() {
  return activeCreatePreset?.id === 'business-card' || activeCreatePreset?.id === 'invitation' || isBrochureActive();
}
function currentDesignSide() {
  return activeCreatePreset?.id === 'invitation' ? activeInvitationSide : isBrochureActive() ? brochureSideTag() : activeBusinessCardSide;
}
function setCurrentDesignSide(side) {
  if (activeCreatePreset?.id === 'invitation') activeInvitationSide = side;
  else if (isBrochureActive()) activeBrochureSide = side === 'back' ? 'inside' : 'outside';
  else activeBusinessCardSide = side;
}
function applyBusinessCardSideVisibility() {
  if (isLetterheadActive() && letterDoc) { lhApplyView(); lhRenderPanel(); lhRenderDock(); return; }   // Letterhead pages use their own visibility rules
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
  renderBrochureBar();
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
  document.body.classList.toggle('brochure-active', (activeCreatePreset?.id === 'brochure-page' || activeCreatePreset?.id === 'brochure-bi-fold'));
  document.body.classList.toggle('letterhead-active', activeCreatePreset?.id === 'letterhead');
  lhOnWorkspaceContext();
  if ((activeCreatePreset?.id === 'brochure-page' || activeCreatePreset?.id === 'brochure-bi-fold') && $('.rail-btn.active')?.dataset.panel === 'templates' && !window.__brochureTabShown && !window.matchMedia('(max-width:900px)').matches) { window.__brochureTabShown = true; $('.rail-btn[data-panel="brochure"]')?.click(); }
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
$('#btnPublishTemplate')?.addEventListener('click', openPublishTemplate);
$('#closePublishTemplate')?.addEventListener('click', closePublishTemplate);
$('#cancelPublishTemplate')?.addEventListener('click', closePublishTemplate);
$('#publishTemplateModal')?.addEventListener('click', event => { if (event.target === $('#publishTemplateModal')) closePublishTemplate(); });
$('#publishTemplateForm')?.addEventListener('submit', publishEditableTemplate);
$('#btnAskDelvaEdit')?.addEventListener('click', () => {
  const target = window.opener || window.parent;
  if (S.embedded && target && target !== window && CONFIG.DELVA_ORIGIN) target.postMessage({ type: 'FLOWVA_DELVA_EDIT' }, CONFIG.DELVA_ORIGIN);
  else toast('Open this editor from DELVA AI to use edit commands.');
});
$('#btnDelva')?.addEventListener('click', () => {
  const target = window.opener || window.parent;
  if (S.embedded && target && target !== window && CONFIG.DELVA_ORIGIN) {
    target.postMessage({ type: 'FLOWVA_DELVA_OPEN' }, CONFIG.DELVA_ORIGIN);
  } else {
    window.open('https://flowvamarket.com/', '_blank', 'noopener');
    toast('Open Generate with DELVA AI from FlowvaMarket to start a secure signed-in session.');
  }
});
if (!CONFIG.BACKEND_ENABLED) $('#btnCloudSave').style.display = 'none';
$('#btnOpenProject').onclick = () => $('#projectInput').click();
$('#projectInput').onchange = async e => { const f = e.target.files[0]; if (f) { try { const raw = JSON.parse(await f.text()); const project = window.FlowvaProjectEngine ? FlowvaProjectEngine.unpackProject(raw) : raw; openProject(project); } catch (error) { toast(error.message || 'Invalid project file', 'error'); } } e.target.value = ''; };
$('#btnNew').onclick = () => {
  if (canvas.getObjects().length && !confirm('Start a new design? Unsaved changes will be lost.')) return;
  endPreview(); clearAll();
  activeBusinessCardSide = 'front';
  resizeCanvas(activeCreatePreset?.width || 1080, activeCreatePreset?.height || 1080);
  if (isBrochureActive()) { activeBrochureSide = 'outside'; activeBrochurePanelId = null; brochureDoc = null; applyBrochureDoc(brochureDefaultDoc(), { skipCommit: true }); }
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
// The workspace can change size without a window resize (side panels closing on phones, the project finishing
// its layout after opening, orientation changes). Re-fit then, but only a view that is still the automatic fit.
if (window.ResizeObserver) {
  let raf = 0, last = '';
  new ResizeObserver(() => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const key = scroller.clientWidth + 'x' + scroller.clientHeight + 'x' + canvas.getWidth() + 'x' + canvas.getHeight();
      if (key === last || isTypingInField(document.activeElement)) return;
      last = key; if (isFitted()) fitZoom();
    });
  }).observe(scroller);
}
window.addEventListener('flowva:project-opened', () => { [60, 350].forEach(ms => setTimeout(() => { if (isFitted()) fitZoom(); }, ms)); });

document.addEventListener('keydown', e => {
  const tag = (e.target.tagName || '').toLowerCase(), o = canvas.getActiveObject();
  if (['input', 'textarea', 'select'].includes(tag) || (o && o.isEditing)) return;
  const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if (mod && k === 'y') { e.preventDefault(); redo(); }
  else if (mod && k === 'c') { copy(); }
  else if (mod && k === 'v') { e.preventDefault(); paste(); }
  else if (mod && k === 'd') { e.preventDefault(); duplicate(); }
  else if (mod && k === 's') { e.preventDefault(); if (S.embedded && window.FlowvaAPI?.hasAccessToken?.()) saveToWorkspace(); else saveWorkingProject(); }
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

/* LETTERHEAD-BEGIN */
/* ---------------------------------------------------------------
   15. LETTERHEAD — master stationery + correspondence + multi-page flow
   Architecture (no second editor, no second canvas):
   • ONE Fabric canvas shows ONE page of the letter at a time. The page size comes from the Letterhead document.
   • MASTER stationery objects (role bg / hdr1 / hdrN / ftr / wm) exist ONCE and are shown or hidden per page
     (first-page header on page 1, continuation header on pages 2+, footer + watermark on every page). They are never copied per page.
   • LETTER objects: correspondence fields (role "field"), the letter body (role "body": one real text box per page)
     and anything else the user adds in Letter mode (role "content", belongs to the page it was added on).
   • The body is stored once (letterDoc.body). A pagination pass measures the wrapped text with Fabric itself and
     carries it onto continuation pages; the closing block follows the last line. Nothing is clipped.
   • Mode "letter" locks every master object; mode "stationery" unlocks them and locks the letter instead.
---------------------------------------------------------------- */
const LH_PPM = 150 / 25.4, LH_PT = 150 / 72;     // canvas pixels per mm / per typographic point (150 DPI working resolution)
const LH_PAPERS = {
  A4: { label: 'A4', w: 210, h: 297 }, A5: { label: 'A5', w: 148, h: 210 },
  Letter: { label: 'US Letter', w: 215.9, h: 279.4 }, Legal: { label: 'US Legal', w: 215.9, h: 355.6 }, Custom: { label: 'Custom' },
};
const LH_LIMITS = { minMm: 100, maxMm: 500 };
const LH_MASTER = ['bg', 'hdr1', 'hdrN', 'ftr', 'wm'];
const LH_ZONES = [
  { id: 'hdr1', label: 'First-page header', page: 1, note: 'The top of page 1 only: usually the logo, business name and contact details. Shows page 1.' },
  { id: 'hdrN', label: 'Continuation header', page: 2, note: 'The top of page 2 and every later page: usually something smaller, like the name and a thin line. Shows a sample page 2.' },
  { id: 'ftr', label: 'Footer (every page)', page: null, note: 'The bottom of every page: address, website, page number.' },
  { id: 'bg', label: 'Background (every page)', page: null, note: 'Shapes and colour bands behind everything, repeated on every page. Watermarks have their own section below.' },
];
function lhToday() { try { return new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); } catch { return ''; } }
const LH_FIELD_DEFS = [
  { ph: 'Your name\nYour address\nCity, postcode', key: 'sender', label: 'Sender details', where: 'open', align: 'right', text: 'Alex Morgan\n24 Harbour Road\nCape Town, 8001' },
  { ph: lhToday(), key: 'date', label: 'Date', where: 'open', text: '6 December 2026' },
  { ph: 'Our ref: ', key: 'reference', label: 'Reference number', where: 'open', text: 'Our ref: AM/2026/014' },
  { ph: 'Recipient name\nPosition', key: 'recipient', label: 'Recipient name', where: 'open', text: 'Ms. Jordan Lee\nOperations Director', gapAfter: 0 },
  { ph: 'Company name\nStreet address\nCity, postcode', key: 'address', label: 'Recipient address', where: 'open', text: 'Brightwater Holdings\n118 Market Street\nJohannesburg, 2001', gapAfter: 7 },
  { ph: 'Subject', key: 'subject', label: 'Subject', where: 'open', text: 'Proposal for partnership services', weight: 'bold' },
  { ph: 'Dear …,', key: 'greeting', label: 'Greeting', where: 'open', text: 'Dear Ms. Lee,' },
  { ph: 'Yours sincerely,', key: 'closing', label: 'Closing', where: 'close', text: 'Yours sincerely,' },
  { key: 'signature', label: 'Signature space', where: 'close', kind: 'line' },
  { ph: 'Your name', key: 'name', label: "Sender's name", where: 'close', text: 'Alex Morgan', weight: 'bold', gapAfter: 0 },
  { ph: 'Your position', key: 'position', label: "Sender's position", where: 'close', text: 'Managing Director', gapAfter: 7 },
  { ph: 'Enclosures: ', key: 'enclosures', label: 'Enclosures', where: 'close', text: 'Enclosures: Service overview; Fee schedule', gapAfter: 1.5 },
  { ph: 'CC: ', key: 'cc', label: 'CC recipients', where: 'close', text: 'CC: Finance Department' },
];
const LH_SAMPLE_BODY = 'Thank you for taking the time to meet with us last week. It was a pleasure to learn more about your plans for the coming year and about the priorities your team has set.\n\nAs discussed, we would be glad to support you with a clear, practical programme of work. In summary, our proposal covers three areas: a short discovery phase, a delivery plan agreed with your team, and regular progress reviews so that everyone stays informed.\n\nThe enclosed documents set out the scope, the timeline and the fees in more detail. Please read them at your convenience and let me know if you would like to adjust anything. I am happy to arrange a call to answer questions.';
const LH_SAMPLE_MORE = '\n\nWe would also like to explain how we normally work with new clients. Every engagement starts with a short conversation to confirm goals, constraints and the people who will be involved. We then agree a plan with clear milestones, so that you always know what is happening and what comes next.\n\nCommunication matters to us. You will have a single point of contact, a short written update at the end of each week and access to the team whenever a decision is needed. If circumstances change, we will say so early and propose options.\n\nQuality is checked at each milestone before anything is shared with you. Where the work depends on information from your side, we will list exactly what is needed and by when, so that nothing waits unnecessarily.\n\nFinally, we would be delighted to continue the conversation in person. Our offices are open Monday to Friday, and we can also visit you on site if that is easier.\n\nThank you again for your time and for considering us.';

const lhChunkMem = new WeakMap();                             // body chunk -> the text it had when last laid out
const LH_FONT_STACKS = ['Inter', 'Lato', 'Open Sans', 'Cabin', 'Roboto Slab', 'EB Garamond', 'Liberation Serif', 'DejaVu Serif'];

function isLetterheadActive() { return activeCreatePreset?.id === 'letterhead'; }
function lhDefaultDoc() {
  return {
    v: 1, paper: 'A4', orientation: 'portrait', custom: { w: 210, h: 297 },
    margins: { top: 15, right: 22, bottom: 12, left: 22 },
    headerFirstMm: 46, headerContMm: 24, contHeader: true, footerMm: 22, gapMm: 8,
    fieldGapMm: 4.5, signatureMm: 16,
    pageNum: { on: true, fmt: 'Page {n} of {N}', skipFirst: true },
    fields: Object.fromEntries(LH_FIELD_DEFS.map(f => [f.key, !['sender', 'enclosures', 'cc'].includes(f.key)])),
    body: LH_SAMPLE_BODY,
    type: { fontFamily: 'Inter', fontSize: round(10.5 * LH_PT, 2), lineHeight: 1.5, fill: '#1f2430', textAlign: 'left', fontWeight: 'normal', fontStyle: 'normal', charSpacing: 0 },
    brand: { primary: '#1e3a8a', secondary: '#64748b', accent: '#c9a227' },
    info: { name: 'Northwind & Partners', slogan: 'Clear advice. Steady progress.', address: '24 Harbour Road, Cape Town, 8001', phone: '+27 21 555 0142', email: 'hello@northwind.example', website: 'www.northwind.example', social: '@northwindpartners' },
    wm: { on: false, kind: 'text', text: 'CONFIDENTIAL', opacity: 0.07, size: 70, angle: -30, place: 'diagonal', firstOnly: false },
    pattern: { kind: 'none', color: '#94a3b8', opacity: 0.18 },
    template: null, guides: true,
  };
}
function lhNormalizeDoc(raw) {
  const base = lhDefaultDoc(), d = { ...base, ...(raw || {}) };
  ['custom', 'margins', 'pageNum', 'fields', 'type', 'brand', 'info', 'wm', 'pattern'].forEach(k => { d[k] = { ...base[k], ...((raw && raw[k]) || {}) }; });
  if (!LH_PAPERS[d.paper]) d.paper = 'A4';
  if (d.orientation !== 'landscape') d.orientation = 'portrait';
  d.custom.w = clamp(Number(d.custom.w) || 210, LH_LIMITS.minMm, LH_LIMITS.maxMm); d.custom.h = clamp(Number(d.custom.h) || 297, LH_LIMITS.minMm, LH_LIMITS.maxMm);
  ['top', 'right', 'bottom', 'left'].forEach(k => { d.margins[k] = clamp(Number(d.margins[k]) || 0, 5, 60); });
  d.headerFirstMm = clamp(Number(d.headerFirstMm) || 0, 0, 120); d.headerContMm = clamp(Number(d.headerContMm) || 0, 0, 80);
  d.footerMm = clamp(Number(d.footerMm) || 0, 0, 80); d.gapMm = clamp(Number(d.gapMm) || 0, 0, 30);
  d.fieldGapMm = clamp(Number(d.fieldGapMm) || 0, 0, 20); d.signatureMm = clamp(Number(d.signatureMm) || 0, 0, 60);
  d.contHeader = d.contHeader !== false; d.body = typeof d.body === 'string' ? d.body : '';
  return d;
}
/* ---- geometry (pure: unit-testable) ---- */
function lhPageMm(d) {
  const p = d.paper === 'Custom' ? d.custom : LH_PAPERS[d.paper];
  return d.orientation === 'landscape' ? { w: Math.max(p.w, p.h), h: Math.min(p.w, p.h) } : { w: Math.min(p.w, p.h), h: Math.max(p.w, p.h) };
}
function lhGeometry(d) {
  const mm = lhPageMm(d), W = Math.round(mm.w * LH_PPM), H = Math.round(mm.h * LH_PPM), m = d.margins, g = d.gapMm * LH_PPM;
  const ml = m.left * LH_PPM, mr = m.right * LH_PPM, mt = m.top * LH_PPM, mb = m.bottom * LH_PPM;
  const bottom = H - Math.max(mb, d.footerMm > 0 ? d.footerMm * LH_PPM + g : 0);
  return {
    mm, W, H, x: ml, w: Math.max(40, W - ml - mr), bottom,
    top1: Math.max(mt, d.headerFirstMm > 0 ? d.headerFirstMm * LH_PPM + g : 0),
    topN: Math.max(mt, d.contHeader && d.headerContMm > 0 ? d.headerContMm * LH_PPM + g : 0),
    print: 5 * LH_PPM,                                   // 5 mm: typical unprintable edge of an office printer
  };
}
/* Wrapped-line offsets inside the original text. Fabric drops the single space / newline at each wrap point. */
function lhLineOffsets(text, lines) {
  const out = []; let pos = 0;
  for (const ln of lines) {
    let s = pos; if (!text.startsWith(ln, pos)) { const k = text.indexOf(ln, pos); if (k >= 0) s = k; }
    const e = s + ln.length; out.push([s, e]); pos = e;
    if (pos < text.length && (text[pos] === ' ' || text[pos] === '\n')) pos++;
  }
  return out;
}
/* Greedy page filling. heights[i] = height of wrapped line i; mult = the font's lineHeight (the last line of a block has no leading).
   caps[p] = usable height of page p+1. Returns [{from,to}] (to exclusive); pages never get more lines than fit. */
function lhFillPages(heights, mult, caps, isBlank) {
  const n = heights.length, pre = [0]; heights.forEach(h => pre.push(pre[pre.length - 1] + h));
  const span = (i, j) => pre[j] - pre[i] + heights[j] / mult;          // lines i..j inclusive
  const pages = []; let i = 0;
  while (i < n) {
    if (pages.length) while (i < n - 1 && isBlank(i)) i++;                  // never start a continuation page with an empty line
    const cap = caps(pages.length); let j = i;
    while (j + 1 < n && span(i, j + 1) <= cap) j++;
    if (n - (j + 1) === 1 && j - i >= 2) j--;                              // no single widow line alone on the next page
    pages.push({ from: i, to: j + 1, h: span(i, j) }); i = j + 1;
  }
  return pages;
}
function lhBodyProps(d) { const t = d.type; return { fontFamily: t.fontFamily, fontSize: t.fontSize, lineHeight: t.lineHeight, fontWeight: t.fontWeight, fontStyle: t.fontStyle, charSpacing: t.charSpacing, textAlign: t.textAlign, fill: t.fill }; }
let lhMeasurer = null;
function lhMeasure(text, width, props) {
  if (!lhMeasurer) lhMeasurer = new fabric.Textbox('x', { objectCaching: false, splitByGrapheme: false });
  lhMeasurer.set({ ...props, text, width }); lhMeasurer.initDimensions();
  return lhMeasurer;
}
/* ---- objects ---- */
function lhFieldDef(key) { return LH_FIELD_DEFS.find(f => f.key === key); }
function lhObjectsByRole(role) { return canvas.getObjects().filter(o => o.fvLhRole === role); }
function lhField(key) { return canvas.getObjects().find(o => o.fvLhRole === 'field' && o.fvLhField === key); }
function lhBodyChunks() { return canvas.getObjects().filter(o => o.fvLhRole === 'body').sort((a, b) => (a.fvLhPage || 1) - (b.fvLhPage || 1)); }
function lhNewField(def) {
  const d = letterDoc, tp = d.type;
  let o;
  if (def.kind === 'line') o = new fabric.Rect({ width: 60 * LH_PPM, height: Math.max(1.5, 0.3 * LH_PPM), fill: '#8b93a3', objectCaching: false });
  else o = new fabric.Textbox((d.blank ? (def.ph ?? def.text) : def.text) || '', { width: 100, fontFamily: tp.fontFamily, fontSize: tp.fontSize, lineHeight: tp.lineHeight < 1.3 ? tp.lineHeight : 1.35,
    fill: tp.fill, fontWeight: def.weight || 'normal', textAlign: def.align || 'left', splitByGrapheme: false, objectCaching: false });
  Object.assign(o, { fvLhRole: 'field', fvLhField: def.key, fvName: def.label, fvLhPage: def.where === 'open' ? 1 : 1 });
  return o;
}
function lhNewChunk(page) {
  const o = new fabric.Textbox('', { width: 100, splitByGrapheme: false, objectCaching: false, ...lhBodyProps(letterDoc) });
  Object.assign(o, { fvLhRole: 'body', fvLhPage: page, fvName: 'Letter body', fvLhSep: '' });
  return o;
}
function lhEnsureObjects() {
  LH_FIELD_DEFS.forEach(def => { if (!lhField(def.key)) canvas.add(lhNewField(def)); });
  if (!lhBodyChunks().length) canvas.add(lhNewChunk(1));
}
function lhFieldVisible(key) { const o = lhField(key); return !!o && letterDoc.fields[key] !== false; }
/* ---- the layout engine ---- */
function lhRelayout(opts = {}) {
  if (!letterDoc || lhBusy || !isLetterheadActive()) return false;
  lhBusy = true; const d = letterDoc, editing = opts.editing === false ? null : (canvas.getActiveObject()?.isEditing ? canvas.getActiveObject() : null);
  let result = null;
  try {
    lhEnsureObjects();
    const geo = lhGeometry(d), ppm = LH_PPM;
    // 0. body text: if the user typed in a page's text box, the chunks (text + stored separators) are the truth.
    let chunks = lhBodyChunks(), globalPos = null;
    const changed = chunks.find(c => lhChunkMem.has(c) && lhChunkMem.get(c) !== c.text);
    if (changed) {
      const startOfChanged = chunks.slice(0, chunks.indexOf(changed)).reduce((s, c) => s + (lhChunkMem.get(c) ?? c.text).length + (c.fvLhSep || '').length, 0);
      d.body = chunks.map(c => c.text + (c.fvLhSep || '')).join('');
      if (editing === changed) globalPos = startOfChanged + (changed.selectionStart ?? changed.text.length);
    }
    if (opts.captureFrom) { const c = opts.captureFrom, t = d.type; ['fontFamily', 'fontSize', 'lineHeight', 'fontWeight', 'fontStyle', 'charSpacing', 'textAlign', 'fill'].forEach(k => { if (c[k] != null) t[k] = c[k]; }); }
    // 1. fields: width, order, positions on page 1 (opening block)
    const gap = d.fieldGapMm * ppm, openDefs = LH_FIELD_DEFS.filter(f => f.where === 'open'), closeDefs = LH_FIELD_DEFS.filter(f => f.where === 'close');
    LH_FIELD_DEFS.forEach(def => {
      const o = lhField(def.key); o.fvLhHidden = d.fields[def.key] === false;
      if (def.kind === 'line') return;
      o.set({ width: geo.w, left: geo.x }); o.initDimensions();
    });
    let y = geo.top1; const placed = [];
    openDefs.forEach(def => { if (!lhFieldVisible(def.key)) return; const o = lhField(def.key); o.set({ left: geo.x, top: y, fvLhPage: 1 }); o.setCoords(); y += o.getScaledHeight() + (def.gapAfter != null ? def.gapAfter * ppm : gap); placed.push(o); });
    const bodyTop1 = y;
    // closing block height (positions are set after the body is laid out)
    const closeItems = closeDefs.filter(f => lhFieldVisible(f.key));
    const closeH = closeItems.reduce((s, def, i) => {
      const o = lhField(def.key); let h = def.kind === 'line' ? d.signatureMm * ppm : o.getScaledHeight();
      return s + h + (i < closeItems.length - 1 ? (def.kind === 'line' ? 1.5 * ppm : (def.gapAfter != null ? def.gapAfter * ppm : gap)) : 0);
    }, 0);
    // 2. paginate the body
    const props = lhBodyProps(d), mt = lhMeasure(d.body, geo.w, props), lines = mt.textLines.slice();
    const offs = lhLineOffsets(d.body, lines), heights = lines.map((_, i) => mt.getHeightOfLine(i));
    const cap1 = Math.max(10, geo.bottom - bodyTop1), capN = Math.max(10, geo.bottom - geo.topN), blank = i => lines[i] === '' ;
    let pages = d.body.length ? lhFillPages(heights, d.type.lineHeight || 1, p => p === 0 ? cap1 : capN, blank) : [];
    let closePage = 1, closeTop = bodyTop1;
    const closeGap = 6 * ppm;
    if (pages.length) {
      const last = pages[pages.length - 1], capLast = pages.length === 1 ? cap1 : capN, hasClose = closeItems.length > 0;
      if (hasClose && last.h + closeGap + closeH > capLast) {
        // keep the sign-off with the last lines of the letter: move up to 2 lines to a new page, never leave a single line behind
        const move = last.to - last.from >= 5 ? 2 : last.to - last.from >= 4 ? 1 : 0;
        const spanH = (a, b) => heights.slice(a, b).reduce((s, h) => s + h, 0) - heights[b - 1] + heights[b - 1] / (d.type.lineHeight || 1);
        if (move) { const nl = { from: last.to - move, to: last.to }; last.to -= move; last.h = spanH(last.from, last.to); nl.h = spanH(nl.from, nl.to); pages.push(nl); }
        else pages.push({ from: lines.length, to: lines.length, h: 0, closingOnly: true });
      }
      const lp = pages[pages.length - 1]; closePage = pages.length; closeTop = (closePage === 1 ? bodyTop1 : geo.topN) + (lp.closingOnly ? 0 : lp.h + closeGap);
    }
    // 3. body chunks: one text box per page
    const pageCount = Math.max(1, pages.length);
    chunks = lhBodyChunks(); chunks.slice(Math.max(1, pages.filter(p => !p.closingOnly).length)).forEach(c => canvas.remove(c));
    const bodyPages = pages.filter(p => !p.closingOnly);
    bodyPages.forEach((pg, k) => {
      const c = chunks[k] || lhNewChunk(k + 1); if (!chunks[k]) canvas.add(c);
      const start = offs[pg.from][0], end = offs[pg.to - 1][1], nextStart = bodyPages[k + 1] ? offs[bodyPages[k + 1].from][0] : d.body.length;
      c.set({ ...props, text: d.body.slice(start, end), fvLhSep: d.body.slice(end, nextStart), fvLhPage: k + 1, fvLhStart: start, width: geo.w, left: geo.x, top: k === 0 ? bodyTop1 : geo.topN, fvName: 'Letter body · page ' + (k + 1) });
      c.initDimensions(); c.setCoords(); lhChunkMem.set(c, c.text);
    });
    if (!bodyPages.length) { const c = chunks[0] || lhNewChunk(1); if (!chunks[0]) canvas.add(c); c.set({ ...props, text: '', fvLhSep: '', fvLhPage: 1, width: geo.w, left: geo.x, top: bodyTop1, fvName: 'Letter body · page 1' }); c.initDimensions(); lhChunkMem.set(c, ''); chunks.slice(1).forEach(x => canvas.remove(x)); }
    // 4. closing block on the last page
    let cy = closeTop;
    closeItems.forEach((def, i) => {
      const o = lhField(def.key); o.set({ left: geo.x, top: cy, fvLhPage: closePage }); o.setCoords();
      const h = def.kind === 'line' ? d.signatureMm * ppm : o.getScaledHeight();
      if (def.kind === 'line') o.set({ top: cy + h - o.getScaledHeight() });
      cy += h + (def.kind === 'line' ? 1.5 * ppm : (def.gapAfter != null ? def.gapAfter * ppm : gap));
    });
    LH_FIELD_DEFS.forEach(def => { const o = lhField(def.key); if (!lhFieldVisible(def.key)) o.fvLhPage = def.where === 'open' ? 1 : closePage; });
    d.pageCount = pageCount; d.closePage = closePage;
    result = { pageCount, closePage, globalPos };
    // 5. caret follows the text when it flows onto another page while typing
    if (editing && globalPos != null) lhPlaceCaret(editing, globalPos);
  } finally { lhBusy = false; }
  lhView.page = clamp(lhView.page, 1, lhMaxPage());
  lhApplyView(); lhLastSig = lhSignature();
  canvas.requestRenderAll();
  if (!opts.quiet) { renderLayers(); lhRenderPanel(); }
  if (!opts.noCommit) commit();
  return result;
}
function lhPlaceCaret(prev, globalPos) {
  const chunks = lhBodyChunks(); let acc = 0, target = chunks[chunks.length - 1], local = target.text.length;
  for (const c of chunks) { const len = c.text.length, sep = (c.fvLhSep || '').length; if (globalPos <= acc + len) { target = c; local = Math.max(0, globalPos - acc); break; } if (globalPos < acc + len + sep) { const nx = chunks[chunks.indexOf(c) + 1]; target = nx || c; local = nx ? 0 : len; break; } acc += len + sep; }
  if (target === prev) { prev.hiddenTextarea && (prev.hiddenTextarea.value = prev.text); prev.selectionStart = prev.selectionEnd = Math.min(local, prev.text.length); prev.dirty = true; return; }
  const page = target.fvLhPage || 1;
  canvas.discardActiveObject(); lhView.page = page; lhApplyView();
  canvas.setActiveObject(target); target.enterEditing(); target.selectionStart = target.selectionEnd = Math.min(local, target.text.length);
  if (target.hiddenTextarea) { target.hiddenTextarea.value = target.text; target.hiddenTextarea.selectionStart = target.hiddenTextarea.selectionEnd = Math.min(local, target.text.length); }
}
function lhMaxPage() { return Math.max(1, letterDoc?.pageCount || 1, lhView.mode === 'stationery' ? 2 : 1); }
function lhSignature() {
  if (!letterDoc) return '';
  const d = letterDoc, o = canvas.getObjects().filter(x => x.fvLhRole === 'field' || x.fvLhRole === 'body').map(x => [x.fvLhRole, x.fvLhField || x.fvLhPage, x.text, x.fontSize, x.fontFamily, x.lineHeight, x.fontWeight, x.fontStyle, x.charSpacing, x.textAlign, Math.round(x.getScaledHeight())].join('~'));
  return [d.margins.top, d.margins.right, d.margins.bottom, d.margins.left, d.headerFirstMm, d.headerContMm, d.contHeader, d.footerMm, d.gapMm, d.fieldGapMm, d.signatureMm, d.paper, d.orientation, d.custom.w, d.custom.h, JSON.stringify(d.fields), JSON.stringify(d.type)].join('|') + '#' + o.join('¦');
}
function lhScheduleCheck() {
  if (!letterDoc || lhBusy || S.restoring || !isLetterheadActive()) return;
  clearTimeout(lhCheckTimer);
  lhCheckTimer = setTimeout(() => { if (lhSignature() !== lhLastSig) lhRelayout({ captureFrom: lhStyleSource() }); }, 320);
}
/* The body text box whose style the user just changed (selected body chunk) becomes the style of every page. */
function lhStyleSource() { const a = canvas.getActiveObject(); return a && a.fvLhRole === 'body' && !a.isEditing ? a : null; }
/* ---- visibility, locking and page numbers ---- */
function lhRuleVisible(o, page) {
  const d = letterDoc, role = o.fvLhRole || 'content';
  switch (role) {
    case 'bg': return true;
    case 'wm': return d.wm.on && !(d.wm.firstOnly && page > 1);
    case 'hdr1': return page === 1;
    case 'hdrN': return page > 1 && d.contHeader;
    case 'ftr': return o.fvLhPageNum ? d.pageNum.on && !(d.pageNum.skipFirst && page === 1) : true;
    case 'field': return !o.fvLhHidden && (o.fvLhPage || 1) === page;
    default: return (o.fvLhPage || 1) === page;
  }
}
function lhPageText(tpl, page) { return String(tpl || 'Page {n} of {N}').replace(/\{n\}/g, page).replace(/\{N\}/g, Math.max(letterDoc?.pageCount || 1, page)); }
function lhApplyView(page = lhView.page) {
  if (!letterDoc) return;
  const stationery = lhView.mode === 'stationery';
  canvas.getObjects().forEach(o => {
    const master = LH_MASTER.includes(o.fvLhRole);
    const vis = lhRuleVisible(o, page) && o.fvLayerVisible !== false;
    o.visible = vis;
    const editable = vis && (stationery ? master : !master) && !(o.fvLhRole === 'field' && o.fvLhHidden);
    o.selectable = editable; o.evented = editable; o.hoverCursor = editable ? 'move' : 'default';
    if (o.fvLhPageNum && vis) { const t = lhPageText(o.fvLhTpl, page); if (o.text !== t) { o.set('text', t); o.initDimensions?.(); o.dirty = true; } }
  });
  const a = canvas.getActiveObject(); if (a && (!a.visible || !a.selectable)) canvas.discardActiveObject();
}
function lhObjectInEditSet(o) {
  if (!o || !letterDoc) return false;
  const master = LH_MASTER.includes(o.fvLhRole), vis = lhRuleVisible(o, lhView.page);
  return vis && (lhView.mode === 'stationery' ? master : !master) && !(o.fvLhRole === 'field' && o.fvLhHidden);
}
function lhGoto(page, { keepSelection = false } = {}) {
  if (!letterDoc) return;
  page = clamp(Math.round(page), 1, lhMaxPage()); if (!keepSelection) canvas.discardActiveObject();
  lhView.page = page;
  if (lhView.mode === 'stationery') lhView.zone = page > 1 && lhView.zone === 'hdr1' ? 'hdrN' : page === 1 && lhView.zone === 'hdrN' ? 'hdr1' : lhView.zone;
  lhApplyView(); canvas.requestRenderAll(); renderLayers(); renderProps(); lhRenderPanel();
}
function lhSetMode(mode, zone) {
  if (!letterDoc || !['letter', 'stationery'].includes(mode)) return;
  canvas.discardActiveObject(); lhView.mode = mode;
  if (mode === 'stationery') { lhView.zone = zone || lhView.zone || 'hdr1'; lhView.page = lhView.zone === 'hdrN' ? 2 : Math.min(lhView.page, lhMaxPage()); if (lhView.zone === 'hdr1') lhView.page = 1; }
  else lhView.page = clamp(lhView.page, 1, lhMaxPage());
  if (mode === 'stationery') { const el = document.querySelector('details[data-sec="elements"]'); if (el) el.open = true; }
  lhApplyView(); canvas.requestRenderAll(); renderLayers(); renderProps(); lhRenderPanel(); lhRenderDock();
}
function lhSetZone(zone) { lhSetMode('stationery', zone); }
/* A new object belongs to the zone being edited (stationery mode) or to the page being written (letter mode). */
function lhTagNewObject(o) {
  if (!letterDoc || S.restoring || o.fvLhRole) return;
  if (lhView.mode === 'stationery') o.fvLhRole = lhView.zone || 'hdr1';
  else { o.fvLhRole = 'content'; o.fvLhPage = lhView.page; }
  if (o.fvLayerVisible == null) o.fvLayerVisible = true;
}
/* ---- document application, brand data, logo, watermark, pattern, stacking ---- */
const lhFileToDataUrl = file => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error('Could not read that file.')); r.readAsDataURL(file); });
const lhImageFrom = url => new Promise((res, rej) => fabric.Image.fromURL(url, img => img && img.width ? res(img) : rej(new Error('That image could not be opened.'))));
function lhContextLabel() {
  if (!isLetterheadActive() || !letterDoc) return null;
  const d = letterDoc, mm = lhPageMm(d), n = d.pageCount || 1;
  return `${d.paper === 'Custom' ? 'Custom' : LH_PAPERS[d.paper].label} ${d.orientation} · ${round(mm.w, 1)} × ${round(mm.h, 1)} mm · ${n} page${n > 1 ? 's' : ''}`;
}
function lhAlignFrame(o) {
  if (!isLetterheadActive() || !letterDoc || !o) return null;
  const d = letterDoc, g = lhGeometry(d), role = o.fvLhRole || 'content', ppm = LH_PPM;
  if (role === 'hdr1') return { x: g.x, y: 0, w: g.w, h: d.headerFirstMm * ppm };
  if (role === 'hdrN') return { x: g.x, y: 0, w: g.w, h: d.headerContMm * ppm };
  if (role === 'ftr') return { x: g.x, y: g.H - d.footerMm * ppm, w: g.w, h: d.footerMm * ppm };
  if (LH_MASTER.includes(role)) return { x: g.x, y: 0, w: g.w, h: g.H };
  const top = (o.fvLhPage || 1) === 1 ? g.top1 : g.topN;
  return { x: g.x, y: top, w: g.w, h: g.bottom - top };
}
/* brand text */
function lhBrandText(key, o) {
  const i = letterDoc.info, v = f => (i[f] || '').trim();
  let t;
  switch (key) {
    case 'contact': t = [v('address'), v('phone'), v('email'), v('website'), v('social')].filter(Boolean).join('\n'); break;
    case 'contactLine': t = [v('phone'), v('email'), v('website')].filter(Boolean).join('   •   '); break;
    case 'addressLine': t = [v('address'), v('phone')].filter(Boolean).join('   •   '); break;
    case 'phoneEmail': t = [v('phone'), v('email')].filter(Boolean).join('\n'); break;
    case 'webSocial': t = [v('website'), v('social')].filter(Boolean).join('\n'); break;
    default: t = v(key);
  }
  return o?.fvLhJoin === 'upper' ? t.toUpperCase() : t;
}
const LH_BRAND_COMPOSITE = ['contact', 'contactLine', 'addressLine', 'phoneEmail', 'webSocial'];
function lhEachObject(fn) { canvas.getObjects().forEach(o => { fn(o); if (o.type === 'group') o.getObjects().forEach(fn); }); }
function lhApplyBrandInfo() {
  if (!letterDoc) return;
  canvas.getObjects().forEach(o => {
    if (!o.fvLhBrandField || !LH_MASTER.includes(o.fvLhRole)) return;
    const t = lhBrandText(o.fvLhBrandField, o); if (o.text !== t) { o.set('text', t); o.initDimensions?.(); o.dirty = true; o.setCoords(); }
  });
  canvas.requestRenderAll();
}
function lhApplyBrandColors() {
  if (!letterDoc) return;
  lhEachObject(o => {
    if (!o.fvLhBrandRole) return; const c = letterDoc.brand[o.fvLhBrandRole]; if (!c) return;
    o.set(o.fvLhBrandProp === 'stroke' ? 'stroke' : 'fill', c); o.dirty = true;
  });
  canvas.requestRenderAll();
}
function lhSetInfo(key, value) { letterDoc.info[key] = value; lhApplyBrandInfo(); lhRenderLogoNote(); commit(); }
function lhSetBrandColor(role, value) { if (!/^#[0-9a-f]{6}$/i.test(value)) return; letterDoc.brand[role] = value; lhApplyBrandColors(); commit(); }
function lhRenderLogoNote() { /* placeholder: panel re-renders on demand */ }
/* typing in a brand-linked master text keeps the Business details in sync (composite blocks simply detach) */
canvas.on('text:editing:exited', e => {
  const o = e.target; if (!letterDoc || !o || !o.fvLhBrandField || !LH_MASTER.includes(o.fvLhRole)) return;
  if (LH_BRAND_COMPOSITE.includes(o.fvLhBrandField)) { if (o.text !== lhBrandText(o.fvLhBrandField, o)) o.fvLhBrandField = null; return; }
  letterDoc.info[o.fvLhBrandField] = o.fvLhJoin === 'upper' ? o.text : o.text; lhApplyBrandInfo(); lhRenderPanel();
});
/* stacking: background shapes < pattern < watermark < other stationery < letter */
function lhRestack() {
  const rank = o => o.fvLhRole === 'bg' ? (o.fvLhPat ? 1 : 0) : o.fvLhRole === 'wm' ? 2 : LH_MASTER.includes(o.fvLhRole) ? 3 : 4;
  const objs = canvas._objects, before = objs.slice(); objs.sort((a, b) => rank(a) - rank(b));
  if (objs.some((o, i) => o !== before[i])) canvas.requestRenderAll();
}
/* ---- creating objects from specs (used by templates, the element palette and thumbnails) ---- */
const lhTok = (d, t) => t == null ? null : d.brand[t] ? d.brand[t] : t === 'white' ? '#ffffff' : t === 'ink' ? '#1f2430' : t;
function lhSpecObject(sp, d, role) {
  const mm = LH_PPM, tag = (o, extra) => Object.assign(o, { fvLhRole: role, fvName: sp.name || o.fvName }, extra || {});
  const brandTags = (o, prop, tokenRaw) => (d.brand[tokenRaw] ? { fvLhBrandRole: tokenRaw, fvLhBrandProp: prop } : {});
  if (sp.k === 'rect' || sp.k === 'circle') {
    const common = { fill: sp.fill ? lhTok(d, sp.fill) : 'rgba(0,0,0,0)', stroke: sp.stroke ? lhTok(d, sp.stroke) : null, strokeWidth: sp.stroke ? (sp.sw || 0.3) * mm : 0, strokeUniform: true, opacity: sp.op ?? 1, objectCaching: false, strokeDashArray: sp.dash ? sp.dash.map(v => v * mm) : null };
    const o = sp.k === 'rect' ? new fabric.Rect({ ...common, left: sp.x * mm, top: sp.y * mm, width: sp.w * mm, height: Math.max(1, sp.h * mm), rx: (sp.rx || 0) * mm, ry: (sp.rx || 0) * mm })
      : new fabric.Circle({ ...common, left: (sp.x - sp.r) * mm, top: (sp.y - sp.r) * mm, radius: sp.r * mm });
    return tag(o, { fvName: sp.name || (sp.k === 'rect' ? 'Shape' : 'Circle'), ...(sp.fill ? brandTags(o, 'fill', sp.fill) : sp.stroke ? brandTags(o, 'stroke', sp.stroke) : {}) });
  }
  if (sp.k === 'text') {
    const t = sp.brand ? lhBrandText(sp.brand, { fvLhJoin: sp.upper ? 'upper' : '' }) : (sp.upper ? sp.t.toUpperCase() : sp.t);
    const o = new fabric.Textbox(t, { left: sp.x * mm, top: sp.y * mm, width: sp.w * mm, fontFamily: sp.font || d.type.fontFamily, fontSize: (sp.pt || 9) * LH_PT, fontWeight: sp.bold ? 'bold' : 'normal', fontStyle: sp.italic ? 'italic' : 'normal',
      fill: lhTok(d, sp.color || 'ink'), textAlign: sp.align || 'left', charSpacing: sp.ls || 0, lineHeight: sp.lh || 1.3, splitByGrapheme: false, objectCaching: false, opacity: sp.op ?? 1 });
    return tag(o, { fvName: sp.name || (sp.brand ? 'Brand · ' + sp.brand : String(t).slice(0, 24)), fvLhBrandField: sp.brand || null, fvLhJoin: sp.upper ? 'upper' : null, ...brandTags(o, 'fill', sp.color) });
  }
  if (sp.k === 'logo') {                                 // vector monogram placeholder: replace it with the real logo (Business tab)
    const s = sp.s * mm, shape = sp.shape || 'circle', ini = (d.info.name || 'L').trim().charAt(0).toUpperCase() || 'L';
    const base = shape === 'circle' ? new fabric.Circle({ radius: s / 2, fill: lhTok(d, sp.fill || 'primary'), originX: 'center', originY: 'center', fvLhBrandRole: d.brand[sp.fill || 'primary'] ? (sp.fill || 'primary') : null, fvLhBrandProp: 'fill' })
      : new fabric.Rect({ width: s, height: s, rx: shape === 'round' ? s * 0.28 : 0, ry: shape === 'round' ? s * 0.28 : 0, fill: lhTok(d, sp.fill || 'primary'), originX: 'center', originY: 'center', fvLhBrandRole: d.brand[sp.fill || 'primary'] ? (sp.fill || 'primary') : null, fvLhBrandProp: 'fill' });
    if (sp.stroke) { base.set({ fill: 'rgba(0,0,0,0)', stroke: lhTok(d, sp.stroke), strokeWidth: 0.5 * mm, fvLhBrandRole: sp.stroke, fvLhBrandProp: 'stroke' }); }
    const letter = new fabric.Text(ini, { fontFamily: sp.font || d.type.fontFamily, fontWeight: 'bold', fontSize: s * 0.52, fill: sp.stroke ? lhTok(d, sp.stroke) : '#ffffff', originX: 'center', originY: 'center', objectCaching: false });
    const g = new fabric.Group([base, letter], { left: sp.x * mm, top: sp.y * mm, objectCaching: false });
    return tag(g, { fvName: 'Logo (placeholder)', fvLhLogo: true });
  }
  if (sp.k === 'num') {
    const o = new fabric.Textbox(lhPageText(d.pageNum.fmt, 1), { left: sp.x * mm, top: sp.y * mm, width: sp.w * mm, fontFamily: sp.font || d.type.fontFamily, fontSize: (sp.pt || 8) * LH_PT, fill: lhTok(d, sp.color || 'secondary'), textAlign: sp.align || 'right', splitByGrapheme: false, objectCaching: false });
    return tag(o, { fvName: 'Page number', fvLhPageNum: true, fvLhTpl: d.pageNum.fmt, ...brandTags(o, 'fill', sp.color || 'secondary') });
  }
  return null;
}
function lhAddSpecs(list, role) {
  list.forEach(sp => { const o = lhSpecObject(sp, letterDoc, role); if (o) { o.fvLayerVisible = true; canvas.add(o); } });
}
/* Moves stationery when the sheet size changes: left/right scale with the width, the footer stays glued to the bottom edge. */
function lhReflowMaster(old, now) {
  if (!old || (old.W === now.W && old.H === now.H)) return;
  const sx = now.W / old.W, sy = now.H / old.H;
  canvas.getObjects().filter(o => LH_MASTER.includes(o.fvLhRole)).forEach(o => {
    const wide = o.getScaledWidth() >= old.W * 0.82, tall = o.getScaledHeight() >= old.H * 0.82;
    o.set({ left: o.left * sx }); if (wide) o.set({ scaleX: o.scaleX * sx });
    if (o.fvLhRole === 'ftr') o.set({ top: o.top + (now.H - old.H) }); else if (o.fvLhRole === 'wm') o.set({ top: o.top * sy }); else if (tall) o.set({ top: o.top * sy, scaleY: o.scaleY * sy });
    o.setCoords(); o.dirty = true;
  });
}
/* ---- applying the document: size, geometry, layout ---- */
function lhApplyDoc(raw, { reflow = true, noCommit = false } = {}) {
  const prev = letterDoc ? lhGeometry(letterDoc) : null, d = lhNormalizeDoc(raw), g = lhGeometry(d);
  const keep = { top: d.margins.top, bottom: d.margins.bottom };
  if (g.w < 60 || g.bottom - g.top1 < 40 * LH_PPM) { toast('Those margins leave too little room for the letter. Reduce a margin or header/footer height.', 'error'); return false; }
  letterDoc = d; void keep;
  if (canvas.getWidth() !== g.W || canvas.getHeight() !== g.H) { canvas.discardActiveObject(); resizeCanvas(g.W, g.H); if (reflow) lhReflowMaster(prev, g); }
  lhRelayout({ noCommit });
  return true;
}
function lhUpdate(fn, opts) { if (!letterDoc) return false; const next = JSON.parse(JSON.stringify(letterDoc)); fn(next); return lhApplyDoc(next, opts); }
function lhInitFresh() {
  /* A new letterhead is a plain white page: guides only, no sample text, logo, header or footer.
     Clicking a stationery template (or ticking fields and typing) is what fills it. */
  const none = { name: '', slogan: '', address: '', phone: '', email: '', website: '', social: '' };
  letterDoc = lhNormalizeDoc({ ...lhDefaultDoc(), blank: true, body: '', template: null, info: none, fields: Object.fromEntries(LH_FIELD_DEFS.map(f => [f.key, false])) });
  lhView = { page: 1, mode: 'letter', zone: 'hdr1' };
  const g = lhGeometry(letterDoc); resizeCanvas(g.W, g.H); canvas.backgroundColor = '#ffffff';
  lhRelayout({ noCommit: true, quiet: true });
  lhRenderPanel(); lhRenderDock(); renderProps();
  document.querySelector('#letterPanelBody [data-sec="tpl"]')?.setAttribute('open', '');
}
function lhAfterRestore() {
  canvas.getObjects().forEach(o => { if (!o.fvLhRole) { o.fvLhRole = 'content'; o.fvLhPage = 1; } });
  lhBodyChunks().forEach(c => lhChunkMem.set(c, c.text));
  lhView.page = clamp(lhView.page, 1, lhMaxPage()); lhLastSig = lhSignature();
  lhApplyView();
}
/* ---- logo ---- */
async function lhReplaceLogo(file) {
  if (!letterDoc || !file) return;
  try {
    const url = await lhFileToDataUrl(file), img = await lhImageFrom(url), olds = canvas.getObjects().filter(o => o.fvLhLogo);
    const place = (old, im) => {
      const r = old ? old.getBoundingRect(true, true) : { left: lhGeometry(letterDoc).x, top: 10 * LH_PPM, width: 24 * LH_PPM, height: 24 * LH_PPM };
      const k = Math.min(r.width / im.width, r.height / im.height); im.set({ scaleX: k, scaleY: k, left: r.left + (r.width - im.width * k) / 2, top: r.top + (r.height - im.height * k) / 2, objectCaching: true });
      Object.assign(im, { fvLhRole: old?.fvLhRole || 'hdr1', fvLhLogo: true, fvName: 'Logo', fvLayerVisible: true });
      if (old) { const idx = canvas.getObjects().indexOf(old); canvas.remove(old); canvas.insertAt(im, idx, false); } else canvas.add(im);
    };
    if (!olds.length) place(null, img);
    else for (let i = 0; i < olds.length; i++) place(olds[i], i === 0 ? img : await lhImageFrom(url));
    lhApplyView(); canvas.requestRenderAll(); renderLayers(); commit(); toast('Logo replaced everywhere it is used.', 'ok');
  } catch (e) { toast(e.message || 'Could not use that logo.', 'error'); }
}
/* ---- watermark & pattern (master objects, always behind the letter) ---- */
function lhWmObject() { return canvas.getObjects().find(o => o.fvLhRole === 'wm'); }
async function lhSyncWatermark({ fresh = false } = {}) {
  const d = letterDoc, w = d.wm, g = lhGeometry(d); let o = lhWmObject();
  if (w.kind === 'text' && (!o || o.fvLhWm !== 'text')) {
    if (o) canvas.remove(o);
    o = new fabric.Text(w.text || 'CONFIDENTIAL', { originX: 'center', originY: 'center', fontFamily: d.type.fontFamily, fontWeight: 'bold', fill: w.color || '#1f2937', objectCaching: false });
    Object.assign(o, { fvLhRole: 'wm', fvLhWm: 'text', fvName: 'Watermark', fvLayerVisible: true }); canvas.add(o); fresh = true;
  }
  if (!o) return;
  o.set({ opacity: clamp(w.opacity, 0.01, 1) });
  if (o.fvLhWm === 'text') {
    if (o.text !== (w.text || ' ')) o.set('text', w.text || ' '); if (w.color) o.set('fill', w.color);
    o.set({ fontSize: 100 }); o.initDimensions(); const k = (g.W * w.size / 100) / Math.max(1, o.width); o.set({ fontSize: Math.max(8, 100 * k) });
  } else { const k = (g.W * w.size / 100) / o.width; o.set({ scaleX: k, scaleY: k, originX: 'center', originY: 'center' }); }
  if (fresh) lhPlaceWatermark(w.place, false);
  o.set({ angle: w.angle }); o.setCoords(); o.dirty = true; lhRestack(); lhApplyView(); canvas.requestRenderAll();
}
function lhPlaceWatermark(place, apply = true) {
  const o = lhWmObject(), g = lhGeometry(letterDoc), w = letterDoc.wm; if (!o) return;
  const pos = { center: [.5, .5], diagonal: [.5, .5], top: [.5, .2], bottom: [.5, .82], corner: [.7, .84] }[place] || [.5, .5];
  w.place = place; w.angle = place === 'diagonal' ? -30 : 0;
  o.set({ left: g.W * pos[0], top: g.H * pos[1], angle: w.angle }); o.setCoords(); if (apply) canvas.requestRenderAll();
}
async function lhSetWatermarkImage(file) {
  if (!letterDoc || !file) return;
  try {
    const img = await lhImageFrom(await lhFileToDataUrl(file)), old = lhWmObject(); if (old) canvas.remove(old);
    img.set({ originX: 'center', originY: 'center', objectCaching: true }); Object.assign(img, { fvLhRole: 'wm', fvLhWm: 'image', fvName: 'Watermark (logo)', fvLayerVisible: true });
    letterDoc.wm.kind = 'image'; letterDoc.wm.on = true; canvas.add(img); await lhSyncWatermark({ fresh: true }); lhRenderPanel(); commit();
  } catch (e) { toast(e.message || 'Could not use that image.', 'error'); }
}
function lhPatternTile(kind, color) {
  const mmT = 7, s = Math.round(mmT * LH_PPM * 3), c = document.createElement('canvas'); c.width = c.height = s;
  const x = c.getContext('2d'); x.strokeStyle = x.fillStyle = color; x.lineWidth = s * 0.035;
  if (kind === 'dots') { x.beginPath(); x.arc(s / 2, s / 2, s * 0.06, 0, 7); x.fill(); }
  else if (kind === 'lines') { x.beginPath(); x.moveTo(0, s - 1); x.lineTo(s, s - 1); x.stroke(); }
  else if (kind === 'grid') { x.beginPath(); x.moveTo(0, 0); x.lineTo(s, 0); x.moveTo(0, 0); x.lineTo(0, s); x.stroke(); }
  else if (kind === 'diagonal') { x.beginPath(); x.moveTo(0, s); x.lineTo(s, 0); x.stroke(); }
  return c;
}
function lhSyncPattern() {
  const d = letterDoc, p = d.pattern, g = lhGeometry(d), old = canvas.getObjects().find(o => o.fvLhPat);
  if (p.kind === 'none') { if (old) canvas.remove(old); lhApplyView(); canvas.requestRenderAll(); return; }
  const fill = new fabric.Pattern({ source: lhPatternTile(p.kind, p.color), repeat: 'repeat', patternTransform: [1 / 3, 0, 0, 1 / 3, 0, 0] });
  if (old) { old.set({ fill, opacity: p.opacity, width: g.W, height: g.H, left: 0, top: 0 }); old.dirty = true; }
  else { const r = new fabric.Rect({ left: 0, top: 0, width: g.W, height: g.H, fill, opacity: p.opacity, objectCaching: false }); Object.assign(r, { fvLhRole: 'bg', fvLhPat: true, fvName: 'Background pattern', fvLayerVisible: true }); canvas.add(r); }
  lhRestack(); lhApplyView(); canvas.requestRenderAll();
}
/* ---- stationery templates: twelve distinct, fully editable designs (coordinates in mm; text follows the Business details) ---- */
const lhR = (x, y, w, h, fill, o = {}) => ({ k: 'rect', x, y, w, h, fill, ...o });
const lhC = (x, y, r, fill, o = {}) => ({ k: 'circle', x, y, r, fill, ...o });
const lhT = (brandOrText, x, y, w, pt, o = {}) => (LH_BRAND_KEYS.includes(brandOrText) ? { k: 'text', brand: brandOrText, x, y, w, pt, ...o } : { k: 'text', t: brandOrText, x, y, w, pt, ...o });
const lhL = (x, y, s, o = {}) => ({ k: 'logo', x, y, s, ...o });
const lhN = (x, y, w, o = {}) => ({ k: 'num', x, y, w, ...o });
const LH_BRAND_KEYS = ['name', 'slogan', 'address', 'phone', 'email', 'website', 'social', 'contact', 'contactLine', 'addressLine', 'phoneEmail', 'webSocial'];
const LH_TEMPLATES = [
  { id: 'corporate', cat: 'Corporate', name: 'Corporate Blue', font: 'Inter', bg: '#ffffff', brand: { primary: '#1e3a8a', secondary: '#64748b', accent: '#0ea5e9' },
    cfg: { headerFirstMm: 46, headerContMm: 22, footerMm: 22 },
    make: (P, m) => ({
      hdr1: [lhR(0, 0, P.w, 6, 'primary', { name: 'Top band' }), lhL(m.L, 14, 17, { shape: 'round' }), lhT('name', m.L + 22, 14.5, 90, 17, { bold: 1, color: 'primary' }), lhT('slogan', m.L + 22, 25, 90, 8.5, { color: 'secondary' }),
        lhT('contact', P.w - m.L - 62, 14, 62, 7.5, { color: 'secondary', align: 'right', lh: 1.45 }), lhR(m.L, 38, P.w - 2 * m.L, 0.5, 'accent', { name: 'Accent rule' })],
      hdrN: [lhT('name', m.L, 9, 110, 9.5, { bold: 1, color: 'primary' }), lhR(m.L, 16.5, P.w - 2 * m.L, 0.3, 'secondary')],
      ftr: [lhR(0, P.h - 14, P.w, 14, 'primary', { name: 'Footer band' }), lhT('contactLine', m.L, P.h - 9.2, P.w - 2 * m.L, 7.5, { color: 'white', align: 'center' }), lhN(m.R - 36, P.h - 19.5, 36, { pt: 8 })] }) },
  { id: 'minimal', cat: 'Minimal', name: 'Quiet Line', font: 'Lato', bg: '#ffffff', brand: { primary: '#111827', secondary: '#6b7280', accent: '#111827' },
    cfg: { headerFirstMm: 36, headerContMm: 22, footerMm: 20 },
    make: (P, m) => ({
      hdr1: [lhT('name', m.L, 15, 120, 8.5, { upper: 1, ls: 300, color: 'primary', bold: 1 }), lhT('website', P.w - m.L - 70, 15, 70, 8, { color: 'secondary', align: 'right' }), lhR(m.L, 24, P.w - 2 * m.L, 0.2, 'primary')],
      hdrN: [lhT('name', m.L, 13, 120, 7.5, { upper: 1, ls: 300, color: 'primary' }), lhR(m.L, 20, P.w - 2 * m.L, 0.15, 'secondary')],
      ftr: [lhR(m.L, P.h - 19, P.w - 2 * m.L, 0.15, 'secondary'), lhT('contactLine', m.L, P.h - 15, P.w - 2 * m.L - 24, 7.5, { color: 'secondary' }), lhN(P.w - m.L - 24, P.h - 15, 24, { pt: 7.5 })] }) },
  { id: 'modern', cat: 'Modern', name: 'Rose Edge', font: 'Open Sans', bg: '#ffffff', brand: { primary: '#0f172a', secondary: '#64748b', accent: '#f43f5e' },
    cfg: { headerFirstMm: 48, headerContMm: 22, footerMm: 24, margins: { left: 26 } },
    make: (P, m) => ({
      bg: [lhR(0, 0, 7, P.h, 'accent', { name: 'Edge bar' })],
      hdr1: [lhT('name', m.L, 14, 120, 25, { bold: 1, color: 'primary', lh: 1.05 }), lhT('slogan', m.L, 30, 120, 9.5, { color: 'secondary' }), lhC(m.R - 6, 21, 6, null, { stroke: 'accent', sw: 1.1, name: 'Ring' }), lhC(m.R - 16, 21, 2.2, 'accent', { name: 'Dot' }), lhT('webSocial', m.R - 70, 33, 70, 7.5, { color: 'secondary', align: 'right', lh: 1.45 })],
      hdrN: [lhT('name', m.L, 10, 120, 11, { bold: 1, color: 'primary' }), lhR(m.L, 18, 14, 1, 'accent')],
      ftr: [lhR(m.L, P.h - 20, 10, 1, 'accent'), lhT('address', m.L, P.h - 17.5, 58, 7.5, { color: 'secondary', lh: 1.4 }), lhR(m.L + 66, P.h - 20, 10, 1, 'accent'), lhT('phoneEmail', m.L + 66, P.h - 17.5, 52, 7.5, { color: 'secondary', lh: 1.4 }), lhN(m.R - 22, P.h - 17.5, 22, { pt: 7.5 })] }) },
  { id: 'luxury', cat: 'Luxury', name: 'Ivory & Gold', font: 'EB Garamond', bg: '#fbf8f1', ink: '#2a2a35', brand: { primary: '#14213d', secondary: '#6b6258', accent: '#b08d57' },
    cfg: { headerFirstMm: 52, headerContMm: 28, footerMm: 24, margins: { left: 26, right: 26 } },
    make: (P, m) => ({
      bg: [lhR(7, 7, P.w - 14, P.h - 14, null, { stroke: 'accent', sw: 0.45, name: 'Frame' }), lhR(9.5, 9.5, P.w - 19, P.h - 19, null, { stroke: 'accent', sw: 0.15, name: 'Inner frame' })],
      hdr1: [lhL(P.w / 2 - 6, 15, 12, { shape: 'circle', stroke: 'accent', font: 'EB Garamond' }), lhT('name', m.L, 30, P.w - 2 * m.L, 20, { upper: 1, ls: 350, bold: 1, color: 'primary', align: 'center', font: 'EB Garamond' }), lhT('slogan', m.L, 40.5, P.w - 2 * m.L, 10, { italic: 1, color: 'accent', align: 'center', font: 'EB Garamond' }), lhR(P.w / 2 - 15, 48, 30, 0.3, 'accent')],
      hdrN: [lhT('name', m.L, 15, P.w - 2 * m.L, 11, { upper: 1, ls: 300, color: 'primary', align: 'center', font: 'EB Garamond' }), lhR(P.w / 2 - 10, 23, 20, 0.3, 'accent')],
      ftr: [lhR(P.w / 2 - 15, P.h - 24, 30, 0.3, 'accent'), lhT('contactLine', m.L, P.h - 21, P.w - 2 * m.L, 8.5, { italic: 1, color: 'secondary', align: 'center', font: 'EB Garamond' }), lhN(m.L, P.h - 16, P.w - 2 * m.L, { pt: 8.5, align: 'center', font: 'EB Garamond' })] }) },
  { id: 'services', cat: 'Professional services', name: 'Teal Counsel', font: 'Roboto Slab', bg: '#ffffff', brand: { primary: '#0f4c5c', secondary: '#5b6b73', accent: '#e36414' },
    cfg: { headerFirstMm: 44, headerContMm: 22, footerMm: 24 },
    make: (P, m) => ({
      hdr1: [lhT('name', m.L, 13, 110, 19, { bold: 1, color: 'primary' }), lhT('slogan', m.L, 24, 110, 8.5, { color: 'secondary', italic: 1 }), lhT('contact', m.R - 62, 13, 62, 7.5, { color: 'secondary', align: 'right', lh: 1.45 }), lhR(m.L, 36, P.w - 2 * m.L, 1.2, 'primary', { name: 'Heavy rule' }), lhR(m.L, 36, 30, 1.2, 'accent', { name: 'Accent tab' })],
      hdrN: [lhT('name', m.L, 9, 110, 11, { bold: 1, color: 'primary' }), lhR(m.L, 17, P.w - 2 * m.L, 0.6, 'primary'), lhR(m.L, 17, 16, 0.6, 'accent')],
      ftr: [lhR(m.L, P.h - 22, P.w - 2 * m.L, 0.3, 'secondary'), lhT('phone', m.L, P.h - 18, 52, 8, { color: 'primary', bold: 1 }), lhT('email', m.L + 56, P.h - 18, 62, 8, { color: 'primary', bold: 1 }), lhT('website', m.L + 120, P.h - 18, 40, 8, { color: 'primary', bold: 1 }), lhN(m.R - 18, P.h - 11, 18, { pt: 7.5 })] }) },
  { id: 'creative', cat: 'Creative agency', name: 'Pop Studio', font: 'Cabin', bg: '#fffdf8', brand: { primary: '#1b1b3a', secondary: '#ffb703', accent: '#ff4d6d' },
    cfg: { headerFirstMm: 50, headerContMm: 24, footerMm: 22 },
    make: (P, m) => ({
      bg: [lhC(0, 0, 46, 'accent', { name: 'Big circle' }), lhC(34, 8, 9, 'secondary', { name: 'Small circle' }), lhC(P.w, P.h, 26, 'secondary', { name: 'Corner circle', op: 0.9 })],
      hdr1: [lhT('name', 58, 15, m.R - 58, 26, { bold: 1, color: 'primary', lh: 1.05 }), lhT('slogan', 58, 31, 110, 10, { italic: 1, color: 'accent', bold: 1 }), lhT('webSocial', m.R - 70, 38, 70, 7.5, { color: 'primary', align: 'right', lh: 1.4 })],
      hdrN: [lhC(0, 0, 18, 'accent'), lhT('name', 26, 8, 110, 12, { bold: 1, color: 'primary' })],
      ftr: [lhR(0, P.h - 11, P.w - 34, 11, 'primary', { name: 'Footer band' }), lhT('contactLine', m.L, P.h - 8, P.w - 2 * m.L - 24, 7.5, { color: 'white' }), lhN(P.w - 32, P.h - 18, 20, { pt: 8, color: 'primary' })] }) },
  { id: 'education', cat: 'Education', name: 'Campus Green', font: 'Liberation Serif', bg: '#ffffff', brand: { primary: '#14532d', secondary: '#475569', accent: '#b45309' },
    cfg: { headerFirstMm: 52, headerContMm: 24, footerMm: 22 },
    make: (P, m) => ({
      hdr1: [lhL(P.w / 2 - 9, 10, 18, { shape: 'circle', font: 'Liberation Serif' }), lhT('name', m.L, 30, P.w - 2 * m.L, 19, { bold: 1, color: 'primary', align: 'center', font: 'Liberation Serif' }), lhT('slogan', m.L, 40, P.w - 2 * m.L, 9.5, { italic: 1, color: 'accent', align: 'center', font: 'Liberation Serif' }), lhR(m.L, 47, P.w - 2 * m.L, 0.7, 'primary'), lhR(m.L, 48.4, P.w - 2 * m.L, 0.2, 'accent')],
      hdrN: [lhT('name', m.L, 9, P.w - 2 * m.L, 11, { bold: 1, color: 'primary', align: 'center', font: 'Liberation Serif' }), lhR(m.L, 17, P.w - 2 * m.L, 0.4, 'primary')],
      ftr: [lhR(m.L, P.h - 21, P.w - 2 * m.L, 0.4, 'primary'), lhT('addressLine', m.L, P.h - 18, P.w - 2 * m.L, 8, { color: 'secondary', align: 'center', font: 'Liberation Serif' }), lhT('webSocial', m.L, P.h - 13.5, P.w - 2 * m.L - 24, 8, { color: 'secondary', font: 'Liberation Serif', lh: 1.3 }), lhN(m.R - 24, P.h - 13.5, 24, { pt: 8, font: 'Liberation Serif' })] }) },
  { id: 'healthcare', cat: 'Healthcare', name: 'Clinic Teal', font: 'Lato', bg: '#ffffff', brand: { primary: '#0f766e', secondary: '#475569', accent: '#38bdf8' },
    cfg: { headerFirstMm: 46, headerContMm: 24, footerMm: 22 },
    make: (P, m) => ({
      bg: [lhR(0, 0, P.w, 38, '#e8f6f4', { name: 'Header tint' }), lhR(0, 38, P.w, 1.2, 'primary', { name: 'Header edge' }), lhR(0, P.h - 17, P.w, 17, '#e8f6f4', { name: 'Footer tint' })],
      hdr1: [lhR(m.L + 5, 12, 5, 15, 'primary', { name: 'Cross vertical' }), lhR(m.L, 17, 15, 5, 'primary', { name: 'Cross horizontal' }), lhT('name', m.L + 21, 13, 95, 18, { bold: 1, color: 'primary' }), lhT('slogan', m.L + 21, 24, 95, 8.5, { color: 'secondary' }), lhT('phoneEmail', m.R - 56, 14, 56, 8, { color: 'primary', align: 'right', lh: 1.5, bold: 1 }), lhT('address', m.R - 70, 25, 70, 7.5, { color: 'secondary', align: 'right' })],
      hdrN: [lhR(m.L, 9, 3, 9, 'primary'), lhR(m.L - 3, 12, 9, 3, 'primary'), lhT('name', m.L + 10, 9.5, 110, 11, { bold: 1, color: 'primary' })],
      ftr: [lhT('addressLine', m.L, P.h - 12, P.w - 2 * m.L - 24, 7.5, { color: 'primary' }), lhN(m.R - 24, P.h - 12, 24, { pt: 7.5, color: 'primary' })] }) },
  { id: 'legal', cat: 'Legal', name: 'Chambers', font: 'Liberation Serif', bg: '#ffffff', ink: '#222222', brand: { primary: '#1f2937', secondary: '#6b7280', accent: '#7f1d1d' },
    cfg: { headerFirstMm: 48, headerContMm: 24, footerMm: 22 },
    make: (P, m) => ({
      hdr1: [lhR(m.L, 11, P.w - 2 * m.L, 0.8, 'primary'), lhR(m.L, 12.6, P.w - 2 * m.L, 0.2, 'primary'), lhT('name', m.L, 17, P.w - 2 * m.L, 21, { upper: 1, ls: 220, bold: 1, color: 'primary', align: 'center', font: 'Liberation Serif' }), lhT('slogan', m.L, 29, P.w - 2 * m.L, 10, { italic: 1, color: 'accent', align: 'center', font: 'Liberation Serif' }), lhT('addressLine', m.L, 36, P.w - 2 * m.L, 8, { color: 'secondary', align: 'center', font: 'Liberation Serif' }), lhR(m.L, 42, P.w - 2 * m.L, 0.2, 'primary'), lhR(m.L, 43.2, P.w - 2 * m.L, 0.8, 'primary')],
      hdrN: [lhT('name', m.L, 10, P.w - 2 * m.L - 24, 10, { upper: 1, ls: 150, color: 'primary', font: 'Liberation Serif' }), lhR(m.L, 18, P.w - 2 * m.L, 0.3, 'primary')],
      ftr: [lhR(m.L, P.h - 20, P.w - 2 * m.L, 0.3, 'primary'), lhT('webSocial', m.L, P.h - 17, P.w - 2 * m.L - 24, 8, { color: 'secondary', font: 'Liberation Serif' }), lhN(m.R - 24, P.h - 17, 24, { pt: 8, font: 'Liberation Serif' })] }) },
  { id: 'finance', cat: 'Finance', name: 'Ledger Navy', font: 'Open Sans', bg: '#ffffff', brand: { primary: '#0b2545', secondary: '#5c6b7a', accent: '#c8a34a' },
    cfg: { headerFirstMm: 46, headerContMm: 22, footerMm: 26, margins: { left: 26 } },
    make: (P, m) => ({
      bg: [lhR(0, 0, 5, P.h, 'primary', { name: 'Side stripe' }), lhR(5, 0, 1.2, P.h, 'accent', { name: 'Gold stripe' })],
      hdr1: [lhR(m.L, 22, 4, 5, 'accent', { name: 'Bar 1' }), lhR(m.L + 6, 18, 4, 9, 'primary', { name: 'Bar 2' }), lhR(m.L + 12, 13, 4, 14, 'primary', { name: 'Bar 3' }), lhT('name', m.L + 21, 13, 100, 18, { bold: 1, color: 'primary' }), lhT('slogan', m.L + 21, 24.5, 100, 8.5, { color: 'secondary' }), lhT('contact', m.R - 60, 13, 60, 7.5, { color: 'secondary', align: 'right', lh: 1.45 }), lhR(m.L, 37, m.R - m.L, 0.3, 'primary')],
      hdrN: [lhT('name', m.L, 9, 110, 10.5, { bold: 1, color: 'primary' }), lhR(m.L, 16.5, m.R - m.L, 0.3, 'primary')],
      ftr: [lhR(m.L, P.h - 24, m.R - m.L, 0.3, 'primary'), lhT('Regulated and authorised. Registration no. 000 000. Investments can fall as well as rise.', m.L, P.h - 21.5, m.R - m.L, 6.5, { color: 'secondary', name: 'Compliance line' }), lhT('contactLine', m.L, P.h - 14.5, P.w - 2 * m.L - 24, 7.5, { color: 'primary', bold: 1 }), lhN(m.R - 24, P.h - 14.5, 24, { pt: 7.5 })] }) },
  { id: 'government', cat: 'Government and administration', name: 'Civic Seal', font: 'Liberation Serif', bg: '#ffffff', brand: { primary: '#1d3557', secondary: '#4b5563', accent: '#c1121f' },
    cfg: { headerFirstMm: 50, headerContMm: 24, footerMm: 22 },
    make: (P, m) => ({
      hdr1: [lhL(m.L, 9, 24, { shape: 'circle', font: 'Liberation Serif' }), lhT('name', m.L + 30, 13, P.w - 2 * m.L - 30, 15, { upper: 1, bold: 1, ls: 100, color: 'primary', font: 'Liberation Serif', lh: 1.15 }), lhT('slogan', m.L + 30, 24, P.w - 2 * m.L - 30, 9.5, { italic: 1, color: 'secondary', font: 'Liberation Serif' }), lhR(m.L, 40, (P.w - 2 * m.L) / 3, 1, 'primary'), lhR(m.L + (P.w - 2 * m.L) / 3, 40, (P.w - 2 * m.L) / 3, 1, '#d1d5db'), lhR(m.L + 2 * (P.w - 2 * m.L) / 3, 40, (P.w - 2 * m.L) / 3, 1, 'accent'), lhT('addressLine', m.L, 43, P.w - 2 * m.L, 7.5, { color: 'secondary', font: 'Liberation Serif' })],
      hdrN: [lhT('name', m.L, 9, P.w - 2 * m.L, 10, { upper: 1, bold: 1, color: 'primary', font: 'Liberation Serif' }), lhR(m.L, 17, (P.w - 2 * m.L) / 2, 0.8, 'primary'), lhR(m.L + (P.w - 2 * m.L) / 2, 17, (P.w - 2 * m.L) / 2, 0.8, 'accent')],
      ftr: [lhR(m.L, P.h - 20, P.w - 2 * m.L, 0.4, 'primary'), lhT('contactLine', m.L, P.h - 17.5, P.w - 2 * m.L - 24, 8, { color: 'secondary', font: 'Liberation Serif' }), lhN(m.R - 24, P.h - 17.5, 24, { pt: 8, font: 'Liberation Serif' })] }) },
  { id: 'smallbusiness', cat: 'Small business', name: 'Friendly Orange', font: 'Cabin', bg: '#ffffff', brand: { primary: '#d9480f', secondary: '#495057', accent: '#fcc419' },
    cfg: { headerFirstMm: 46, headerContMm: 22, footerMm: 24 },
    make: (P, m) => ({
      bg: [lhR(0, 0, P.w, 4, 'accent', { name: 'Top stripe' })],
      hdr1: [lhL(m.L, 12, 20, { shape: 'round', fill: 'primary' }), lhT('name', m.L + 25, 13, 110, 20, { bold: 1, color: 'primary' }), lhT('slogan', m.L + 25, 25, 110, 9.5, { italic: 1, color: 'secondary' }), lhT('phoneEmail', m.R - 56, 14, 56, 8, { color: 'secondary', align: 'right', lh: 1.5 }), lhR(m.L, 37, P.w - 2 * m.L, 0.6, 'accent', { dash: [2, 1.6], name: 'Dashed rule' })],
      hdrN: [lhL(m.L, 8, 9, { shape: 'round', fill: 'primary' }), lhT('name', m.L + 12, 9.5, 110, 11, { bold: 1, color: 'primary' }), lhR(m.L, 19, P.w - 2 * m.L, 0.5, 'accent', { dash: [2, 1.6] })],
      ftr: [lhR(m.L, P.h - 20, P.w - 2 * m.L, 9, 'primary', { rx: 4.5, name: 'Footer pill' }), lhT('contactLine', m.L + 4, P.h - 17.4, P.w - 2 * m.L - 8, 7.5, { color: 'white', align: 'center' }), lhT('social', m.L, P.h - 9, 60, 7.5, { color: 'secondary', bold: 1 }), lhN(m.R - 24, P.h - 9, 24, { pt: 7.5 })] }) },
];
async function lhLoadFonts(names) {
  const uniq = [...new Set(names.filter(Boolean))];
  try { await Promise.all(uniq.map(n => loadFont(n))); } catch { /* fonts are optional: a fallback face is used */ }
  try { fabric.util.clearFabricFontCache(); } catch { /* ignore */ }
}
function lhRefreshText() { canvas.getObjects().forEach(o => { if (/text/.test(o.type)) { o.initDimensions?.(); o.dirty = true; o.setCoords(); } else if (o.type === 'group') o.getObjects().forEach(c => { if (/text/.test(c.type)) { c.initDimensions?.(); c.dirty = true; } }); }); }
/* Replaces ONLY the master stationery; the letter (fields, body, extra objects) is untouched except for its typeface and brand-linked text. */
async function lhBuildTemplate(id, { fresh = false } = {}) {
  const tpl = LH_TEMPLATES.find(t => t.id === id); if (!tpl || !letterDoc) return false;
  canvas.discardActiveObject();
  canvas.getObjects().filter(o => LH_MASTER.includes(o.fvLhRole) && o.fvLhRole !== 'wm' && !o.fvLhPat).forEach(o => canvas.remove(o));
  const d = JSON.parse(JSON.stringify(letterDoc)), cfg = tpl.cfg || {};
  ['headerFirstMm', 'headerContMm', 'footerMm'].forEach(k => { if (cfg[k] != null) d[k] = cfg[k]; });
  d.margins = { ...lhDefaultDoc().margins, ...(cfg.margins || {}) }; d.brand = { ...tpl.brand }; d.template = id; d.type.fontFamily = tpl.font; d.type.fill = tpl.ink || '#1f2430';
  let sampleNote = '';
  if (d.blank) {                                           // first template on a blank letterhead: bring in the sample business details and (if untouched) a sample letter
    const sample = lhDefaultDoc().info; Object.keys(sample).forEach(k => { if (!String(d.info[k] || '').trim()) d.info[k] = sample[k]; });
    const untouched = !String(d.body || '').trim() && LH_FIELD_DEFS.every(f => d.fields[f.key] === false);
    if (untouched) {
      d.fields = lhDefaultDoc().fields; d.body = LH_SAMPLE_BODY;
      LH_FIELD_DEFS.forEach(def => { const o = lhField(def.key); if (o && def.kind !== 'line') { o.set('text', def.key === 'date' ? lhToday() : def.text); o.dirty = true; } });
      sampleNote = ' Sample text and logo are placeholders: replace them with your own.';
    } else sampleNote = ' Sample business details were added: replace them in Business details.';
    d.blank = false;
  }
  letterDoc = lhNormalizeDoc(d); canvas.backgroundColor = tpl.bg || '#ffffff';
  const g = lhGeometry(letterDoc), sp = tpl.make(g.mm, { L: letterDoc.margins.left, R: g.mm.w - letterDoc.margins.right });
  lhAddSpecs(sp.bg || [], 'bg'); lhAddSpecs(sp.hdr1 || [], 'hdr1'); lhAddSpecs(sp.hdrN || [], 'hdrN'); lhAddSpecs(sp.ftr || [], 'ftr');
  lhRestack();
  canvas.getObjects().filter(o => o.fvLhRole === 'field' && /text/.test(o.type)).forEach(o => { o.set({ fontFamily: tpl.font, fill: letterDoc.type.fill }); });
  if (letterDoc.wm.on) { letterDoc.wm.color = letterDoc.wm.color || tpl.brand.primary; }
  lhRelayout({ noCommit: fresh, quiet: fresh });
  const fonts = [tpl.font]; Object.values(sp).flat().forEach(s => s.font && fonts.push(s.font));
  await lhLoadFonts(fonts); lhRefreshText(); lhRelayout({ noCommit: true, quiet: true }); lhApplyBrandInfo();
  if (!fresh) { commit(); toast(sampleNote ? `Applied “${tpl.name}”.${sampleNote}` : `Applied “${tpl.name}” stationery. Your letter text was kept.`, 'ok'); }
  return true;
}
/* ---------------- Letterhead UI: panel, dock, sheet, preview, templates, stationery tools ---------------- */
function lhGet(o, path) { return path.split('.').reduce((a, k) => a?.[k], o); }
function lhSetPath(o, path, v) { const ks = path.split('.'), last = ks.pop(); ks.reduce((a, k) => a[k], o)[last] = v; }
function lhEl(id) { return document.getElementById(id); }   // function declarations: the workspace-context hook can run before this section is evaluated
function lhRenderLogoNoteNoop() {}
/* Sync every control to the document. The control being typed in is never overwritten. */
function lhRenderPanel() {
  const root = lhEl('letterPanelBody'); if (!root) return;
  const d = letterDoc, active = document.activeElement;
  const set = (el, v) => { if (el === active || el == null) return; if (el.type === 'checkbox') el.checked = !!v; else if (String(el.value) !== String(v)) el.value = v; };
  if (!d) { lhRenderDock(); return; }
  const stat = lhView.mode === 'stationery', n = d.pageCount || 1, max = lhMaxPage();
  root.dataset.mode = lhView.mode;
  root.querySelectorAll('[data-lh-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lhMode === lhView.mode)));
  lhEl('lhModeNote').textContent = (d.blank && !stat) ? 'A blank page. Pick a stationery template below for a ready header, footer and sample text, or tick the fields you need and write your letter.' : stat ? 'Editing stationery: header, footer, logo, background and watermark. Changes apply to every page. Your letter is locked.' : 'Writing the letter. The stationery is locked, so it cannot be moved by accident.';
  lhEl('lhPagerLabel').textContent = `Page ${lhView.page} of ${max}${stat && max > n ? ' (sample continuation page)' : ''}`;
  root.querySelectorAll('.lh-stationery-only').forEach(e => { e.hidden = !stat; });
  const zb = lhEl('lhZoneBar'); zb.hidden = !stat;
  const zn = lhEl('lhZoneNote'); if (zn) zn.textContent = stat ? (LH_ZONES.find(z => z.id === lhView.zone)?.note || '') : '';
  if (stat) zb.innerHTML = LH_ZONES.map(z => `<button type="button" data-lh-zone="${z.id}" aria-pressed="${lhView.zone === z.id}">${esc(z.label)}</button>`).join('');
  root.querySelectorAll('[data-lh-field]').forEach(c => set(c, d.fields[c.dataset.lhField] !== false));
  root.querySelectorAll('[data-lh-info]').forEach(c => set(c, d.info[c.dataset.lhInfo]));
  root.querySelectorAll('[data-lh-brand]').forEach(c => set(c, d.brand[c.dataset.lhBrand]));
  root.querySelectorAll('[data-lh-num]').forEach(c => set(c, lhGet(d, c.dataset.lhNum)));
  root.querySelectorAll('[data-lh-sel]').forEach(c => set(c, lhGet(d, c.dataset.lhSel)));
  root.querySelectorAll('[data-lh-flag]').forEach(c => set(c, lhGet(d, c.dataset.lhFlag)));
  root.querySelectorAll('[data-lh-wm]').forEach(c => set(c, d.wm[c.dataset.lhWm] ?? (c.dataset.lhWm === 'color' ? '#1f2937' : '')));
  root.querySelectorAll('[data-lh-pat]').forEach(c => set(c, d.pattern[c.dataset.lhPat]));
  root.querySelectorAll('[data-lh-type]').forEach(c => { const k = c.dataset.lhType; set(c, k === 'sizePt' ? round(d.type.fontSize / LH_PT, 1) : d.type[k]); });
  set(lhEl('lhBodyText'), d.body); set(lhEl('lhPageColor'), /^#[0-9a-f]{6}$/i.test(canvas.backgroundColor) ? canvas.backgroundColor : '#ffffff');
  const custom = d.paper === 'Custom'; root.querySelectorAll('[data-lh-num="custom.w"],[data-lh-num="custom.h"]').forEach(c => { c.disabled = !custom; });
  const fs = root.querySelector('[data-lh-type="fontFamily"]');
  if (fs && !fs.options.length) fs.innerHTML = LH_FONT_STACKS.map(f => `<option value="${esc(f)}">${esc(f)}</option>`).join('');
  if (fs) { if (![...fs.options].some(o => o.value === d.type.fontFamily)) fs.add(new Option(d.type.fontFamily, d.type.fontFamily)); set(fs, d.type.fontFamily); }
  lhRenderDock();
}
function lhRenderDock() {
  const dock = lhEl('letterDock'); if (!dock) return;
  dock.hidden = !(isLetterheadActive() && letterDoc);
  if (!letterDoc) return;
  lhEl('lhDockLabel').textContent = `Page ${lhView.page} / ${lhMaxPage()}`;
  const b = lhEl('lhDockMode'), stat = lhView.mode === 'stationery'; b.setAttribute('aria-pressed', String(stat));
  b.querySelector('span').textContent = stat ? 'Done' : 'Stationery'; b.title = stat ? 'Lock the stationery and go back to writing' : 'Unlock the header, footer, logo and watermark';
}
function lhPropsSummary() {
  const d = letterDoc, n = d.pageCount || 1, stat = lhView.mode === 'stationery';
  return sec('Letterhead', `<p class="hint">${esc(lhContextLabel() || '')}</p><div class="lh-banner">${stat ? '<b>Editing stationery.</b> Select a header, footer or background item to change it. It will change on every page.' : '<b>Writing the letter.</b> Click a field or the letter body to edit it. The stationery is locked.'}</div>
    <div class="lh-row"><button type="button" class="btn-sm" data-lh="toggle-mode">${stat ? 'Done: lock stationery' : 'Edit stationery'}</button><button type="button" class="btn-sm" data-lh="open-tools">Letterhead tools</button><button type="button" class="btn-sm" data-lh="preview">All ${n} page${n > 1 ? 's' : ''}</button></div>`);
}
function lhOnWorkspaceContext() {
  if (!isLetterheadActive()) return;
  if (!lhOnWorkspaceContext.done && !window.matchMedia('(max-width:900px)').matches) {
    lhOnWorkspaceContext.done = true;
    setTimeout(() => document.querySelector('.rail-btn[data-panel="letterhead"]')?.click(), 0);
  }
  lhPlacePanel(); lhRenderPanel();
}
/* On phones the same panel body lives in a bottom sheet; on desktop it lives in the Letterhead tab. */
function lhPlacePanel() {
  const body = lhEl('letterPanelBody'), sheetBody = lhEl('letterSheetBody'), panel = lhEl('letterPanel'); if (!body) return;
  const small = window.matchMedia('(max-width:900px)').matches;
  if (small && body.parentElement !== sheetBody) sheetBody.appendChild(body);
  else if (!small && body.parentElement !== panel) { panel.appendChild(body); lhEl('letterSheet').hidden = true; }
}
window.matchMedia('(max-width:900px)').addEventListener?.('change', lhPlacePanel);
function lhOpenTools() {
  if (window.matchMedia('(max-width:900px)').matches) { lhPlacePanel(); lhEl('letterSheet').hidden = false; lhRenderPanel(); }
  else document.querySelector('.rail-btn[data-panel="letterhead"]')?.click();
}
/* ---- all-pages preview ---- */
async function lhRenderPages(mult) {
  const saved = { page: lhView.page }, out = [], n = letterDoc.pageCount || 1;
  canvas.discardActiveObject();
  try { for (let p = 1; p <= n; p++) { lhApplyView(p); canvas.renderAll(); out.push(canvas.toDataURL({ format: 'png', multiplier: mult, enableRetinaScaling: false })); } }
  finally { lhApplyView(saved.page); canvas.requestRenderAll(); }
  return out;
}
async function lhOpenPreview() {
  if (!letterDoc) return;
  if (document.activeElement?.isContentEditable || canvas.getActiveObject()?.isEditing) canvas.discardActiveObject();
  lhRelayout({ noCommit: true, quiet: true });
  const dlg = lhEl('letterPreview'), grid = lhEl('lhPreviewGrid'), imgs = await lhRenderPages(0.32), n = imgs.length;
  grid.innerHTML = imgs.map((u, i) => `<button type="button" data-lh-goto="${i + 1}" aria-label="Go to page ${i + 1}"><img src="${u}" alt="Page ${i + 1}"><span>Page ${i + 1} of ${n}</span></button>`).join('');
  lhEl('lhPreviewNote').textContent = `${n} page${n > 1 ? 's' : ''} · ${lhContextLabel().split(' · ')[0]} · click a page to edit it`;
  dlg.hidden = false; dlg.inert = false; dlg.setAttribute('aria-hidden', 'false'); dlg.querySelector('[data-lh="preview-close"]').focus();
}
function lhClosePreview() { const dlg = lhEl('letterPreview'); dlg.hidden = true; dlg.inert = true; dlg.setAttribute('aria-hidden', 'true'); }
/* ---- templates ---- */
const lhThumbCache = new Map();
async function lhTemplateThumb(tpl) {
  const hasInfo = Object.values(letterDoc.info).some(v => String(v || '').trim()), info = hasInfo ? letterDoc.info : lhDefaultDoc().info;
  const key = tpl.id + '|' + JSON.stringify(info) + '|' + letterDoc.paper + letterDoc.orientation; if (lhThumbCache.has(key)) return lhThumbCache.get(key);
  await lhLoadFonts([tpl.font]);
  const d = lhNormalizeDoc({ ...letterDoc, ...tpl.cfg, margins: { ...lhDefaultDoc().margins, ...(tpl.cfg.margins || {}) }, brand: tpl.brand, info, fields: letterDoc.fields, wm: { ...letterDoc.wm, on: false } });
  d.type.fontFamily = tpl.font; const g = lhGeometry(d), saved = letterDoc; let url = '';
  const k = 220 / g.W, sc = new fabric.StaticCanvas(null, { width: Math.round(g.W * k), height: Math.round(g.H * k), backgroundColor: tpl.bg || '#fff', renderOnAddRemove: false });
  try {
    letterDoc = d; const sp = tpl.make(g.mm, { L: d.margins.left, R: g.mm.w - d.margins.right });
    ['bg', 'hdr1', 'ftr'].forEach(z => (sp[z] || []).forEach(s => { const o = lhSpecObject(s, d, z); if (o) sc.add(o); }));
    const y0 = g.top1; for (let i = 0; i < 9; i++) sc.add(new fabric.Rect({ left: g.x, top: y0 + i * 30 + (i > 4 ? 20 : 0), width: g.w * (i === 4 || i === 8 ? 0.55 : 1), height: 7, fill: '#d9dce3', selectable: false }));
    sc.setZoom(k); sc.renderAll(); url = sc.toDataURL({ format: 'png' });
  } catch { url = ''; } finally { letterDoc = saved; sc.dispose?.(); }
  lhThumbCache.set(key, url); return url;
}
async function lhRenderTemplates() {
  const grid = lhEl('lhTplGrid'), sel = lhEl('lhTplCat'); if (!grid || !letterDoc) return;
  if (!sel.options.length) sel.innerHTML = '<option value="">All categories</option>' + [...new Set(LH_TEMPLATES.map(t => t.cat))].map(c => `<option>${esc(c)}</option>`).join('');
  const list = LH_TEMPLATES.filter(t => !sel.value || t.cat === sel.value);
  grid.innerHTML = list.map(t => `<button type="button" class="lh-tpl" data-lh-tpl="${t.id}"><div class="lh-thumb" data-thumb="${t.id}"></div><b>${esc(t.name)}</b><small>${esc(t.cat)}</small></button>`).join('');
  for (const t of list) { const u = await lhTemplateThumb(t), slot = grid.querySelector(`[data-thumb="${t.id}"]`); if (slot && u) slot.outerHTML = `<img src="${u}" alt="${esc(t.name)} preview">`; }
}
/* ---- adding stationery elements to the zone being edited ---- */
function lhZoneBox() {
  const d = letterDoc, g = lhGeometry(d), z = lhView.zone || 'hdr1', m = d.margins;
  if (z === 'ftr') return { y: g.H - d.footerMm * LH_PPM + 4 * LH_PPM, mm: (g.H / LH_PPM) - d.footerMm + 4 };
  return { y: Math.max(8, m.top - 4) * LH_PPM, mm: Math.max(8, m.top - 4) };
}
function lhAddElement(kind) {
  if (!letterDoc || lhView.mode !== 'stationery') return;
  const d = letterDoc, g = lhGeometry(d), role = lhView.zone || 'hdr1', L = d.margins.left, W = g.mm.w - L - d.margins.right, y = lhZoneBox().mm;
  if (kind === 'logoUpload') { lhEl('lhLogoInput').dataset.add = '1'; lhEl('lhLogoInput').click(); return; }
  const need = { name: ['name'], slogan: ['slogan'], contact: ['address', 'phone', 'email', 'website'], contactLine: ['phone', 'email', 'website'] }[kind];
  if (need) { const ph = { name: 'Your business name', slogan: 'Your slogan', address: 'Street address, City', phone: '+00 000 000 0000', email: 'hello@yourbusiness.com', website: 'www.yourbusiness.com' };
    if (need.every(k => !String(d.info[k] || '').trim())) need.forEach(k => { d.info[k] = ph[k]; }); }
  let sp = null;
  if (kind === 'name') sp = lhT('name', L, y, W * 0.6, 18, { bold: 1, color: 'primary' });
  else if (kind === 'slogan') sp = lhT('slogan', L, y, W * 0.6, 9, { italic: 1, color: 'secondary' });
  else if (kind === 'contact') sp = lhT('contact', L + W - 60, y, 60, 7.5, { color: 'secondary', align: 'right', lh: 1.45 });
  else if (kind === 'contactLine') sp = lhT('contactLine', L, y, W, 7.5, { color: 'secondary', align: 'center' });
  else if (kind === 'rule') sp = lhR(L, y, W, 0.4, 'primary', { name: 'Line' });
  else if (kind === 'band') sp = lhR(0, role === 'ftr' ? g.mm.h - 12 : 0, g.mm.w, 12, 'primary', { name: 'Colour band' });
  else if (kind === 'circle') sp = lhC(L + 6, y + 6, 6, 'accent', { name: 'Circle' });
  else if (kind === 'text') sp = lhT('Your text', L, y, 80, 10, { color: 'ink', name: 'Text' });
  else if (kind === 'pageNumber') { const ex = canvas.getObjects().find(o => o.fvLhPageNum); if (ex) { canvas.setActiveObject(ex); toast('There is already a page number: it is selected.'); return; } role !== 'ftr' && lhSetZone('ftr'); sp = lhN(L + W - 36, g.mm.h - 14, 36, { pt: 8 }); }
  if (!sp) return;
  const o = lhSpecObject(sp, d, kind === 'pageNumber' ? 'ftr' : role); o.fvLayerVisible = true;
  if (kind === 'band') o.fvLhRole = role === 'ftr' ? 'ftr' : role;
  canvas.add(o); lhRestack(); lhApplyView(); canvas.setActiveObject(o); canvas.requestRenderAll(); commit();
}
function lhAlign(kind) {
  const o = canvas.getActiveObject(); if (!o) { toast('Select an item first.'); return; } align(kind);
}
/* ---- one place that wires every control ---- */
function lhBind() {
  const root = document.body, num = v => Number(v);
  root.addEventListener('click', e => {
    const t = e.target.closest('[data-lh],[data-lh-mode],[data-lh-zone],[data-lh-add],[data-lh-align],[data-lh-tpl],[data-lh-goto]'); if (!t || !letterDoc) return;
    const a = t.dataset;
    if (a.lhMode) return lhSetMode(a.lhMode);
    if (a.lhZone) return lhSetZone(a.lhZone);
    if (a.lhAdd) return lhAddElement(a.lhAdd);
    if (a.lhAlign) return lhAlign(a.lhAlign);
    if (a.lhTpl) { lhBuildTemplate(a.lhTpl); return; }
    if (a.lhGoto) { lhClosePreview(); lhGoto(num(a.lhGoto)); return; }
    switch (a.lh) {
      case 'prev': return lhGoto(lhView.page - 1);
      case 'next': return lhGoto(lhView.page + 1);
      case 'preview': return lhOpenPreview();
      case 'preview-close': return lhClosePreview();
      case 'toggle-mode': return lhSetMode(lhView.mode === 'letter' ? 'stationery' : 'letter');
      case 'sheet': return lhOpenTools();
      case 'open-tools': return lhOpenTools();
      case 'sheet-close': lhEl('letterSheet').hidden = true; return;
      case 'logo': lhEl('lhLogoInput').dataset.add = ''; return lhEl('lhLogoInput').click();
      case 'wm-image': return lhEl('lhWmInput').click();
      case 'wm-text': letterDoc.wm.kind = 'text'; letterDoc.wm.on = true; lhEach_wmReset(); return;
      case 'sample-more': return void lhUpdate(d => { d.body += LH_SAMPLE_MORE; });
      case 'sample-reset': return void lhUpdate(d => { d.body = LH_SAMPLE_BODY; });
    }
  });
  const on = (sel, type, fn) => root.addEventListener(type, e => { const t = e.target.closest(sel); if (t && letterDoc && t.closest('#letterPanelBody')) fn(t, e); });
  on('[data-lh-field]', 'change', t => lhUpdate(d => { d.fields[t.dataset.lhField] = t.checked; }));
  on('[data-lh-info]', 'input', t => { letterDoc.info[t.dataset.lhInfo] = t.value; lhApplyBrandInfo(); });
  on('[data-lh-info]', 'change', () => commit());
  on('[data-lh-brand]', 'input', t => { letterDoc.brand[t.dataset.lhBrand] = t.value; lhApplyBrandColors(); });
  on('[data-lh-brand]', 'change', () => commit());
  on('[data-lh-num]', 'change', t => { const v = t.value === '' ? null : num(t.value); if (v == null) return lhRenderPanel(); lhUpdate(d => lhSetPath(d, t.dataset.lhNum, v)) || lhRenderPanel(); });
  on('[data-lh-sel]', 'change', t => lhUpdate(d => lhSetPath(d, t.dataset.lhSel, t.value)).valueOf() && lhAfterPageSetup(t.dataset.lhSel, t.value));
  on('[data-lh-flag]', 'change', t => { const p = t.dataset.lhFlag, v = t.checked; if (p.startsWith('wm.')) { letterDoc.wm[p.slice(3)] = v; lhWmApply(true); } else if (p.startsWith('pageNum.') || p === 'guides') { letterDoc.pageNum && lhSetPath(letterDoc, p, v); lhApplyView(); canvas.requestRenderAll(); commit(); } else lhUpdate(d => lhSetPath(d, p, v)); lhRenderPanel(); });
  on('[data-lh-wm]', 'input', t => { const k = t.dataset.lhWm; letterDoc.wm[k] = ['opacity', 'size', 'angle'].includes(k) ? num(t.value) : t.value; if (k === 'place') lhWmApply(true, true); else lhWmApply(false); });
  on('[data-lh-wm]', 'change', () => commit());
  on('[data-lh-pat]', 'input', t => { const k = t.dataset.lhPat; letterDoc.pattern[k] = k === 'opacity' ? num(t.value) : t.value; lhSyncPattern(); });
  on('[data-lh-pat]', 'change', () => commit());
  on('[data-lh-type]', 'change', t => lhSetType(t.dataset.lhType, t.value));
  on('#lhBodyText', 'input', t => { clearTimeout(lhBodyTimer); lhBodyTimer = setTimeout(() => lhUpdate(d => { d.body = t.value; }), 350); });
  on('#lhPageColor', 'input', t => { canvas.backgroundColor = t.value; canvas.requestRenderAll(); });
  on('#lhPageColor', 'change', () => commit());
  root.addEventListener('change', async e => {
    if (e.target.id === 'lhLogoInput' && e.target.files[0]) { const f = e.target.files[0], add = e.target.dataset.add === '1'; e.target.value = ''; if (add) await lhAddLogoToZone(f); else await lhReplaceLogo(f); }
    if (e.target.id === 'lhWmInput' && e.target.files[0]) { const f = e.target.files[0]; e.target.value = ''; await lhSetWatermarkImage(f); }
    if (e.target.id === 'lhTplCat') lhRenderTemplates();
  });
  document.querySelector('details[data-sec="tpl"]')?.addEventListener('toggle', e => { if (e.target.open) lhRenderTemplates(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !lhEl('letterPreview').hidden) lhClosePreview(); });
}
let lhBodyTimer = 0;
function lhAfterPageSetup(path) { if (path === 'paper' || path === 'orientation') { lhWmApply(false, true); lhSyncPattern(); } lhRenderPanel(); }
function lhEach_wmReset() { lhWmApply(true); lhRenderPanel(); commit(); }
function lhWmApply(structural, place) {
  const d = letterDoc; if (d.wm.on && !lhWmObject()) structural = true;
  if (d.wm.on) lhSyncWatermark({ fresh: !!structural && !lhWmObject() }).then(() => { if (place) lhPlaceWatermark(d.wm.place); lhApplyView(); canvas.requestRenderAll(); if (structural) commit(); });
  else { lhApplyView(); canvas.requestRenderAll(); if (structural) commit(); }
}
async function lhAddLogoToZone(file) {
  try {
    const img = await lhImageFrom(await lhFileToDataUrl(file)), g = lhGeometry(letterDoc), box = 24 * LH_PPM, k = Math.min(box / img.width, box / img.height);
    img.set({ scaleX: k, scaleY: k, left: g.x, top: lhZoneBox().y });
    Object.assign(img, { fvLhRole: lhView.zone || 'hdr1', fvLhLogo: true, fvName: 'Logo', fvLayerVisible: true }); canvas.add(img); lhApplyView(); canvas.setActiveObject(img); canvas.requestRenderAll(); commit();
  } catch (e) { toast(e.message || 'Could not use that logo.', 'error'); }
}
async function lhSetType(k, raw) {
  const t = JSON.parse(JSON.stringify(letterDoc.type));
  if (k === 'sizePt') t.fontSize = clamp(Number(raw) || 10.5, 7, 18) * LH_PT; else if (k === 'lineHeight') t.lineHeight = clamp(Number(raw) || 1.5, 1, 2.4); else t[k] = raw;
  if (k === 'fontFamily') { await lhLoadFonts([raw]); }
  letterDoc.type = t;
  canvas.getObjects().filter(o => o.fvLhRole === 'field' && /text/.test(o.type)).forEach(o => {
    if (k === 'fontFamily') o.set('fontFamily', raw); else if (k === 'sizePt') o.set('fontSize', t.fontSize); else if (k === 'fill') o.set('fill', raw); else if (k === 'lineHeight') o.set('lineHeight', Math.min(t.lineHeight, 1.5));
  });
  lhRefreshText(); lhRelayout();
}
lhBind();
/* ---------------- guides, safeguards, preflight and export ---------------- */
/* editor-only guides on the existing precision overlay: margins, header/footer zones, print boundary (never exported) */
function lhDrawGuides(ctx, z) {
  if (!isLetterheadActive() || !letterDoc || !letterDoc.guides) return;
  const d = letterDoc, g = lhGeometry(d), page = lhView.page, top = page === 1 ? g.top1 : g.topN, hdr = (page === 1 ? d.headerFirstMm : d.contHeader ? d.headerContMm : 0) * LH_PPM, ftr = d.footerMm * LH_PPM;
  ctx.save(); ctx.lineWidth = 1 / z; ctx.setLineDash([6 / z, 4 / z]); ctx.font = `${10 / z}px sans-serif`;
  ctx.strokeStyle = 'rgba(120,120,140,.7)'; ctx.strokeRect(g.print, g.print, g.W - 2 * g.print, g.H - 2 * g.print);
  ctx.strokeStyle = 'rgba(16,185,129,.9)'; ctx.strokeRect(g.x, top, g.w, g.bottom - top);
  ctx.fillStyle = 'rgba(16,185,129,.95)'; ctx.textAlign = 'right'; ctx.fillText('Writing area', g.x + g.w, top - 4 / z); ctx.textAlign = 'left';
  if (page === 1 && lhView.mode === 'letter' && !String(d.body || '').trim() && !canvas.getObjects().some(o => o.fvLhRole === 'field' && !o.fvLhHidden)) {
    ctx.save(); ctx.setLineDash([]); ctx.fillStyle = 'rgba(100,100,120,.55)'; ctx.textAlign = 'center'; ctx.font = `${13 / z}px sans-serif`;
    ctx.fillText('Click here to write your letter', g.x + g.w / 2, top + 24 / z); ctx.restore();
  }
  ctx.strokeStyle = 'rgba(245,158,11,.9)'; ctx.fillStyle = 'rgba(217,119,6,.95)';
  if (hdr > 0) { ctx.beginPath(); ctx.moveTo(0, hdr); ctx.lineTo(g.W, hdr); ctx.stroke(); ctx.fillText(page === 1 ? 'Header' : 'Continuation header', 4 / z, hdr - 4 / z); }
  if (ftr > 0) { ctx.beginPath(); ctx.moveTo(0, g.H - ftr); ctx.lineTo(g.W, g.H - ftr); ctx.stroke(); ctx.fillText('Footer', 4 / z, g.H - ftr - 4 / z); }
  ctx.restore();
}
/* keep letter objects inside the writing area; fields and body flow by themselves so they cannot be dragged out */
function lhConstrain(o) {
  if (!letterDoc || !o || o.fvLhRole !== 'content' || LH_MASTER.includes(o.fvLhRole)) return;
  const g = lhGeometry(letterDoc), top = (o.fvLhPage || 1) === 1 ? g.top1 : g.topN, r = o.getBoundingRect(true, true), bw = g.w, bh = g.bottom - top;
  let dx = 0, dy = 0;
  if (r.width <= bw) { if (r.left < g.x) dx = g.x - r.left; else if (r.left + r.width > g.x + bw) dx = g.x + bw - r.left - r.width; } else dx = g.x - r.left;
  if (r.height <= bh) { if (r.top < top) dy = top - r.top; else if (r.top + r.height > top + bh) dy = top + bh - r.top - r.height; } else dy = top - r.top;
  if (dx || dy) { o.set({ left: o.left + dx, top: o.top + dy }); o.setCoords(); }
}
canvas.on('mouse:down', e => {   // clicking the empty writing area of a blank letter starts the body text
  if (!letterDoc || !isLetterheadActive() || lhView.mode !== 'letter' || e.target || String(letterDoc.body || '').trim()) return;
  const g = lhGeometry(letterDoc), p = canvas.getPointer(e.e), top = lhView.page === 1 ? g.top1 : g.topN;
  if (p.x < g.x || p.x > g.x + g.w || p.y < top || p.y > g.bottom) return;
  const c = lhBodyChunks().find(x => (x.fvLhPage || 1) === lhView.page); if (!c) return;
  setTimeout(() => { canvas.setActiveObject(c); c.enterEditing(); c.selectAll?.(); c.setSelectionStart?.(0); c.setSelectionEnd?.(0); canvas.requestRenderAll(); }, 0);
});
canvas.on('object:moving', e => { if (letterDoc && lhView.mode === 'letter') lhConstrain(e.target); });
canvas.on('object:scaling', e => { if (letterDoc && lhView.mode === 'letter') lhConstrain(e.target); });
canvas.on('object:added', e => { const o = e.target; if (letterDoc && o && o.fvLhRole === 'content' && !lhBusy) setTimeout(() => { lhConstrain(o); canvas.requestRenderAll(); }, 0); });
/* fields/body follow the flow: not draggable, scalable or rotatable (they stay selectable and fully styleable) */
const lhFlowLock = { lockMovementX: true, lockMovementY: true, lockScalingX: true, lockScalingY: true, lockRotation: true, hasControls: false, hasBorders: true };
canvas.on('object:added', e => { const o = e.target; if (letterDoc && o && (o.fvLhRole === 'field' || o.fvLhRole === 'body')) o.set(lhFlowLock); });
/* selecting several things: never include objects that are locked by the current mode */
function lhSelectionGuard() {
  if (!letterDoc || S.restoring) return;
  const a = canvas.getActiveObject(); if (!a) return;
  if (a.type === 'activeSelection') {
    const ok = a.getObjects().filter(lhObjectInEditSet);
    if (ok.length !== a.getObjects().length) { canvas.discardActiveObject(); if (ok.length) canvas.setActiveObject(new fabric.ActiveSelection(ok, { canvas })); canvas.requestRenderAll(); }
  } else if (!lhObjectInEditSet(a)) { canvas.discardActiveObject(); canvas.requestRenderAll(); }
}
canvas.on('selection:created', lhSelectionGuard); canvas.on('selection:updated', lhSelectionGuard);
/* Fields and body cannot be deleted (hide a field with its checkbox); removed ones are put back. */
canvas.on('object:removed', e => {
  const o = e.target; if (!letterDoc || lhBusy || S.restoring || !o || !isLetterheadActive()) return;
  if (o.fvLhRole === 'field') setTimeout(() => { if (!canvas.contains(o)) { letterDoc.fields[o.fvLhField] = false; canvas.add(o); lhRelayout(); toast('Fields are hidden rather than deleted. Use the checkbox in Letter fields to show it again.'); } }, 0);
  else if (o.fvLhRole === 'body') setTimeout(() => { if (!canvas.contains(o) && !lhBodyChunks().length) { lhRelayout(); toast('The letter body cannot be deleted. Select its text and clear it instead.'); } }, 0);
});
/* ---- print preflight: advice only ---- */
function lhPreflight() {
  const d = letterDoc, g = lhGeometry(d), tips = [];
  if (d.type.fontSize / LH_PT < 9) tips.push('Body text is smaller than 9 pt: it may be hard to read when printed.');
  if (d.wm.on && d.wm.opacity > 0.2) tips.push('The watermark is quite strong. Keep it faint (under about 15%) so the letter stays readable.');
  const edge = canvas.getObjects().filter(o => LH_MASTER.includes(o.fvLhRole) && o.fvLhRole !== 'bg' && /text|image|group/.test(o.type)).filter(o => { const r = o.getBoundingRect(true, true); return r.left < g.print || r.top < g.print || r.left + r.width > g.W - g.print || r.top + r.height > g.H - g.print; });
  if (edge.length) tips.push(`${edge.length} header or footer item${edge.length > 1 ? 's sit' : ' sits'} within 5 mm of the paper edge. Many office printers cannot print there. Full-bleed colour bands are fine on a professional print.`);
  if ((d.pageCount || 1) > 1 && !d.contHeader) tips.push('Pages 2+ have no continuation header. Turn it on in Page setup if the letter is more than one page.');
  if (!(d.info.name || '').trim()) tips.push('Add your business name in Business details.');
  return tips;
}
function updateLetterheadStudio(format) {
  const d = letterDoc, f = lhEl('letterExportFields'), isPdf = format === 'pdf', isSvg = format === 'svg', n = d.pageCount || 1;
  f.hidden = false;
  ['rasterDimensions', 'transparentField', 'flyerPrintFields', 'businessCardPdfField', 'invitationPdfField', 'brochureExportFields'].forEach(id => { const x = $('#' + id); if (x) x.hidden = true; });
  $('#pdfDpiField').hidden = isSvg; $('#pdfDpiField span').textContent = 'Print resolution';
  const pages = lhEl('studioLetterPages').value === 'current' ? 1 : n, mm = lhPageMm(d), dpi = Number($('#studioDpi').value) || 300, plan = lhExportScale(dpi);
  const pre = $('#flyerPreflight'), tips = lhPreflight(); pre.hidden = false;
  pre.innerHTML = tips.length ? `<details class="export-checks"><summary>Print tips (${tips.length}) — optional</summary><ul>${tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul></details>` : '<p class="export-checks-ok">Ready to print.</p>';
  $('#studioCanvasSize').textContent = `${canvas.getWidth()} × ${canvas.getHeight()} px per page`;
  $('#studioOutputSize').textContent = isPdf ? `${round(mm.w, 1)} × ${round(mm.h, 1)} mm · ${pages} page${pages > 1 ? 's' : ''}` : isSvg ? `${pages} SVG file${pages > 1 ? 's' : ''}` : `${plan.w} × ${plan.h} px · ${pages} file${pages > 1 ? 's' : ''}`;
  $('#studioPrintSize').textContent = `${round(mm.w, 1)} × ${round(mm.h, 1)} mm${isSvg ? '' : ` · ${plan.dpi} DPI`}`;
  $('#studioBackground').textContent = 'Page colour, stationery and watermark included';
  $('#studioSummaryNote').textContent = (isPdf ? 'One PDF page per letter page at the real paper size. ' : pages > 1 ? 'Several pages are packed into one ZIP. ' : '') + 'Headers, footers, page numbers and the watermark (when on) appear exactly as in the page preview. Margin guides are never exported. Text is exported as high-resolution image data, not selectable text. Colours are RGB: this is not a CMYK or PDF/X file.';
}
function lhExportScale(dpi) {
  const W = canvas.getWidth(), H = canvas.getHeight(); let mult = clamp(dpi, 72, 600) / 150;
  while (W * mult * H * mult > 40e6 && mult > 0.5) mult *= 0.95;
  return { mult, dpi: Math.round(mult * 150), w: Math.round(W * mult), h: Math.round(H * mult) };
}
async function exportLetterhead(fmtName, options = {}) {
  const d = letterDoc; if (!d) return;
  const saved = { page: lhView.page, mode: lhView.mode }; showBusy('Preparing your letter…', 10);
  try {
    endPreview(); if (canvas.getActiveObject()?.isEditing) canvas.discardActiveObject(); canvas.discardActiveObject();
    lhRelayout({ noCommit: true, quiet: true });
    const n = d.pageCount || 1, list = options.pages === 'current' ? [lhView.page] : Array.from({ length: n }, (_, i) => i + 1), plan = lhExportScale(options.dpi || 300);
    const base = safeName(), mm = lhPageMm(d), files = []; let pdf = null;
    const quality = clamp((options.quality || 92) / 100, 0.5, 1);
    for (let i = 0; i < list.length; i++) {
      lhApplyView(list[i]); canvas.renderAll();
      if (fmtName === 'svg') { files.push({ filename: `${base}-page-${list[i]}.svg`, mime: 'image/svg+xml', blob: new Blob([canvas.toSVG()], { type: 'image/svg+xml' }) }); continue; }
      const type = fmtName === 'jpg' ? 'jpeg' : fmtName === 'webp' ? 'webp' : 'png';
      const url = canvas.toDataURL({ format: type, quality, multiplier: plan.mult, enableRetinaScaling: false });
      if (fmtName === 'pdf') {
        const { jsPDF } = window.jspdf, o = mm.w > mm.h ? 'l' : 'p';
        if (!pdf) pdf = new jsPDF({ orientation: o, unit: 'mm', format: [mm.w, mm.h], compress: true }); else pdf.addPage([mm.w, mm.h], o);
        pdf.addImage(url, 'PNG', 0, 0, mm.w, mm.h, undefined, 'FAST');
      } else files.push({ filename: `${base}-page-${list[i]}.${fmtName}`, mime: 'image/' + type, blob: dataUrlToBlob(url) });
    }
    if (fmtName === 'pdf') { pdf.setProperties({ title: $('#projectName').value || 'Letterhead' }); download(pdf.output('blob'), `${base}.pdf`); }
    else if (files.length === 1) download(files[0].blob, files[0].filename);
    else download(await buildZipBlob(files), `${base}-letter.zip`);
    toast(`Exported ${list.length} page${list.length > 1 ? 's' : ''}.`, 'ok');
  } catch (e) { console.error(e); toast('Export failed: ' + (e.message || e), 'error'); }
  finally { lhView.page = saved.page; lhView.mode = saved.mode; lhApplyView(); canvas.requestRenderAll(); hideBusy(); }
}

canvas.on('after:render', e => {   // registered after the precision overlay's own handler, which clears the overlay first
  if (!precisionOverlay || isOffscreenRender(e) || !isLetterheadActive() || !letterDoc) return;
  const c = precisionOverlay.getContext('2d'); if (c) lhDrawGuides(c, Math.max(S.zoom, 0.2));
});

/* The Letterhead page bar can be dragged out of the way (grip on its left), moved with the arrow keys, and reset with a double-click. */
(function lhDockDrag() {
  const dock = $('#letterDock'), grip = $('#lhDockGrip'); if (!dock || !grip) return;
  let drag = null;
  const place = (l, t) => {
    const host = dock.offsetParent || dock.parentElement, hw = host.clientWidth, hh = host.clientHeight, w = dock.offsetWidth, h = dock.offsetHeight;
    dock.style.left = Math.min(Math.max(l, 0), Math.max(0, hw - w)) + 'px'; dock.style.top = Math.min(Math.max(t, 0), Math.max(0, hh - h)) + 'px';
    dock.style.bottom = 'auto'; dock.style.transform = 'none';
  };
  const reset = () => { ['left', 'top', 'bottom', 'transform'].forEach(k => { dock.style[k] = ''; }); };
  grip.addEventListener('pointerdown', e => { const hr = (dock.offsetParent || dock.parentElement).getBoundingClientRect(), d = dock.getBoundingClientRect(); drag = { dx: e.clientX - d.left, dy: e.clientY - d.top, hr }; try { grip.setPointerCapture(e.pointerId); } catch {} e.preventDefault(); });
  grip.addEventListener('pointermove', e => { if (drag) place(e.clientX - drag.hr.left - drag.dx, e.clientY - drag.hr.top - drag.dy); });
  ['pointerup', 'pointercancel'].forEach(t => grip.addEventListener(t, () => { drag = null; }));
  grip.addEventListener('dblclick', reset);
  grip.addEventListener('keydown', e => {
    const step = e.shiftKey ? 40 : 12, k = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (e.key === 'Escape' || e.key === 'Home') { reset(); return; }
    if (!k) return; e.preventDefault(); const r = dock.getBoundingClientRect(), hr = (dock.offsetParent || dock.parentElement).getBoundingClientRect(); place(r.left - hr.left + k[0], r.top - hr.top + k[1]);
  });
  window.addEventListener('resize', () => { if (dock.style.top) place(parseFloat(dock.style.left) || 0, parseFloat(dock.style.top) || 0); });
})();
/* LETTERHEAD-END */

/* ---- start ---- */
(async function init() {
  icons(); syncSizeSelect(); renderBrand(); renderUploads(); loadTemplatePanel();
  document.body.classList.toggle('embedded', S.embedded);
  if (activeCreatePreset && editorParams.get('fresh') === '1') {
    resizeCanvas(activeCreatePreset.width, activeCreatePreset.height);
    syncSizeSelect();
    applyWorkspaceContext(activeWorkspaceContext.workspaceId, activeWorkspaceContext.presetId);
    // A new brochure starts as a valid Tri-fold · A4 document; the setup dialog opens once the editor is ready.
    if (isBrochureActive()) applyBrochureDoc(brochureDefaultDoc(), { skipCommit: true });
    if (isLetterheadActive()) lhInitFresh();
    if (!editorParams.get('project_name')) $('#projectName').value = `Untitled ${activeCreatePreset.title.toLowerCase()}`;
  }
  const customCanvasWidth = Number(editorParams.get('custom_width') || 0), customCanvasHeight = Number(editorParams.get('custom_height') || 0);
  if (editorParams.get('fresh') === '1' && Number.isInteger(customCanvasWidth) && Number.isInteger(customCanvasHeight) && customCanvasWidth >= 64 && customCanvasHeight >= 64 && customCanvasWidth <= 10000 && customCanvasHeight <= 10000) {
    resizeCanvas(customCanvasWidth, customCanvasHeight);
    syncSizeSelect();
  }
  loadFont('Inter').then(() => canvas.requestRenderAll());
  fitZoom(); renderProps();

  // expose the helpers FIRST so mobile.js (pinch-zoom etc.) can use them right away
  window.FlowvaEditor = { canvas, exportAs, loadFromUrl, setZoom, fitZoom, getZoom: () => S.zoom, isFitted, resizeCanvas, addText, commit, toast, openExportStudio, openPublishTemplate, renderProps, renderLayers, addImage, removeBG, openQrDialog };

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
  if (isBrochureActive() && freshSession && brochureDoc && !S.sourceUrl && !workspaceProjectId) openBrochureSetup({ first: true });
  startRenderLoop();
  if (S.embedded) {
    const parentWindow = window.opener || window.parent;
    if (CONFIG.MARKETPLACE_ORIGIN) parentWindow.postMessage({ type: 'FLOWVA_EDITOR_READY' }, CONFIG.MARKETPLACE_ORIGIN);
    if (CONFIG.DELVA_ORIGIN) parentWindow.postMessage({ type: 'FLOWVA_EDITOR_READY' }, CONFIG.DELVA_ORIGIN);
  }
})();

})();