# parse5 7.3.0: low-surrogate advisory (GHSA-wp8c-jm64-5g84)

**Status:** open · **Priority:** Low · **Found:** 2026-12-24, 2.21.0 release prep (`npm audit --omit=dev`, high)

## Problem

`parse5` >= 7.0.0, < 8.1.1 throws a `RangeError` on two consecutive low surrogates (`U+DC00 U+DC00`). No 7.x fix is listed.

`WorkshopFindInChat.ts` is the only product caller, and its `try/catch` contains the throw. Checked on 2026-12-24 through `findWorkshopChatTurns`: the message holding that text isn't found, other messages are, and nothing crashes.

## Why not in 2.21.0

The fix is a major version (`parse5` 8, ESM only, `entities` 9) for a contained fault. It needs Jest and webpack checks of its own.

## Done when

- `packages/core` uses `parse5` >= 8.1.1, and Find in chat's tests and the production build pass.
- A test finds a message that also holds two low surrogates.
- `npm audit --omit=dev` no longer lists `parse5`.

Related: `packages/core/src/application/services/workshop/transcript/WorkshopFindInChat.ts`, `packages/core/package.json`
