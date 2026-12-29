# Read aloud: evidence

`render.js` opens the built `dist/webview.js` in Chromium and answers its messages with fixed replies. No list is read and no model is called. The passage is *Alice*-style.

Each picture holds one state at 300 and 440 px, in dark, light and both High Contrast themes. Numbers follow the [design](../../../../.todo/features/feature-read-aloud-voice/design.md)'s states. For every frame the script also checks:

- nothing overflows its box;
- text in the panel holds 4.5:1 (button labels and controls that can't act aside);
- one press sends one call, and nothing is sent without one;
- new audio moves focus to Play and doesn't start it, and a key on the slider moves the real audio element.

## In a real window

`vscode-window.png` is the packaged extension in VS Code 1.151.1, in its default 300 px sidebar: opened, generating, failed, stopped, ready. `vscode-window-before.png` is the same presses before those lines moved under the button. The window ran with no network. `openrouter.ai` was a local stand-in that answered with saved lists and an earlier recording, for a made-up key. Nothing was paid for.

| Checked | What happened |
|---|---|
| Loads and plays | Served by VS Code under the page's policy, 37.6 s, and the time moves |
| The slider | To 25 s, back to 5 s, End and Home. Playback goes on from the new place |
| Sidebar hidden, then shown | It keeps playing |
| Window reloaded while playing | It stops. Measuring the same text finds the audio again, and it plays with no new call |
| No key | The panel asks for one, the button is off, and nothing is requested |
| A voice sample while the reading plays | The reading pauses |
| Seen without scrolling | The opened panel, the progress line, a failure, a stop and the player |

The sound itself wasn't heard: the machine has no sound device.

The High Contrast palettes are stand-ins for VS Code's, so buttons without a fill there show the stand-in, not the product.

```bash
npm run build && node docs/pr-reviews/evidence/read-aloud/render.js [state …]
```
