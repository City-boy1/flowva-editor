# FlowvaMarket integration

This is the integration brief for the developer maintaining FlowvaMarket. It lists what the editor already does, what Market needs to provide, the proposed API contract, and the order of delivery. Endpoint names below are proposed adapters, not a request to replace existing Market routes. Please reuse existing controllers, authentication, checkout, purchase, storage and creator-listing services wherever they exist.

## Scope

The editor is a separate application. It should display real Market templates, send a buyer to the exact selected product for checkout, return the buyer to edit that exact template when the format is supported, and send creators into Market's existing upload and listing flow. The editor does not contain a second marketplace.

| FlowvaMarket owns | FlowvaEditor owns |
|---|---|
| Identity and sessions, creator eligibility | Guest browsing and local creation |
| Public catalogue, listings, product pages, pricing and currency | Category-aware editing and presets |
| Checkout and free acquisition, purchase and entitlement records | Local projects and assets, file parsing and writing |
| Source-file storage, listing drafts, validation, moderation, publishing | Private working copies of acquired templates |
| Payments and payouts | Preparing a source file and preview for creator hand-off |

No editor account system, purchase table, payment flow, payout system or moderation queue should be created.

## Current state of the editor side

- `config.js` has `BACKEND_ENABLED: false` and an empty `API_BASE_URL`. With the backend off, the home page shows an honest "not connected" state in the template area. Local creation works fully offline.
- `api/client.js` is the only place Market routes are called. It currently contains a legacy facade under `/api/editor/` (templates, listings, publish, purchases, ownership). Its routes and response shapes have not been checked against the live Market and should be treated as placeholders until Market confirms the contract below.
- Embedded mode already exists: when opened in an iframe or popup, the editor sends `FLOWVA_EDITOR_READY` and `FLOWVA_EXPORT_DONE` to `MARKETPLACE_ORIGIN`, and accepts `FLOWVA_LOAD_FILE` (with a URL) from that origin only. `FLOWVA_LOAD_FILE` loads whatever HTTP(S) URL it is given. It is a legacy path and should be replaced by the ticket flow in stage 3, not used for private purchased files.
- The editor URL accepts `workspace_id`, `preset_id`, `fresh`, `project_name`, `file_url` and `asset_id` (see the README).

## Canonical listing identity

Every catalogue card must keep the exact Market `listingId` and canonical `typeCode`. Title, image, price and category are display data, never identifiers. Get, Edit and checkout return must carry the same `listingId`; the editor must never search again or pick a similar template.

Minimum public listing fields:

```json
{
  "listingId": "stable-listing-id",
  "title": "Template title",
  "description": "Short public description",
  "previewUrl": "https://...",
  "categoryId": "social-media",
  "typeCode": "PSD",
  "price": { "amount": 0, "currency": "GHS", "isFree": true },
  "productUrl": "https://flowvamarket.com/...",
  "editor": { "canEdit": false, "reason": "TYPE_NOT_EDITABLE" }
}
```

Values are illustrative. The public response must contain approved, published listings only, and never source-file URLs, buyer data, drafts or storage credentials.

## Delivery stages

Each stage can be delivered and tested on its own. Please implement them in this order.

### Market-01: public catalogue

Expose, or point us to, an existing public endpoint for approved templates. It must work for guests and return the fields above, with paging and category or search filtering if Market already supports them.

Editor side: map the response to the existing template cards, preserve `listingId`, `typeCode` and `productUrl`, show Market's price, currency and free status without recalculating, and handle loading, empty, network and malformed-response states. If the catalogue is unavailable the editor shows an unavailable state; it never shows sample listings.

Acceptance: a guest sees real templates; Get on card A opens card A's `productUrl`; filtering never loses listing identity.

### Market-02: exact checkout return

Keep the selected `listingId` through the product page, login or sign-up, and checkout or free acquisition. Support a validated, allowlisted return to the editor after a successful acquisition, using a signed opaque state token or server-side flow state rather than a client-supplied URL. If safe automatic return is not possible yet, return to the exact product page and show a manual **Open in FlowvaEditor** action as an interim step.

Acceptance: test two listings; acquiring A opens A and acquiring B opens B. A cancelled or failed checkout starts no editing. An untrusted return destination is rejected. Changing the listing id in the browser cannot yield another listing's source.

### Market-03: secure edit session

The editor must never fetch a private source based on a listing id or a browser claim. Market checks the session, the completed acquisition, the listing status and the server-side format policy.

