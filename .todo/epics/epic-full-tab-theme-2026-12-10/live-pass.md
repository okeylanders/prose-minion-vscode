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
- [ ] **Warm-dark unchanged.** With the toggle off, a Workshop room and a
  Lightbox board look exactly as they did before 2.19.
- [ ] **A dark theme** (Dark Modern, and a warm one such as Monokai): the
  tabs take its background, text and buttons; the coral accent stays; text
  in the rail, thread, composer and the Lightbox's tiles and ribbon reads.
- [ ] **A light theme** (Light Modern, and Solarized Light): the same, with
  the Lightbox's text ribbon light, the status and coral text in their
  darker shades, and the identity dots (Workshop participants, bookmarks)
  visible.
- [ ] **High Contrast and High Contrast Light:** every card and control has
  the theme's border, and Tab moves a visible focus ring in the theme's
  focus colour through the header, rail and composer.
- [ ] **Modals and menus** in each palette: the Sessions menu, the session
  browser, Choose from project, Conversation settings, a widget sheet, the
  Lightbox's Boards menu and browser. The persona schematic stays its dark
  blueprint, and drawings their paper card.
- [ ] **The sidebar** looks as it did in follow and warm-dark.
- [ ] **The HTML transcript export** looks as it did (warm-dark), whatever
  the setting.
