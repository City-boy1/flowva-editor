# Security

This is a requirements checklist plus an honest list of current gaps. The editor has not had a security audit or penetration test and should not be described as production-secure until the items below are closed.

## Requirements

**Files and editor**
- Treat every imported file, filename, layer name, PSD text layer, SVG and project package as untrusted input.
- Enforce size and decompression limits before parsing. Check signatures where practical; do not rely on extensions or browser MIME values alone.
- Parse complex formats in Web Workers where supported, so a failure stays isolated and the UI stays responsive.
- Sanitise SVG before preview or rendering: remove scripts, event-handler attributes, foreign content and external references.
- Prefer `textContent` and DOM node creation. Do not interpolate imported or user-controlled strings into `innerHTML`.

**Identity and ownership**
- FlowvaMarket is the only authority for identity, sessions, purchases, entitlements, listings and creator eligibility. The editor has no account or password system.
- Browsing, guest use and local creation need no login. The purchased library, Market-hosted source retrieval, checkout and publishing require Market authorization.
- Never trust a browser-supplied user id, purchase flag, listing id or source URL as proof of entitlement; verify on the server for every private source request.
- Validate and allowlist redirect and return destinations. Do not put long-lived credentials in query strings.
- Edit tickets are short-lived, single-use and bound server-side to user, listing and source. Do not persist them in localStorage or logs.
- Source URLs are read-only and short-lived. Editing always happens on a private copy; the seller's original is never overwritten.

**Deployment**
- Keep secrets out of `config.js` and every client file.
- Deliver the Content-Security-Policy and security headers as HTTP response headers. A `<meta>` CSP cannot express directives such as `frame-ancestors`.
- Use HTTPS and a strict CORS allowlist; set cookie `SameSite` and domain attributes for the real deployment topology and test them.
- Add CSRF protection to state-changing authenticated requests.
- Self-host pinned dependencies and fonts; avoid third-party runtime requests.
- Add automated tests for malformed and oversized files, hostile SVG, ticket replay and expiry, cross-user access, redirect allowlists and unauthorised uploads.

## Current gaps

| Area | Status |
|---|---|
| CSP | Set with a `<meta>` tag in `editor.html` (`script-src` allows `cdn.jsdelivr.net`, `connect-src 'self' https:`). Needs to move to response headers and be tightened. |
| Third-party requests | QRCode.js 1.0.0 loads from jsDelivr in `editor.html`; `index.html` requests Poppins from Google Fonts. Both should be self-hosted. |
| SVG import | Sanitisation not completed. |
| `innerHTML` use | Full audit not completed. |
| Embedded messaging | `FLOWVA_LOAD_FILE` loads any HTTP(S) URL sent by the configured origin. Replace with the ticket flow before private files are involved. |
| Dependencies | No dependency or licence audit recorded. |
| Testing | No security or penetration testing performed; no automated hostile-input tests. |