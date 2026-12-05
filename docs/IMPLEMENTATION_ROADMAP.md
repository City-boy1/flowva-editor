# FlowvaEditor implementation roadmap

**Rule:** one milestone per AI/developer task and one Git commit per completed milestone. Do not hand the whole repository to an AI unless a task explicitly requires it. Start with the smallest task brief under `docs/tasks/` and provide only the named files plus directly imported dependencies.

## Delivery approach

Every milestone must produce a visible improvement, pass its acceptance checks, and leave the application runnable. Keep a known-good commit after every milestone. Do not begin the next milestone while the current one has unresolved regressions.

## Stage 0 — Establish the real baseline

**Visible result:** no UI change; a reliable baseline and test checklist exist.

- Confirm the exact branch/commit and source archive being used.
- Run syntax checks and launch the current app locally.
- Record the five active category routes, 3D coming-soon state, current editor tools, export menu, save limitations and Market backend disabled state.
- Capture screenshots and representative sample files for later comparison.
- Do not refactor or redesign.

**Git checkpoint:** `chore: record FlowvaEditor baseline`  
**Task:** `docs/tasks/EDITOR-00-BASELINE.md`

## Stage 1 — Workspace registry (foundation)

**Visible result:** no major visual change; category and preset data come from one clear registry.

- Define all six workspace IDs and active/limited/planned states.
- Move category metadata and preset definitions into a dedicated registry without changing current preset behaviour.
- Record editor type, tools, panels, presets, imports, exports and acceptance tests per workspace.
- Keep 3D marked planned.

**Git checkpoint:** `feat: add workspace configuration registry`  
**Task:** `docs/tasks/EDITOR-01-WORKSPACE-REGISTRY.md`

## Stage 2 — Category-aware launch and project metadata

**Visible result:** selected workspace and preset are visible in the editor and remain attached to the project after save/reopen.

- Pass `workspaceId` and `presetId` through the existing creation flow.
- Initialize the appropriate current module/configuration.
- Show category-specific title, preset dimensions and relevant tool groups.
- Do not claim specialist modules that do not yet exist.

**Git checkpoint:** `feat: launch editor with selected workspace context`  
**Task:** `docs/tasks/EDITOR-02-WORKSPACE-LAUNCH.md`

## Stage 3 — Complete Graphic Design workspace

**Visible result:** Graphic Design is a dependable, polished workspace with its own useful tool groups and verified exports.

- Audit existing tools before adding anything.
- Improve gaps in typography, shape/image handling, alignment, guides, dimensions, backgrounds and print controls.
- Add only tools that can be completed and tested in the task.
- Verify PNG/JPG/PDF output. PSD/SVG are separate format tasks, not assumed.

**Git checkpoint:** `feat: complete graphic design workspace`  
**Task:** create a small `EDITOR-03` brief from the actual gaps found after Stage 2.

## Stage 4 — Social Media workspace

**Visible result:** platform-specific preset picker, correct dimensions and visible safe zones; export selected variants.

- Build a data-driven platform/preset list.
- Add safe-zone overlays and multiple artboards/variants only as separately testable increments.
- Keep unsupported platforms and output types out of the UI.

**Git checkpoint:** `feat: add social media workspace presets and safe zones`

## Stage 5 — Documents & Publishing workspace

**Visible result:** real page-based document editing, not just one canvas labelled as a document.

- Start with page model, page navigation, page dimensions and multi-page PDF export.
- Then add text flow, headers/footers, page numbers and richer layout as separate tasks.
- Do not promise DOCX until a writer is implemented and verified.

**Git checkpoint:** `feat: add multi-page document workspace`

## Stage 6 — Logo & Branding workspace

**Visible result:** branding-specific creation workflow with transparent export and reusable palette/brand settings.

- Audit current Fabric primitives before implementing vector-specific features.
- Add path/node editing only if supported by the selected vector model.
- SVG export must include sanitization/security tests.

**Git checkpoint:** `feat: add logo and branding workspace`

## Stage 7 — Video & Motion workspace

**Visible result:** clear timeline/media workflow with verified final video output and reliable editable project backup.

