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

### The card in the Workshop

The same window, with the stand-in also answering as the persona. `vscode-card-narrow.png` is a 562 px tab: the reply, a failure, a stop, ready. `vscode-card-two-tabs.png` is two rooms side by side, playing one.

| Checked | What happened |
|---|---|
| A reply asks for a file's lines | The card shows them with the price. One press, one call |
| Narrow (562 px) and wide (1342 px) | Nothing overflows. Progress, a failure, a stop and the player are seen after the press. At 562 px they weren't, until those lines moved under the buttons |
| Two tabs | Playing in one pauses the other |
| The file changed after the price was shown | Nothing was sent, and the card says so |
| Tab closed while its audio was made | The other tab played on |
| Window reloaded | The card and its player are back, and it plays with no new call |

The sound itself wasn't heard: the machine has no sound device.

The High Contrast palettes are stand-ins for VS Code's, so buttons without a fill there show the stand-in, not the product.

```bash
npm run build && node docs/pr-reviews/evidence/read-aloud/render.js [state …]
```
