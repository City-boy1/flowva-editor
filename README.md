# FlowvaEditor

A browser-based design editor for the Flowva ecosystem. Users pick a workspace and a preset (flyer, invitation, letterhead, social post, logo and so on), design on a shared canvas, and export print or web files. It is a standalone static application that is designed to plug into [FlowvaMarket](https://flowvamarket.com) for templates, purchases and creator publishing.

> **Status: development build.** The editor works as a standalone app. The FlowvaMarket connection is not wired up (`BACKEND_ENABLED` is `false` in `config.js`) and the app has not been security-audited or certified for production. See [docs/ROADMAP.md](docs/ROADMAP.md) for what is verified and what is not.

## What it does

| Workspace | Status | Presets |
|---|---|---|
| Graphic Design | Active | Business card, flyer, poster, invitation, brochure page, letterhead, menu, certificate, photo canvas, PSD open/edit, custom square |
| Social Media | Active | Instagram post and story, Facebook cover, LinkedIn post, YouTube thumbnail, web banner |
| Documents & Publishing | Limited (single-page canvases) | A4 and US Letter page, resume, report page |
| Logo & Branding | Active | Logo canvas, app icon |
| Video & Motion | Limited | Landscape, vertical and square video, animated post |
| 3D & Models | Planned | Not available |

All workspaces share one canvas engine ([Fabric.js](http://fabricjs.com/)) and one set of tools: text and typography, shapes and vector library, images and masks, gradients, effects, layers, alignment and snapping, grid, rulers and guides, undo/redo, QR codes, and a single export dialog.

Several Graphic Design presets add their own workflow on top of the shared tools:

- **Business card and Invitation:** independent front and back sides, two-page PDF, optional bleed and crop marks. Invitation also has structured event details and event-themed starter designs.
- **Brochure Page:** fold-aware document (bi-fold, tri-fold, Z-fold, gate-fold, accordion), Outside/Inside panels, fold guides, templates, folded and opened preview, and a print export with bleed, crop marks and fold marks.
- **Letterhead:** reusable master stationery (first-page header, continuation header, footer, background, watermark), optional correspondence fields, a body that flows across pages, twelve stationery templates and multi-page export.

Output is PNG, JPEG, WebP, SVG and PDF. Video workspaces can also export video. Projects can be saved in the browser or downloaded as an editable `.flowva` file. See [docs/FORMATS.md](docs/FORMATS.md) for exact format behaviour and limits.

## Quick start

There is no build step and no package manager. Serve the folder with any static file server:

```bash
# from the repository root
python3 -m http.server 8080
# or
npx serve .
```

Then open `http://localhost:8080/`. The editor opens from the workspace home page. It can also be opened directly:

```
http://localhost:8080/editor.html?workspace_id=graphic-design&preset_id=letterhead&fresh=1
```

| Parameter | Meaning |
|---|---|
| `workspace_id` | Workspace id from `workspaces/registry.js` (for example `graphic-design`) |
| `preset_id` | Preset id within that workspace (for example `invitation`) |
| `fresh=1` | Start a new project for that preset. Presets with their own document model, such as Letterhead and Brochure Page, initialise only when this is set |
| `project_name` | Initial project name |
| `file_url` | Load a design or image from a URL |
| `asset_id` | Insert an asset from the browser asset library |
| `embed` | Run in embedded mode (also detected automatically inside an iframe or popup) |

Unknown or malformed `workspace_id` and `preset_id` values fall back to a safe default.

## Repository layout

```
index.html, app.js, app.css, hero-search.js   Workspace home: category cards, creation modal, local projects, template area
editor.html, editor.js                        Editor shell and all editor logic
style.css, responsive.css, mobile.js          Editor styling and the phone/tablet shell
project-engine.js                             Local project and asset persistence (IndexedDB), .flowva packaging
workspaces/registry.js                        Workspaces and presets: single source of truth for home page and editor
capabilities.js                               Client-side file-format capability registry
config.js                                     Public runtime configuration (no secrets)
api/client.js                                 The only place FlowvaMarket API URLs and calls live
vendor/                                       Pinned third-party libraries (see vendor/VERSIONS.md)
assets/                                       Self-hosted fonts, logos and workspace artwork
docs/                                         Project documentation
```

## Technology

Plain HTML, CSS and JavaScript with no framework. Fabric.js 5.x (canvas), jsPDF (PDF), ag-psd (PSD import), Lottie (animation), Lucide (icons), Sortable and Toastify are bundled under `vendor/`; exact versions are listed in `vendor/VERSIONS.md`. QRCode.js 1.0.0 is currently loaded from jsDelivr (see [docs/SECURITY.md](docs/SECURITY.md)).

## Development

- Check syntax before committing: `node --check editor.js app.js mobile.js project-engine.js api/client.js capabilities.js workspaces/registry.js`.
- Keep API URLs in `api/client.js` and public deployment values in `config.js`. Do not put secrets in client code.
- Presets are defined once in `workspaces/registry.js`. Add a preset there rather than in the home page or editor.
- Specialist presets reuse the shared canvas, layers, history and export. Do not create a second canvas or a second export dialog.
- A feature is complete when it works in the running editor, handles failure, and its limits are written down. Update [CHANGELOG.md](CHANGELOG.md) and [docs/ROADMAP.md](docs/ROADMAP.md) with every change that affects behaviour.

## Documentation

| Document | Contents |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How the editor is structured, project format, presets, export pipeline |
| [docs/INTEGRATION.md](docs/INTEGRATION.md) | FlowvaMarket integration: responsibilities, stages, API contract, security |
| [docs/FORMATS.md](docs/FORMATS.md) | Import, export and edit capability per file format |
| [docs/SECURITY.md](docs/SECURITY.md) | Security requirements and current known gaps |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Delivery plan, current status, verification status and open issues |
| [docs/CHANGELOG.md](docs/CHANGELOG.md) | What has been delivered, by area |

## Known limitations

- PDF export is an RGB raster page at the chosen resolution. There is no CMYK, ICC profile or PDF/X, and PDF text is not selectable.
- Documents & Publishing offers single-page canvases only. Letterhead is the one preset with a flowing multi-page body.
- PSD can be imported with limited fidelity; it cannot be exported. PDF pages cannot be edited as native PDF content.
- Browser-saved projects are static-canvas only. Designs with video, audio or Lottie media must be saved as `.flowva` files.
- The FlowvaMarket integration is specified but not connected.


## Unified DELVA workspace

DELVA AI is built from the `City-boy1/Delva-AI` source repository into `/delva/` during the FlowvaCanvas Pages deployment. Both workspaces share the `city-boy1.github.io/flowva-editor/` origin; the DELVA view and editor view are switched in the same application shell. The DELVA sidebar and production controls use the approved indigo/violet palette and Lucide line icons. Run the Pages workflow after changing the DELVA source to publish the updated integrated workspace.

The DELVA-to-editor bridge marks the editor ready on iframe load and retains the message-based command channel.

Compact layouts retain the same left sidebar, conversation and production columns; the editor and DELVA workspaces remain mutually exclusive at every viewport.

Desktop DELVA panel widths are aligned to the reference proportions (216px left navigation and 360px production controls).

The DELVA mobile layout now stacks the chat and production panel instead of compressing the desktop three-column layout; the sidebar uses the light slate/indigo reference palette and the logo image is not duplicated with text.

Mobile/tablet responsive workspaces: DELVA has a dedicated phone chat-to-production flow with safe-area navigation, horizontal style chips and image preview; FlowvaCanvas retains canvas-first phone editing, touch tool shortcuts, layer/property/timeline sheets and a five-item app navigation. Tablet widths use canvas-first drawers/sheets; desktop layout remains unchanged.

The mobile editor bottom sheets support collapsed, half and full-height drag states. The More menu exposes Layers, Properties, Timeline, Save and Sell as Template while preserving existing editor operations.

The mobile editor header now uses the repository's full Flowva logo asset and keeps the project name and save state visible; tablet/phone layouts retain the same existing canvas engine and project operations.

## FlowvaEditor Home reference implementation

The desktop and mobile Home workspace reuses the existing logo, category artwork, workspace registry, project engine and API facade. See [docs/HOME-REFERENCE-IMPLEMENTATION.md](docs/HOME-REFERENCE-IMPLEMENTATION.md) for the routes, APIs, file list and integrations that remain unavailable in the current backend.
