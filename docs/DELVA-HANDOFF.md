# DELVA AI → FlowvaCanvas media hand-off

FlowvaCanvas is the editing destination for DELVA-generated media. The editor does not authenticate users, debit credits, call ComfyUI or decide whether a generation belongs to a user. FlowvaMarket performs those checks and retrieves the protected media through its backend.

## Supported message

When the editor is running embedded in a FlowvaMarket page or popup, the trusted parent may send:

```js
{
  type: 'FLOWVA_DELVA_LOAD_VIDEO',
  blob: videoBlob,
  mime: 'video/mp4',
  filename: 'delva-generation.mp4'
}
```

The parent must send this only after:
1. authenticating the Flowva user;
2. confirming that the generation belongs to that user;
3. retrieving the video through the authenticated Flowva backend proxy;
4. checking the response type and size.

The editor verifies the exact `MARKETPLACE_ORIGIN`, requires a Blob between 1 byte and 200 MB, accepts MP4 or WebM, and inserts the video through the existing video-layer and timeline implementation. The media bytes are retained in the editor's existing project media model so the user can save a portable editable `.flowva` project.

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

The parent must use the exact editor origin as the postMessage target. Never put the DELVA service token in this code. The Flowva access token remains in the FlowvaMarket application and is used only to call the Flowva backend.

## Current boundary

The editor-side Blob receiver is implemented. The FlowvaMarket backend proxy is implemented but generation is disabled until credit charging/refunds and durable job accounting are ready. The actual FlowvaMarket UI launcher, one-time editor session ticket, and real browser end-to-end test are still pending. Do not treat this message handler alone as a completed production integration.
