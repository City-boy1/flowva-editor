# DELVA AI → FlowvaCanvas media hand-off

FlowvaCanvas is the editing destination for DELVA-generated media. The editor does not authenticate users, debit credits, call ComfyUI or decide whether a generation belongs to a user. FlowvaMarket performs those checks and retrieves the protected media through its backend.

## Supported message

When the editor is running embedded in a FlowvaMarket page or popup, the trusted parent may send:

```js
{
  type: 'FLOWVA_DELVA_LOAD_VIDEO',
  blob: videoBlob,
  mime: 'video/mp4',
  filename: 'delva-generation.mp4',
  generation: { prompt, style, duration, aspectRatio, mood, camera, promptId, generatedAt }
}
```

The DELVA frontend may send this after it has redeemed a single-use FlowvaMarket ticket and retrieved the video through the authenticated Flowva backend proxy. The Flowva backend verifies job ownership on every status/video request. The editor accepts the message only from its configured DELVA origin and the exact opener/parent window.

The editor verifies the configured DELVA origin and exact opener/parent window, requires a Blob between 1 byte and 200 MB, accepts MP4 or WebM, and inserts the video through the existing video-layer and timeline implementation. The media bytes and DELVA prompt, style, duration, aspect ratio, mood, camera direction and generation reference are retained with the layer so the user can save a portable editable `.flowva` project.

## Parent example

This is an integration example for the FlowvaMarket page after it has obtained the authenticated video response. It is not a public URL or a way to bypass the Flowva backend.

```js
const response = await fetch(
  FLOWVA_API_BASE + '/api/delva/' + encodeURIComponent(promptId) + '/video',
  { headers: { Authorization: 'Bearer ' + flowvaAccessToken } }
);
if (!response.ok) throw new Error('Could not retrieve the generated video.');

const blob = await response.blob();
editorWindow.postMessage({
  type: 'FLOWVA_DELVA_LOAD_VIDEO',
  blob,
  mime: response.headers.get('content-type') || blob.type || 'video/mp4',
  filename: 'DELVA-generation.mp4'
}, EDITOR_ORIGIN);
```

The sender must use the exact editor origin as the postMessage target. Never put the DELVA service token in browser code. The short-lived DELVA-scoped token is used only to call the Flowva backend and is not sent to the editor.

## Current boundary

The editor-side Blob receiver is implemented for the configured DELVA origin. DELVA's UI opens the video workspace and transfers the authenticated video Blob after the editor announces readiness. FlowvaMarket's backend proxy and one-time session ticket are implemented, but generation is disabled until credit charging/refunds and durable job accounting are ready. The real browser end-to-end test is still pending.
