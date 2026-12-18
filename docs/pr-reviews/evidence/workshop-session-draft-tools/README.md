# Save session after a Tools run

Playwright opened **Sessions → Save session** in the built Workshop webview at each full-tab width. The test used the real draft handler, an in-memory VS Code transport, invented Alice turns and a local helper stub. No provider request was made.

| Full tab | Tools run, report, Jill’s synthesis and two private turns | Private turns only |
| --- | --- | --- |
| 760 px | [Light](tools-light-760.png) · [Dark](tools-dark-760.png) | [Light](private-light-760.png) · [Dark](private-dark-760.png) |
| 1240 px | [Light](tools-light-1240.png) · [Dark](tools-dark-1240.png) | [Light](private-light-1240.png) · [Dark](private-dark-1240.png) |

The first room opened with one draft request. The stub received the run label and synthesis. The checks rejected any report body or private message in its input. Both the name and topics landed.

The second room explained why the helper skips private conversations. Opening sent no request. Pressing **Suggest a draft** twice kept the explanation and button visible after each refusal, with zero helper calls.