- Audit timeline, media import, trim/split, audio, timing and animations.
- Fix and test playback/export by browser/codec.
- Keep `.flowva` as editable project package; video export is flattened output.
- FCPXML is a later interchange task, not a prerequisite for basic video export.

**Git checkpoint:** `feat: strengthen video and motion workspace`

## Stage 8 — Export and format capability system

**Visible result:** export menu changes correctly with workspace and only shows supported outputs.

- Refine `capabilities.js` into explicit create/open/edit/convert/export capability data.
- Add format-specific options, validation, progress and error messages.
- Add fixtures and tests before enabling each format.
- Prioritize reliable PNG/JPG/PDF/video, then separately evaluate SVG/PSD/GLB/FCPXML.

**Git checkpoint:** `feat: make exports capability-aware`

## Stage 9 — FlowvaMarket public template discovery

**Visible result:** real approved Market templates appear in the editor for guests; each Get button opens the exact selected product.

- Market developer completes Market-01 public catalogue.
- Editor maps Market response fields to template cards; no mock listings.
- Preserve exact `listingId`, `typeCode` and `productUrl`.

**Git checkpoint:** `feat: connect public FlowvaMarket template catalogue`  
**Market hand-off:** `docs/FLOWVAMARKET_HANDOFF.md`, Market-01.

## Stage 10 — Exact purchase return and edit purchased template

**Visible result:** a buyer acquires one template and returns to edit that same template in a private copy.

- Market completes exact-listing checkout return and secure ticket/session exchange.
- Editor validates returned listing ID/type, checks capability, opens source and saves a private copy.
- Add purchased library using Market-owned purchase data.
- Unsupported formats show a clear unavailable/download action; no fake Edit button.

**Git checkpoint:** `feat: add secure purchased template editing`  
**Market hand-off:** Market-02, Market-03 and Market-04.

## Stage 11 — Creator publish hand-off

**Visible result:** creator can prepare an export and continue in the existing Market creator upload/listing flow.

- First increment: open existing upload form and let creator manually attach source/preview.
- Later increment: optional scoped upload/draft attachment token.
- Market owns listing details, pricing, validation, draft, moderation and publication.
- Verify approved creator listing returns to the public catalogue.

**Git checkpoint:** `feat: hand off creator exports to FlowvaMarket`  
**Market hand-off:** Market-05.

## Stage 12 — 3D & Models

**Visible result:** a real 3D viewport and model workflow, or keep the card clearly marked planned until it is genuinely ready.

- Implement scene model, viewport, object transforms, materials and camera in separate tasks.
- GLB import/export is the first target.
- FBX conversion is optional and must warn about fidelity loss.

**Git checkpoint:** `feat: add 3d model workspace`

## Stage 13 — Production hardening

**Visible result:** release candidate with repeatable automated/manual verification.

- Browser tests and CI, security review, file fuzz/size tests, CSP/headers, CORS/session review, accessibility, performance, dependency/licence audit, backup/rollback and deployment notes.
- Record real results; never invent Lighthouse scores or claim a security audit that did not occur.

**Git checkpoint:** `chore: prepare FlowvaEditor production release`

## Stage 3 — Graphic Design workspace (module-level plan)

Stage 3 is being delivered as focused, independently reviewable increments rather than one large redesign. The detailed scope, status, dependencies and acceptance notes live in [`docs/TASK-03-MODULE-ROADMAP.md`](docs/TASK-03-MODULE-ROADMAP.md).

