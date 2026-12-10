# Live pass: Full Tabs Follow the VS Code Theme (#80)

What Okey checks by hand in the Extension Development Host before release.

- [ ] **One switch.** Settings → `proseMinion.ui.theme`: the default is
  `follow-vscode`. Changing it in the Settings UI switches the sidebar, an
  open Workshop tab and an open Lightbox tab at once, with no reload.
- [ ] **The header toggle.** The toggle in the Workshop's header, then the
  Lightbox's, switches all three surfaces, and the Settings UI shows the new
  value.
- [ ] **The old key is gone.** `proseMinion.ui.sidebarTheme` no longer
  appears in Settings.
