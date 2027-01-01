# Changelog

Changes are grouped by area. Everything below is implemented; unless a line says otherwise, acceptance in real browsers and on real devices is still outstanding (see [docs/ROADMAP.md](docs/ROADMAP.md)).

## Unreleased

### DELVA AI integration
- Added a trusted-parent `FLOWVA_DELVA_LOAD_VIDEO` message for receiving a generated MP4/WebM Blob from the DELVA frontend after FlowvaMarket has authenticated the user and its backend has retrieved the protected video. The editor checks the configured DELVA origin and exact opener/parent window. The editor validates origin, Blob size and media type, then uses its existing video-layer/timeline and editable project media model. DELVA prompt and creative settings are saved as layer metadata in the `.flowva` project. See [DELVA-HANDOFF.md](DELVA-HANDOFF.md). FlowvaMarket launcher/session hand-off and production credit enforcement are not yet complete.


### Foundation
- Home page with six workspace cards, search, a creation modal, and a Templates area for recent, purchased and discoverable templates. Purchased and recent sections stay hidden until data exists. All artwork is local.
- Single workspace and preset registry (`workspaces/registry.js`) used by the home page and the editor.
- The editor opens with the chosen workspace and preset, shows them in the top bar, and stores them in the project so reopening returns to the same workspace. Older projects without workspace data still open.
- Local font library bundled with the app and loaded on demand; no runtime font CDN in the editor.
- Phone and tablet shell: bottom navigation with slide-up sheets, Undo and Redo in the top bar.

### Shared design tools
- Gradient studio: linear and radial gradients with two to five stops, angle, and live preview.
- Typography: searchable font library, text effect presets (neon, halo, fire, ice, gold, chrome, retro, extruded), and glow controls in Properties.
- Shapes, expanded vector library, strokes, borders, shadows and effects.
- Images: frames and masks, duotone, grain and texture, quick looks, and coalesced filter previews while dragging sliders.
- Precision and print layout: optional grid, snapping with smart alignment guides, rulers and persistent guides, safe-area and 3 mm margin overlays, canvas alignment and distribution. Overlays are editor-only and never exported.
- One searchable icon library with Outline, Duotone and Badge styles.
- Shared vector QR code tool with contrast checking, error-correction levels and placement that depends on the workspace.
- Multi-select with Shift, Ctrl and Alt targeting for overlapping objects.
- Export Studio: PNG, JPEG, WebP, SVG and PDF in one dialog, preset-recommended defaults, PDF resolution 72–600 DPI, explicit transparent PNG, and video export on timeline workspaces.

### Presets
- **Business card:** independent front and back sides and a two-page PDF.
- **Invitation:** structured event details and event-themed starter designs for eight event types, optional external RSVP link used as a QR destination, vector QR, two-sided PDF with optional bleed and crop marks, basic preflight.
- **Flyer:** eight content starters, photo frames, optional bleed and crop marks, advisory preflight.
- **Brochure Page:** fold-aware document for bi-fold, tri-fold, Z-fold, gate-fold and accordion on A4, A3, US Letter, US Legal and custom sheets; Outside and Inside panels with copy, fit and select; fold guides and snapping; nine template categories in two looks; folded and opened preview; print export with true page size, bleed, crop and fold marks, a "not for print" guide reference, and one ZIP when several files are produced; compact phone toolbar.
- **Letterhead:** reusable master stationery (first-page header, continuation header, footer, background, watermark) with Write and Edit modes that lock one or the other; business details and brand colours that update every page; thirteen optional correspondence fields; a body that flows across pages; five page-number formats; page navigator and all-pages preview; twelve stationery templates; text or logo watermark; page sizes A4, A5, US Letter, US Legal and custom in portrait or landscape; a blank start where a template supplies sample content; draggable page bar and a phone layout with a bottom sheet; multi-page PDF and per-page raster or SVG export.

### Fixes
- Letterhead PNG, JPEG and WebP export failed because the data URL was converted with `fetch`, which the Content-Security-Policy blocks. It now uses the existing `dataUrlToBlob` helper.
- The canvas could appear zoomed into one corner: the precision overlay resized itself during off-screen renders (thumbnail, export, preview). Overlay handlers now ignore renders that are not on the visible canvas.
- Auto-fit now ignores a workspace that is not laid out yet and re-fits when the workspace resizes; a zoom the user chose is never overridden.
- `.flowva` export of mixed media failed when it tried to re-read a temporary `blob:` URL; the original file bytes are now retained and written directly.
- Videos were invisible after reopening a `.flowva` file; the video rebind now runs after the canvas has finished loading and sizes the element from its real dimensions.
- Export dialogs and the QR dialog no longer hide a focused element from assistive technology; focus returns to the control that opened them.
- History snapshots are serialised off the timer callback to keep large projects responsive.