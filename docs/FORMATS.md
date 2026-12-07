# File formats and capability policy

A file extension in a dropdown, or a type that Market recognises, does not mean FlowvaEditor can create, open or edit it. `capabilities.js` is the editor's source of truth for what it can do. FlowvaMarket keeps its own server-side policy and must never trust the browser registry for authorization.

A format may be described as supported only after a representative fixture exists, import and export tests pass (including malformed files), round-trip fidelity limits are documented, size and memory limits are exercised, and the user-facing label states the limitations.

Capability flags are separate: `create`, `localOpen`, `edit` and conversion. Unknown types default to unsupported. `edit: 'limited'` or `'convert'` must come with a clear explanation. Market must not show an Edit action until the server and editor policies agree.

## Export

All workspaces export from one dialog.

| Output | Notes |
|---|---|
| PNG | Lossless. Transparent background supported (explicit alpha-zero). |
| JPEG | Background filled; quality setting. |
| WebP | Needs browser encoder support; checked at export time. |
| SVG | Fabric SVG serialisation. Embedded images stay raster. |
| PDF | RGB raster page at 72–600 DPI (default 300). Not vector, no selectable text, no CMYK, ICC or PDF/X. Multi-page where the preset provides pages (business card and invitation sides, brochure sides, letterhead pages). |
| Video | Timeline workspaces only. Recorded in the browser; codec support depends on the browser. |
| `.flowva` | Private editable project package (separate save flow). Not a Market listing type unless Market decides otherwise. |
| TIFF | Not offered until a real encoder exists. |

Per workspace: Graphic Design exports PNG, JPEG, WebP, SVG and PDF, with preset-specific print options (flyer and invitation bleed and crop marks, brochure bleed and fold marks, letterhead multi-page). Social Media is raster first. Documents & Publishing is PDF-first but limited to single-page canvases, except Letterhead. Logo & Branding exports PNG and PDF; SVG exports are not certified as clean vector output. Video & Motion exports video and `.flowva` for editable backup. DOCX is not supported.

## Import and Market type policy

| Type | Create | Local open | Market edit | Notes |
|---|---|---|---|---|
| PNG, JPG | Yes | Yes (image import) | Only as a raster-edit flow, if policy allows | Verify resolution and alpha handling |
| WebP | Export only | Browser dependent | No | Fixtures needed before advertising |
| SVG | Export | Import | No | Import must be sanitised first (see SECURITY.md) |
| PDF | Basic export | Limited; no native content editing | Only if both sides support the exact flow | Page-import overlay, not content-stream editing |
| PSD | No export | Import with limited fidelity | No | Layers become canvas objects; masks, blend modes and effects need fidelity tests. A real writer is a separate task |
| PSB | No | No | No | Needs large-document and memory research |
| GLB, FBX | No | No | No | Future 3D module; FBX would be import/convert only |
| FCPXML | No | No | No | Future timeline interchange |
| AI, SKETCH | No | No | No | Prefer SVG or PDF; no native fidelity claim |
| CANVA | No | No | No | Link hand-off only |
| INDD, CDR, AFDESIGN, AFPHOTO, FIG, AEP, PRPROJ, DRP, BLEND, C4D, MAX, MA, FLA, SPINE | No | No | No | Proprietary; direct users to the native application |
| PLP, IBIS, PXD, GODADDY_STUDIO, ALIGHT, KMPROJECT, VNPROJ, CAPCUT | No | No | No | Mobile or proprietary; no browser editing claim |

Maintain one canonical type-code list shared with Market, map aliases explicitly, and never infer a type from a filename alone.

## Known inconsistencies to resolve

- At the last source review, `capabilities.js` marked PSD `create: true` although PSD export is not offered. Reconcile this before the registry drives any UI or Market policy.
- A background-removal path in `editor.js` references files under `vendor/bgremoval/` that were absent from the reviewed archive. Confirm they are bundled, or remove the feature, before describing it as working.