- **03.1 Custom Gradient Studio — Implemented.** User confirmed the delivered gradient workflow works.
- **03.2 Professional Typography — Updated by 03.4.3.** The current picker uses bundled local fonts; custom font upload and CDN loading are removed.
- **03.3 Shapes & Visual Effects — Delivered; user acceptance pending.** Expanded editable shapes, appearance controls and shadow effects are included.
- **03.4 Image Editing & Composition — User reports the repair is working; 03.4.2 and 03.4.3 polish delivered, current acceptance pending.**
- **03.4.3 Offline Typography & Workspace Cleanup — Delivered; user acceptance pending.** Local font library, right-panel search, true text glow and category-aware timeline visibility.
- **03.5.1 Precision Tools — Delivered; browser acceptance pending.** Optional low-contrast 50 px grid, object snapping toggle, transient smart alignment guides, canvas alignment and multi-object distribution. Print preparation remains for 03.5.2.
- **03.6 Export — 03.6.1/03.6.2 foundation and 03.6.3 direct UX delivered in code; browser acceptance pending.** Supports PNG/JPEG/WebP/SVG/PDF, direct one-click dialog launch, format-specific summary icons/notes, and preset-recommended defaults. PDF remains single-page raster artwork; browser WebP encoder support is checked at export time.
- **03.7 Graphic Design Workspace UX — First context-aware increment delivered; specialist capability work remains planned.** All 11 Graphic Design presets share the common editor, while preset profiles now configure export defaults, workflow notes and print-only trim controls. See `docs/audits/GRAPHIC-DESIGN-GAP-REPORT.md`.
- **03.8 QA & Release Readiness — Planned.**

## Current status tracker

| Stage | Status | Evidence / next action |
|---|---|---|
| 0 Baseline | Documentation updated; runtime baseline still needs developer/browser run | Use `EDITOR-00-BASELINE.md` |
| 1 Workspace registry | Implemented; automated checks pass; manual browser verification pending | `workspaces/registry.js`; `tests/workspace-registry.test.js`; homepage and editor consume the same registry |
| 2 Workspace launch | Implemented in the supplied source bundle; browser acceptance pending | `app.js`, `editor.html`, `editor.js`; syntax, workspace-resolution and `.flowva` metadata round-trip checks pass |
| 3 Graphic Design | In progress — shared tools audited across 11 presets; first preset-aware defaults delivered; specialist gaps remain | `docs/audits/GRAPHIC-DESIGN-GAP-REPORT.md`; browser acceptance pending |
| 4 Social Media | Not started | Wait for Stage 3 foundation |
| 5 Documents | Not started | Page-based module required |
| 6 Logo & Branding | Not started | Vector capability audit required |
| 7 Video & Motion | Existing foundation; completion not verified | Browser/codec verification and specialist UX |
| 8 Export system | Direct export UX and PNG/JPEG/WebP/SVG/PDF selection delivered in code; browser acceptance pending | Verify actual MIME/output, transparency pixels, PDF sizing; batch and professional print colour/bleed remain incomplete |
| 9 Public catalogue | UI placeholders/facade exist; backend disabled | Market-01 |
| 10 Purchase/edit | Not verified against live Market | Market-02/03/04 |
| 11 Creator publish | Not verified; secure hand-off not complete | Market-05 |
| 12 3D | Planned only | Begin only after earlier modules and priorities are reviewed |
| 13 Hardening | Not started | Full release gate |

## Rules for GitHub delivery

- One milestone = one branch or clearly isolated change set and one focused commit (more commits are fine for a multi-step milestone, but keep them scoped).
- Never commit secrets, `.env` files, private customer templates, paid source fixtures or large model assets without licence review.
- Keep a clean, runnable main branch. Push after acceptance checks, not after an untested rewrite.
- Include in every pull request: purpose, changed files, visible result, checks run, manual QA, limitations and rollback note.
- Update this tracker and `BASELINE.md` after material changes.


### Task 03.4.2 — Image controls, typography and gradient polish
- **Status:** Implemented; user retest pending.
- Reduced repeated image-filter work while sliders are dragged by coalescing previews and applying the final value immediately on release.
- Added selectable colour glow for text, improved font specimens and selected-font feedback, a visible Trapezoid tile, clearer selected states for image quick looks/masks and shapes, and random gradient generation.
- Browser runtime acceptance remains pending user retest.


## Task 03.4.3 — Offline typography and workspace cleanup

**Status:** Implemented in code; user acceptance pending.

- Replace runtime Google Fonts requests with a bundled, self-hosted font library and local font-face definitions.
- Keep 19 varied font families available locally; load the selected faces on demand and retain existing embedded font data for older projects.
- Remove the custom font upload workflow.
- Keep font-family selection and search in the right-hand Properties panel; keep the left Text panel focused on adding text blocks.
- Move glow styling into Text Properties; preserve the text fill and apply a true colored shadow glow with adjustable strength.
- Remove duplicate Brand Kit font insertion controls.
- Show the timeline and per-object animation/timing controls only in the Video & Motion workspace, on desktop and mobile.

