# Roadmap and status

How the project is planned, where it stands, and what has and has not been verified. Update this file whenever a stage changes status. A stage is marked complete only when its user-visible result works in the running editor, failures are handled, and its limits are written down.

## Status

Statuses: *Not started*, *In progress*, *Implemented* (code complete, checked in a test harness, real-browser acceptance pending), *Verified* (accepted in real browsers).

| Stage | Scope | Status |
|---|---|---|
| 0 Baseline | Runnable baseline, route and feature inventory | Documented; a recorded browser run is still outstanding |
| 1 Workspace registry | One registry for workspaces and presets, used by home page and editor | Implemented |
| 2 Workspace launch | Selected workspace and preset carried into the editor and saved with the project | Implemented |
| 3 Graphic Design | Professional toolset and print-oriented presets | In progress (see below) |
| 4 Social Media | Platform presets, safe zones, multiple artboards | Not started |
| 5 Documents & Publishing | Real page-based documents, text flow, page management | Not started (Letterhead covers one multi-page case) |
| 6 Logo & Branding | Vector path and node editing, brand variations, SVG export | Not started |
| 7 Video & Motion | Timeline workspace with verified export | Foundation exists; codec and export verification pending |
| 8 Export system | Capability-aware export, one dialog | PNG, JPEG, WebP, SVG and PDF delivered; batch export and print colour management outstanding |
| 9 Public catalogue | Real Market templates for guests | Waiting on Market-01 |
| 10 Purchase and edit | Exact checkout return, secure edit session, purchased library | Waiting on Market-02, 03, 04 |
| 11 Creator publish | Hand-off into Market's upload flow | Waiting on Market-05 |
| 12 3D & Models | 3D viewport and GLB workflow | Planned; the card is marked coming soon |
| 13 Production hardening | CI, security review, accessibility, performance, deployment | Not started |

### Stage 3 detail

| Module | Status |
|---|---|
| Custom gradient studio | Implemented |
| Typography (bundled offline fonts, search, text effects) | Implemented |
| Shapes, vector library and visual effects | Implemented |
| Image editing, frames, masks, photo effects | Implemented |
| Precision and print layout (grid, snapping, rulers, guides, safe area, DPI) | Implemented |
| Export studio (PNG, JPEG, WebP, SVG, PDF) | Implemented |
| Business card (two-sided, two-page PDF) | Implemented |
| Invitation (event details, themed starters, vector QR, two-sided PDF) | Implemented |
| Flyer (starter blocks, bleed, crop marks, basic preflight) | Implemented |
| Brochure Page (fold-aware panels, templates, preview, print export) | Implemented |
| Letterhead (master stationery, fields, multi-page, templates, watermark, export) | Implemented |
| Remaining presets (poster, menu, certificate and others) | Use the shared tools; no specialist workflow yet |
| QA and release readiness | Not started |

Delivery order for the remaining work: finish browser acceptance of the implemented presets, then Stage 3 specialist workflows for the remaining presets, then Stage 4 onward. The Market stages (9 to 11) depend on Market delivering the matching stage in [INTEGRATION.md](INTEGRATION.md) and can run in parallel with editor work.

## Verification status

**Checked.** Development checks were run with `node --check` on the changed JavaScript, pure-logic unit tests (brochure panel and fold geometry), and a headless Chromium harness against the real `editor.html`, `editor.js`, `style.css` (and, for the phone shell, `mobile.js` and `responsive.css`). The harness stubbed the supporting files that were not in the test bundle (`config.js`, `project-engine.js`, `api/client.js`, vendor libraries) and used fallback fonts. It covered page load without console errors, preset isolation (specialist UI hidden in other presets), undo and redo, object locking, export of PNG, JPEG, WebP, SVG and PDF including multi-page PDFs, and layout at phone, tablet and desktop widths.

**Not verified.**
- Real phones and tablets, Safari and Firefox, and the full keyboard and screen-reader paths.
- Printing on paper, and opening exported PDFs in prepress tools.
- Save, close and reopen through the real `project-engine.js` for the newer presets; `.flowva` media round trips with real MP4, WebM, audio and Lottie files, including the 100 MB boundary.
- PSD import fidelity; PDF multi-page rendering accessibility.
- Video and audio codec support and exported video validity.
- Everything involving FlowvaMarket (catalogue, checkout return, ownership, tickets, creator hand-off).
- Security items listed in [SECURITY.md](SECURITY.md), production headers, CORS and cookies.
- CI, automated browser tests, Lighthouse, accessibility audits and performance budgets.

No Lighthouse score, accessibility result or security audit has been recorded, and none should be quoted until one is run.

## Open issues

- Move the CSP to response headers; self-host QRCode.js and the Google Fonts request on the home page (see SECURITY.md).
- Reconcile the PSD `create` flag in `capabilities.js` with the export dialog; confirm `vendor/bgremoval/` is bundled (see FORMATS.md).
- Mixed-style rich text, tables and lists in the Letterhead body are not supported; the body is one style so it can flow across pages.
- Letterhead templates are drawn for portrait A4 proportions; other sizes may need a manual tidy.
- Brochure Page: an object spanning two panels belongs to the panel holding its centre; the 3D preview is a CSS approximation; real millimetre rulers are not built.
- Design exports are RGB. CMYK, ICC profiles, PDF/X and embedded-font guarantees need a separate prepress pipeline.
- Documents & Publishing still needs a real document model (page management, text flow, headers and footers beyond Letterhead).

## Delivery rules

- One focused change per commit; keep `main` runnable. Push after the acceptance checks pass.
- Do not commit secrets, `.env` files, private customer templates, paid source fixtures or large model assets without a licence review.
- A pull request states the purpose, changed files, visible result, checks run, manual QA, limitations and a rollback note.
- Record only what was actually tested.