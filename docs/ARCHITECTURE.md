# Architecture

FlowvaEditor is a static, no-build web application. One editor shell hosts every workspace; a registry decides which presets and tools each workspace offers.

## Pages and load order

- `index.html` is the workspace home: six category cards, a creation modal, local projects and a template area. It loads `app.js`, `app.css` and `hero-search.js`.
- `editor.html` is the editor. Scripts load in this order: `config.js`, `capabilities.js`, `workspaces/registry.js`, `api/client.js`, `project-engine.js`, the `vendor/` libraries, `editor.js`, then `mobile.js`.
- `workspaces/registry.js` is the single source of truth for workspaces and presets. Both pages read it; neither keeps its own list.

## Workspace registry

Each workspace defines an id, display name, status (`active`, `limited`, `planned`), editor type (`design-canvas`, `timeline-canvas`, `scene-3d`), presets with their pixel dimensions, and notes on export and limitations. Presets also carry an export profile (default format, print or web) and a recommended export format.

The registry describes behaviour; it is not an authorization layer. FlowvaMarket must enforce listing type and ownership on the server (see [INTEGRATION.md](INTEGRATION.md)).

Launch flow:

1. The home page validates the chosen workspace and preset against the registry and opens `editor.html?workspace_id=…&preset_id=…&fresh=1`.
2. The editor re-validates both ids, falls back to a safe default for unknown values, shows the workspace and preset in the top bar, and sizes the canvas.
3. `workspaceId` and `presetId` are stored in the project metadata, so a reopened project returns to the same workspace.
4. A `planned` workspace shows a coming-soon state and never opens an empty editor.

## Canvas and shared tools

All design workspaces use one Fabric canvas, one layer model and one history stack (undo/redo snapshots). Shared tools include text and typography (bundled local fonts loaded on demand), gradients, shapes and a vector library, image frames and masks, photo effects, QR codes (vector groups), alignment and distribution, snapping, grid, rulers and guides, safe-area and 3 mm margin overlays, and layers.

Specialist presets add panels and logic on top of this canvas. They must not introduce a second canvas, a second export dialog or a second undo system.

Editor-only guides (grid, rulers, fold lines, letterhead margins) are drawn on a separate, non-interactive overlay canvas, not as Fabric objects, so they stay out of exports and never intercept clicks. Handlers on that overlay must ignore renders whose context is not the visible canvas (`isOffscreenRender`); Fabric also fires `after:render` for thumbnails and exports.

## Project model and persistence

- **Browser projects** are stored in IndexedDB by `project-engine.js`. Save and autosave handle static canvases only. If a design contains video, audio or Lottie media, saving pauses with a warning so a project never appears saved with its media missing.
- **`.flowva` download** is the portable, editable project package (format version 2). It embeds canvas data, video/audio source bytes, Lottie JSON and audio track timing, plus workspace metadata and the preset's own document (`flowva.brochure`, `flowva.letterhead`). The combined embedded media limit is 100 MB, an application safety limit rather than a browser quota. Base64 adds roughly one third to the size.
- Reopening a `.flowva` file decodes embedded `data:` URLs directly into Blobs. The page's Content-Security-Policy blocks `fetch()` on `data:` URLs, so any code that converts a data URL must use the helper `dataUrlToBlob`, never `fetch`.
- Video elements restored from a package must have their `width` and `height` set from `videoWidth` and `videoHeight` before being bound to a Fabric image (`sizeVideoEl()`), because Fabric 5 draws using `naturalWidth || width`.
- Lottie files that reference separate image files may not be self-contained. Browser codec support varies.
- The workspace shows an approximate low-storage warning at 85% of the reported browser quota when the Storage API is available. A downloaded `.flowva` is intentionally not duplicated into IndexedDB.

## Specialist presets

