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