**Checks:** JavaScript syntax, HTML parsing, local-font inventory, no remote font CDN references, and ZIP integrity. Browser interaction acceptance remains with the user.


### Task 03.4.4 — Local font loading correction and text-effect presets
- **Status:** Implemented; user retest pending.
- Corrected the Lobster local font alias and changed font loading to explicitly load the selected WOFF2 face from `assets/fonts/`.
- Removed font-family styling from every dropdown row so opening/searching the picker does not eagerly load the entire library.
- Replaced the generic glow slider with 13 selectable text-effect tiles using a letter-A preview, including multiple neon colours, halo, fire, ice, gold, chrome, retro and extruded 3D looks.
- Text effect selection is serialized; clearing an effect restores the original fill, stroke and shadow.
- Verification: JavaScript syntax, local font inventory, and ZIP integrity; live browser acceptance remains pending.


**Text-panel follow-up:** Text-effect preset cards are placed in the left Text panel; manual shadow preset and custom colour/blur/offset controls remain available in Properties for text objects. Runtime acceptance remains pending user testing.


## Task 03.5 — Precision & Print Layout

- **03.5.1 follow-up:** Grid and Snap controls now use capture-phase delegated pointer/click handling above Fabric's canvas layers. The floating precision toolbar can be dragged by its grip; it starts in the same top-left position and remains inside the workspace.
- **03.5.2 print preparation:** Added optional rulers, draggable persistent guides (double-click near a guide to remove it), safe-area and 3 mm trim-margin overlays, and a selectable PDF output DPI (72/150/300/600). Guides and overlays are editor-only and are not included in PNG/JPG/PDF output. PDF page dimensions are derived from artwork pixels and selected DPI.
- **Checks:** JavaScript syntax, HTML parsing/ID uniqueness, and ZIP integrity. Browser interaction, physical print calibration and device-specific acceptance remain pending.


### Task 03.5 precision-overlay corrective pass
- Precision overlays (grid, rulers/guides, safe area and 3 mm margin) initialize hidden; snapping initializes disabled to avoid unexpected object movement.
- Precision controls use direct button listeners with synchronized `aria-pressed` and active states for reliable on/off behaviour.
- Grid spacing is reduced in density to 100 design pixels and its opacity is substantially lowered.
- Persistent ruler guides are displayed only while Rulers is enabled; disabling Rulers removes the ruler UI and clears its guides so no stale lines return unexpectedly.
- Browser interaction acceptance remains pending.


### Task 03.5 precision-toolbar interaction refinement
- The precision toolbar grip now acts as both collapse/expand control and drag handle: a tap toggles between compact grip-only and expanded toolbar; press/hold and move repositions it.
- Keyboard Enter/Space also toggles the toolbar. A movement threshold distinguishes dragging from tapping.
- Disabling Snap clears smart alignment lines immediately; smart lines render only while Snap is enabled and an object is actively moving.
- Disabling Rulers clears all ruler-created guides and temporary guide state. Grid, safe-area and 3 mm margin overlays are independently toggled and redraw immediately.
- DPI remains a print-export resolution selector, not an on/off overlay; it does not change objects on the canvas.
- Safe-area and 3 mm margin guides are visual-only and never change object position, size or appearance. The current 3 mm guide is an inset trim-margin reference, not canvas-expanding bleed.
- Browser interaction acceptance remains pending.


## Task 03.6.2 — Export consolidation and format coverage

- **Implemented in code; browser acceptance pending.** Static exports use a direct Export dialog (PNG, JPEG, WebP, SVG, PDF); the Export button opens it immediately, with no intermediate menu. Duplicate quick static export actions and duplicate precision-toolbar DPI selector removed. Video export is category-gated to timeline-enabled workspaces. Transparent PNG now uses an explicit alpha-zero background during export. TIFF is withheld until a genuine encoder is available. See `docs/tasks/EDITOR-03.6-PROFESSIONAL-EXPORT-STUDIO.md`.