**Business card and Invitation.** Two independent sides held in one Fabric document. Objects carry a side tag (`fvBusinessCardSide`, `front` or `back`); the layers panel, selection and export filter by the active side. Export can produce a two-page PDF (front, then back) with optional 3 mm bleed (edge pixels extended) and crop marks. Invitation adds structured event details, event-themed starter designs, an external RSVP link used only as a QR destination, and a shared vector QR tool. FlowvaEditor does not collect RSVPs.

**Brochure Page.** The preset owns a brochure document (format, paper, orientation, units, bleed, safe margin, fold allowance) stored in `flowva.brochure`. Formats are bi-fold, tri-fold, Z-fold, gate-fold and accordion (4–8 panels), on A4, A3, US Letter, US Legal or a custom sheet. Panel sizes come from pure geometry functions; the canvas includes the bleed margin and works at 150 DPI. Outside is the `front` side and Inside is the `back` side. Panel membership is decided by an object's centre. The folded and opened previews are CSS 3D built from the user's real artwork. Export (PDF with true page size, crop and fold marks, optional "not for print" guide reference; PNG, JPEG, WebP, SVG per side) runs through the shared Export Studio, and multiple files are packed into one ZIP by an in-editor store-only writer (`buildZipBlob`).

**Letterhead.** The document lives in `letterDoc` and is saved as `flowva.letterhead = { doc, view }`.
- Master stationery objects exist once and are shown per page by role: `hdr1` (first-page header), `hdrN` (continuation header), `ftr` (footer and page number), `bg` (background and pattern), `wm` (watermark). They are not copied per page.
- Letter objects have the role `field` (thirteen optional correspondence fields), `body` (one text box per page, produced by pagination) or `content` (anything else added in letter mode).
- *Write letter* mode locks all master objects; *Edit stationery* locks the letter and unlocks the master. Fields and body flow automatically, so they cannot be moved; fields are hidden by checkbox rather than deleted.
- Pagination is real: the body is stored once, Fabric measures wrapped lines, and a greedy pass fills each page's writing area. The closing block stays with at least two lines of body text.
- A new Letterhead is a blank page with guides only. Choosing a template adds the stationery, sample business details and, if the letter is still empty, a sample letter.
- Business details (name, slogan, address, phone, email, website, social) and three brand colours are linked to stationery objects and update them on every page.
- On screens up to 900 px wide a page bar (previous, next, preview, Stationery, Tools) and a bottom sheet replace the side panel. The bar can be dragged out of the way.

## Export pipeline

One Export Studio dialog serves every workspace. `exportAs` routes to a preset-specific exporter (`exportLetterhead`, `exportBrochure`, the two-sided business card and invitation PDF) when one applies, and otherwise exports the canvas directly.

- Raster output: PNG, JPEG, WebP (needs browser encoder support) at a chosen width or DPI. Transparent PNG uses an explicit alpha-zero background.
- SVG: Fabric's SVG serialisation. PDF: jsPDF with the page rendered as an RGB raster at the chosen DPI (72–600), page size derived from the artwork or the preset's physical size.
- Output is capped at about 40 megapixels per page (higher for brochures) and reduced automatically.
- Video export is available only in workspaces with a timeline.
- TIFF is withheld until a real encoder exists. There is no CMYK, ICC or PDF/X support.

## Responsive shell

`responsive.css` and `mobile.js` provide the phone and tablet layout: a bottom navigation rail with slide-up sheets, Undo/Redo in the top bar, pinch-zoom and a precision toolbar. The breakpoint is 900 px. The canvas re-fits automatically while the view is still in automatic-fit mode; a zoom chosen by the user is never overridden. Letterhead's bottom sheet and Brochure's floating toolbar are coordinated with the shell so only one bottom panel is open at a time.

## Embedded mode and Market messaging

When the editor runs inside an iframe or popup (or with `?embed`), it uses `postMessage` with the origin set in `config.js` (`MARKETPLACE_ORIGIN`): it sends `FLOWVA_EDITOR_READY` and `FLOWVA_EXPORT_DONE`, and accepts `FLOWVA_LOAD_FILE` from that origin only. This legacy channel is described, with its security implications, in [INTEGRATION.md](INTEGRATION.md).