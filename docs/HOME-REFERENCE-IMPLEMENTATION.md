# FlowvaEditor Home reference implementation

## Visual implementation
- Reuses `assets/logo.jpg`, `assets/favicon.png`, and the existing artwork in `assets/workspaces/`.
- Reuses the plain HTML/CSS/JavaScript application shell, workspace registry, project engine, Lucide bundle and existing Toastify/toast infrastructure.
- Desktop uses a 248px white sidebar, sticky top bar, centered 1180px content, indigo/violet actions, and the six creation entry points (five existing workspace categories plus DELVA AI).
- Mobile uses a 60px header, sticky search, two-column category cards, horizontal template cards, safe-area bottom navigation, and a floating Help action.
- Custom dimensions are passed into the existing editor as validated pixel dimensions. Inches and millimetres are converted at 96 CSS px/in.
- Client-side route state uses hash paths so direct navigation and refresh remain compatible with the existing GitHub Pages static deployment:
  - `#/editor`
  - `#/editor/projects`
  - `#/editor/templates`
  - `#/editor/assets`
  - `#/editor/search?q=...&category=...`
  - `#/editor/settings`

## Existing APIs and data stores
The existing API facade in `api/client.js` is retained. With the current `config.js`, it calls `https://flowva-backend-ztai.onrender.com/api/delva/workspace` using session cookies:
- `GET /me` — account profile/authentication check.
- `GET /projects`, `GET /projects/:id`, `POST /projects`, `PUT /projects/:id`, `DELETE /projects/:id` — project listing, opening, creation, rename and deletion.
- `GET /templates` — marketplace template discovery.
- Existing `GET /purchases`, `GET /listings`, `GET /ownership/:id`, `POST /publish` and template publishing facade remain unchanged.

Assets are stored in the existing browser IndexedDB project engine, not uploaded to a server. Supported home upload extensions are PNG, JPG/JPEG, SVG, PSD, MP4 and Lottie JSON; the existing engine enforces its 100 MB per-file limit.

## Not exposed by the current editor API
These are not fabricated or represented with fake values:
- Credits balance, Paystack purchase and wallet history.
- Notification feed, unread count, mark-read and deep-link payloads.
- Dedicated account settings, support ticket, share and backend project duplication endpoints.
- Editable template download/clone endpoint for the Home preview's “Use template” action.
- Creator onboarding/publishing workflow details beyond the existing FlowvaMarket facade.

The home UI explains these unavailable integrations when the relevant control is opened. Backend template/project errors are shown separately from genuine empty states and provide retry actions.

## Files changed for this home implementation
- `index.html`
- `home-v2.css`
- `home-v2.js`
- `app.js`
- `editor.js`
- `workspaces/registry.js` (existing Letterhead and Brochure presets now appear under Documents)
- `README.md` and this implementation note
- `.github/workflows/static.yml` (syntax validation for the new home script)

No framework, new backend, brand asset or separate deployment was introduced.