## Task 03.7.3 — Business Card Two-Sided Workflow
- Implemented independent Front / Back editing within the existing canvas document; side objects remain serialized together for compatibility with current save and history paths.
- Browser acceptance is pending. The 3 mm guide remains visual only; true bleed, crop marks, CMYK/PDF-X and combined two-page PDF are not claimed.


## Task 03.7.4 — Business Card PDF and precision-toolbar polish

**Status:** Implemented in code; browser acceptance pending.
- Precision toolbar starts collapsed so the Business Card Front / Back selector remains visible.
- Business Card PDF can export both sides as two pages (Front, then Back), or only the currently selected side.
- The original selected side is restored after PDF capture. Other presets keep their existing single-page PDF export.
- Output is raster PDF, not editable vector PDF/PDF-X; true bleed, crop marks and CMYK/ICC remain unsupported.


## Task 03.7.5 — Invitation preset foundation (supplied baseline)

**Status:** Existing implementation present in the supplied source; browser acceptance pending.

- The Invitation-only Elements panel contains three Fabric starter groups: Invitation opening, Event details and RSVP details. These are optional user-inserted blocks, not mandatory page content.
- The Event details group contains editable date/time, venue/address and dress-code placeholders. The RSVP group is a manually inserted placeholder; it does not collect guest responses.
- The supplied `editor.js` already contains independent Front / Back object-side tagging, side switching, side-aware layer filtering and two-page invitation PDF export. Objects are stored together in the existing Fabric document and tagged by side.
- The supplied `editor.html` already contains a two-sided Invitation switcher and front/back PDF export controls. The earlier description of the preset as one-sided was inaccurate.
- Existing canvas, object, save, project and export systems are reused. No separate canvas or backend is introduced.

## Task 03.7.6 — Invitation structured details and browser QR workflow

**Status:** Core workflow implemented in source; automated source checks run; browser and print acceptance pending.

- Added a structured Invitation event form for event type, title, host/organizer, names, date, time, venue, address, dress code and additional information.
- Added an action that creates individual editable Fabric text objects from populated event fields. Event form values are saved in the existing `.flowva` project metadata and restored when the project is reopened.
- RSVP is optional. The preset may hold an external RSVP URL for QR linking, but FlowvaEditor does not host forms, collect guest responses, store a guest list or display response results. Users without an external response service can leave RSVP disabled and complete the invitation normally.
- Added QR destination entry for external RSVP links or general-purpose destinations, including maps, event websites and custom links. QR encoding runs in the browser using QRCode.js; there is no QR API or backend dependency.
- Added foreground/background colour selection, L/M/Q/H error-correction selection, a minimum 4.5:1 dark-on-light contrast check, an in-dialog preview and a test link for HTTP(S) destinations.
- The first QR implementation inserted high-resolution raster images. The follow-up vector increment below replaces new QR insertions with grouped Fabric vector paths while retaining compatibility with previously saved raster QR objects.
- Existing front/back switching and two-page invitation PDF export are preserved. PDF output remains RGB raster and is not CMYK, PDF/X or a printer-certified preflight.

## Task 03.7.7 — Invitation vector QR and event text synchronization

**Status:** Implemented in source; static checks run; interactive/browser acceptance pending.

- New QR insertions are now a Fabric group containing a vector background and a compound vector path for dark QR modules. The group includes a four-module quiet zone and retains its URL, colours, error-correction level and module count in the existing Fabric serialization path.
- QR objects remain movable, scalable and editable as a grouped vector object. Properties can update the URL, colours and error correction; updating rebuilds the vector paths while retaining the object's position, size, rotation, layer identity and invitation side.
- Existing raster QR objects saved by the previous increment remain editable; using **Update QR** rebuilds them as vector groups while preserving their current placement and approximate dimensions.
- Generated event text now mirrors edits back into its corresponding structured event field as the user types on the canvas. Dress-code label text is normalized before it is written back to the form.
- Invitation PDF preflight now reports approximate QR physical width/module pitch at the selected DPI and reminds users to scan the final exported/printed output. These are advisory estimates, not a scannability certification.
- RSVP collection remains deliberately out of scope. Optional external RSVP links are only destinations; FlowvaEditor does not collect or display responses.

