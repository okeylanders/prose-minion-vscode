# Sprint 01 · Header and composer layout

**Status** Planned after 00.\
**Priority** High.\
**Branch** `sprint/workshop-room-controls-01-layout`\
**PR base** `epic/workshop-room-controls`

Free space for the model pin and longer session names, and make the window-wide token counter easier to understand. [Layout and decisions L1–L6](../../../features/feature-workshop-pin-model-to-session/layout.md)

## Scope and related files

- Keep participant, session, save state and model in the header, with the pin position ready for 02. Cap session names at 320px on wide headers, 240px at 1100px and below, and 150px at 520px and below. Preserve the full-name tooltip.
- Move the clock, Enter hint, token count and balance into the composer footer. Put Include selected text beside +, followed by Add excerpt when offered. Let the right-hand group wrap to fix Send at 520px as a distinct layout fix.
- Use composer container width for the footer. Move the Meta caveat into the tooltip at 1100px or less, hide the visual hint at the narrower 820px breakpoint while preserving its composer description, and use two rows below 480px. Keep the token count, balance and available cache clock visible.
- Rename the counter **Tokens Processed** in the Workshop, Lightbox and sidebar. Explain the window-wide total, prompt/completion split, and resent history in the Workshop tooltip. Keep the count out of live regions. Add real tooltip text to the footer items and support hover, keyboard focus, Escape and press-to-hold. Place the three stops after Send.
- Start with `FullTabHeaderStatus.tsx`, `WorkshopComposer.tsx`, `WorkshopCacheIndicator.tsx`, the sidebar token widget and Workshop CSS. Update the header, composer and token counter sections in `packages/core/resources/help/workshop.md`.

## Completion and PR evidence

- [ ] Check `webviewCssFloor.test.ts` for container queries and units. Run focused component and CSS tests for counter text, focus order, tooltip associations and the accessible hidden composer hint.
- [ ] In the Extension Development Host, attach before-and-after screenshots at 1280, 880 and 520px, plus an open tooltip and the narrow right group with Send visible. Cover the Lightbox and sidebar rename, keyboard navigation and the footer with and without a clock.
- [ ] Record focused tests, typecheck, changed-source lint, and build in the sprint PR.