`POST /api/editor/edit-ticket`, body `{ "listingId": "…" }`. Requires an authenticated session and CSRF protection. Market verifies that the user acquired this exact listing and that editing is allowed for its type, then creates a random single-use ticket bound server-side to user, listing and source, expiring in about 60 seconds. Response: `{ "ticket": "…", "expiresAt": "ISO-8601" }`. The user id, an ownership flag or a source URL must never be accepted from the browser.

`POST /api/editor/edit-session`, body `{ "ticket": "…" }`. Market consumes the ticket atomically, rejects expired or replayed tickets, re-checks the binding and policy, and returns a short-lived read-only source URL (about 5 minutes) or an authenticated stream:

```json
{
  "editSessionId": "opaque-session-id",
  "listingId": "same-listing-id",
  "typeCode": "PSD",
  "title": "Template title",
  "sourceUrl": "https://short-lived-read-only-source",
  "expiresAt": "ISO-8601"
}
```

Editor side: verify the returned `listingId` matches the selection, check `typeCode` against its own capability registry, fetch the source and open a private copy. Saving or exporting creates a buyer-owned project and never writes to the seller's original.

Acceptance: a valid buyer opens a private copy; a guest, non-owner, expired ticket, reused ticket, mismatched listing and unsupported type are all rejected; the seller original is unchanged.

### Market-04: purchased library

Reuse the existing purchases API or add a read-only adapter such as `GET /api/editor/purchases`. Return only the current user's acquired items with safe metadata: listing id, title, preview, canonical type, product URL, acquisition status and whether editing is allowed now. Never return permanent source URLs, and re-check ownership on every source retrieval.

Acceptance: a signed-in buyer sees their real purchases; a guest sees a sign-in prompt. Local browser data is never treated as proof of ownership.

### Market-05: creator publish hand-off

First increment: the editor prepares an exported source file and preview, then opens Market's existing creator upload or listing-draft page. Manual upload is acceptable. Market keeps creator eligibility, title, description, category, price, validation, scanning, draft creation, moderation and publishing. A submission creates a draft, never an automatically published listing. An optional later improvement is a scoped, expiring draft-attachment token bound to the creator and draft; it must not publish or approve anything.

Acceptance: a creator reaches the existing Market upload flow with the files prepared; the submission becomes a draft; once approved it appears in the public catalogue from Market-01. Unsupported types are not offered for publishing as editable files.

## Error codes

Please use stable machine-readable codes: `AUTH_REQUIRED`, `PURCHASE_REQUIRED`, `LISTING_NOT_FOUND`, `LISTING_UNAVAILABLE`, `TYPE_NOT_EDITABLE`, `TICKET_EXPIRED`, `TICKET_USED`, `TICKET_INVALID`, `SOURCE_UNAVAILABLE`, `UPLOAD_NOT_ALLOWED`. The editor shows a clear message and next action for each, and never turns a failed entitlement check into a local edit of the private source.

## Security requirements

- Market is the authority. Never trust a browser-supplied user id, purchase flag, `canEdit`, price, source URL or publish status.
- HTTPS only, with a strict CORS allowlist if the origins differ. Reuse Market's secure session cookies; editor JavaScript cannot read HttpOnly cookies, so the cookie and session arrangement between the two origins must be agreed and tested.
- CSRF protection on every state-changing request and on ticket creation. Rate-limit ticket creation and upload hand-offs.
- Allowlist return origins and paths to prevent open redirects. Keep long-lived credentials and private URLs out of query strings.
- Tickets are random, single-use, short-lived, bound server-side, and never stored in localStorage or logs. Source URLs are read-only, object-scoped, short-lived and not cached.
- Enforce file type, size, ownership and creator permission on the server.
- Creator submissions go through Market's validation and moderation. The editor never bypasses them.

The wider editor-side security requirements are in [SECURITY.md](SECURITY.md).

## Decisions needed from Market

Please reply with route names and response shapes for each stage before new endpoints are added:

1. Production origins for Market and the editor, and the cookie or session arrangement between them.
2. The public catalogue route and the canonical product URL pattern.
3. The supported mechanism for a safe checkout return.
4. The existing purchase, ownership and private source-retrieval services.
5. The existing creator upload or listing-draft route, and the source and preview file types it accepts.
6. The canonical `typeCode` list and which types Market permits buyers to edit. This list must match the editor's capability registry ([FORMATS.md](FORMATS.md)).