**Not implemented / limitations:**
- Full offline QR library loading remains incomplete. QRCode.js 1.0.0 is still loaded from jsDelivr; encoding itself runs locally after the script loads. A self-hosted copy and its MIT license notice are needed for fully offline operation. The source archive did not include a local vendor copy, and no extra vendor file was added under the four-file scope.
- Physical-device scanning and print-proof verification cannot be completed in this environment. The preflight size estimates and contrast validation do not guarantee scanning across printers, paper, lighting or devices.
- QR vector output is a Fabric group containing vector paths, not one semantic QR primitive. It scales without raster pixelation and remains editable as a group; PDF export still rasterizes the page through the existing export system.
- Centralized RSVP collection, hosted response forms, guest lists, notifications, analytics, online publishing and cross-device synchronization are not implemented and are not planned for this increment. These require an approved external/shared service.
- The supplied archive omits runtime files referenced by `editor.html` (including `responsive.css`, `mobile.js`, `project-engine.js`, and the `vendor/` and `assets/` directories). Consequently, full browser regression, `.flowva` round-trip, export and responsive-device tests could not be run from this archive.
- The Invitation preset metadata in `workspaces/registry.js` was corrected in Task 03.7.8 to describe its independent front/back designs and current structured-details/optional-QR workflow. At that milestone, the QR generator UI was still exposed only through the Invitation workflow; Task 03.7.9 subsequently exposes it as a shared tool with workspace-specific placement in Elements.

**Files changed in this increment:** `editor.html`, `editor.js`, `IMPLEMENTATION_ROADMAP.md`, `workspaces/registry.js`, and `style.css` for contextual QR placement styling.

**Checks actually performed for this increment:** Node.js syntax check for `editor.js`; HTML parsing and duplicate-ID check; static inspection of QR matrix-to-vector construction, object property serialization, event-field synchronization hooks and QR print-preflight calculations. No browser interaction, real QR scan, physical print or end-to-end project round-trip test is claimed.

**Dependency note:** `editor.html` loads `qrcodejs@1.0.0` from `https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js`. The current Content Security Policy already permits `https://cdn.jsdelivr.net`. Offline operation still requires a local copy of this library and its MIT license notice.


## Task 03.7.8 — Invitation workspace registry metadata correction

**Status:** Metadata correction implemented; registry syntax and preset assertions verified.

- Updated the Invitation preset description from the outdated single-page wording to accurately describe its independent front/back designs.
- Updated its export hint to mention structured event details and optional QR links without implying hosted RSVP collection.
- No category tool list was changed in this metadata-only milestone: at that point the QR generator was exposed through the Invitation workflow. Task 03.7.9 later implements the shared entry point selectively through registry capabilities and context-aware placement, reusing the existing QR generation and Fabric vector-group functions.
- No RSVP response collection, backend, Market endpoint, or additional dependency was introduced.

## Task 03.7.9 — Context-aware shared QR tool with contextual placement

**Status:** Implemented in source; static checks run; browser acceptance pending.

- Kept one shared QR generator and moved its entry point out of the beginning of the Elements toolkit.
- Invitation retains the QR entry in its original location, directly after the optional external RSVP controls.
- Graphic Design places QR after its specialist flyer/poster tools and before the general shape library.
- Social Media places QR after the icon library and before stickers, where campaign/link actions are useful but secondary to core visual tools.
- Documents & Publishing places QR after the main element and sticker libraries, as a lower-priority document utility.
- Placement is declared by workspace metadata (`qrPlacement`) and routed at runtime; the QR tool is shown only when the workspace also advertises the `qr-code` capability.
- Logo & Branding, Video & Motion and planned 3D do not gain QR availability from this change.
- Invitation keeps its optional external RSVP URL field. When the shared QR tool is opened from the Invitation preset, an enabled RSVP URL is offered as a convenience prefill; elsewhere the QR tool is general-purpose. No RSVP response collection or backend has been added.
- Existing vector QR generation, contrast validation, error-correction options, preview, destination testing, object properties, serialization and edit/update path are reused. Existing saved QR objects remain compatible because their serialized `fvQrConfig` and vector metadata are unchanged.

**Limitations:** QRCode.js is still loaded from jsDelivr, so first-load offline operation is not supported. Browser interaction, cross-workspace save/reopen and physical scan testing remain pending.

**Files changed:** `editor.html`, `editor.js`, `workspaces/registry.js`, `style.css`, `IMPLEMENTATION_ROADMAP.md`. No FlowvaMarket endpoint, RSVP service or new dependency was introduced.

Visual regression correction: restore the original Invitation QR dialog, event form, RSVP form, and building-block styling while retaining contextual QR placement in other enabled workspaces.


## Task 03.7.10 — Export dialog accessibility and PDF messaging

- QR and Export Studio dialogs now use `inert` while closed and restore keyboard focus to the invoking control before being hidden from assistive technology.
- Escape closes the QR dialog.
- Removed the generic business-card raster/PDF-X warning from the PDF format description; the two-page front/back explanation is now shown only in the business-card context.
- Flyer and invitation print checks display actionable findings without the generic “Basic checks only” certification disclaimer.
- Existing PDF generation, selected-DPI raster output, two-sided handling, bleed and crop-mark behaviour remain unchanged. This task does not add vector-PDF, CMYK or PDF/X generation.
- The history snapshot timer now schedules layer/timeline UI refresh on the next animation frame rather than doing that rendering inside the timer callback.

**Validation required:** verify QR open/close/insert keyboard focus, Escape handling, all preset PDF summaries, two-sided business-card and invitation output, flyer bleed/crop marks, and browser console performance on a large project.


## Task 03.7.11 — QR focus return and export messaging refinement

- QR dialog opening now records only an invoking control outside the dialog. Closing the dialog returns focus to that control (or the shared QR launcher fallback), never to `#insertQr` inside the dialog. This prevents a focused descendant from being hidden by `aria-hidden` and `hidden`.
- The QR dialog remains `inert` while closed and is made interactive only while open.
- Deferred history snapshot serialization to an idle callback after the existing debounce, rather than performing the full snapshot inside the timer callback. This reduces timer-task blocking on larger projects while preserving history snapshot contents and ordering.
- Removed the generic “basic rasterized hand-off” warning from the Flyer preset description. Export hints now describe the actual PDF controls and retain printer-specification guidance without presenting the disclaimer as an export failure.
- PDF generation remains the existing high-resolution raster PDF at the selected DPI (72–600; default 300). Business cards retain the optional two-page Front-then-Back PDF. This change does not claim vector PDF, CMYK conversion, embedded-font certification or PDF/X compliance; those require a defined print profile and a genuine prepress export pipeline. Generic “Basic checks only” certification wording is not shown; actionable page-edge, image-resolution and QR scan checks remain.

**Validation required:** verify QR open/insert/cancel/Escape focus return with keyboard and screen reader, check all preset PDF summaries, export a two-sided business card and confirm two pages in Front-then-Back order, and profile a large project for history responsiveness.


## Task 03.7.12 — Invitation event-themed editable design starters

- Reworked Invitation opening, Event details and RSVP details into coordinated Fabric design groups rather than plain placeholder text arrangements.
- Event type now selects a distinct visual theme (palette, typography and supporting panel treatment) for Wedding, Birthday, Graduation, Engagement, Baby shower, Anniversary, Corporate event and Other event.
- Opening and details compositions use the existing structured event fields where supplied, with clear editable starter copy where information is still missing.
- RSVP composition reflects whether RSVP is enabled and displays the supplied external URL when present. It does not imply that FlowvaEditor hosts a response form or collects guest replies.
- Preserved the existing Invitation form data model, `.flowva` metadata persistence, front/back canvas model, shared QR entry and export implementation. No backend, Market endpoint or new dependency was added.
- Improved Invitation form field hierarchy, focus styling and starter-button descriptions without changing other workspace toolkits.

**Validation performed:** `node --check` for `editor.js` and `workspaces/registry.js`; static checks for all eight event theme variants, the three starter entry points, retained QR entry point, and unchanged event metadata field IDs. Browser visual review, text-edit interaction, front/back behaviour and save/reopen round-trip still require local testing.
