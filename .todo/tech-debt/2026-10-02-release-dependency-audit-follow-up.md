# Release dependency audit follow-up

**Date Identified**: 2026-10-02
**Reviewed**: 2026-11-02; rechecked 2026-12-09 for v2.18.0
**Status**: Deferred — no applicable runtime exploit identified; renewed tooling audit findings recorded below
**Priority**: Medium
**Estimated Effort**: Small, focused dependency maintenance

## Rechecked for v2.18.0 — 2026-12-09

From the 2.18.0 installed-smoke record (`.memory-bank/20261209-1320-release-v2.18.0-installed-smoke.md`):

- **`npm audit --omit=dev`:** one high advisory, DOMPurify < 3.5.0 (GHSA-hrxw-jjj6-2g2j, a `SAFE_FOR_TEMPLATES` bypass). It doesn't apply: `sanitizeMarkdownHtml` doesn't use `SAFE_FOR_TEMPLATES` and forbids `form`. It was accepted for 2.18.0 with no dependency change. `packages/core/package.json` asks for `^3.4.18`, and the lockfile resolves 3.4.18. **For 2.19:** move to 3.5.x, then run the sanitizer's tests and the drawings (Mermaid) export path, which sanitizes again on the host.
- **`npm audit` on the full tree:** 43 entries (34 moderate, 8 high, 1 critical in `cross-spawn`), up from 13 at 2.17.0. Not yet triaged for which are development-only. This note's 2026-11-02 count was 45, so the 2.17 figure may have been the low point rather than the 2.18 one being a jump.

## Rechecked for v2.12.0 publication — 2026-11-02

The public-registry full audit reports **45 affected package entries: 2 critical,
6 high, 33 moderate, 4 low**. Both the full audit and
`npm audit --audit-level=high` exit 1. The production-only audit reports **one
critical package entry, DOMPurify**. Counts include propagated dependency
severity, not independent exploitable vulnerabilities. No dependency resolution
changed during this release. Every flagged lockfile path except DOMPurify has
`dev: true`.

| Package / severity | Applicability and verification | Action |
| --- | --- | --- |
| DOMPurify 3.4.14 / critical | `sanitizeMarkdownHtml` sanitizes a string with the HTML profile. The [critical shadow-root advisory](https://github.com/cure53/DOMPurify/security/advisories/GHSA-cg2g-xh64-v4q7) requires `SAFE_FOR_TEMPLATES`, DOM output and downstream template evaluation. The [hook advisory](https://github.com/cure53/DOMPurify/security/advisories/GHSA-mrv2-3pqr-j5jr), rated high by npm, requires `IN_PLACE` and node-removing hooks. The other reported issues require `IN_PLACE` or XHTML/SVG parsing. Those modes and hooks are absent from the application. Existing real-sanitizer tests cover the current string-rendering boundary; they do not prove unused vulnerable modes safe. | No applicable exploit path identified in the current configuration. Retain the focused update to 3.4.17 or later as maintenance; this audit remains failing. |
| Handlebars 4.7.9 / critical | Development/test configuration dependency. Hostile templates or ASTs are not extension runtime inputs; repository-owned configuration is used. No advisory-specific test. | Defer focused tooling update. |
| MSAL Node 5.2.5 and Azure Identity / high | VSCE tooling, not the extension bundle. The reported authorization-code flow is not used by the PAT-based release command. No advisory-specific test. | Defer tooling update. |
| brace-expansion 1.1.18 / 2.1.4 / 5.0.9, markdown-it 14.2.0, source-map-js 1.2.1 / high | Glob, Markdown and source-map tooling consume repository-controlled build inputs, not manuscript or model input through these libraries. Build/package checks exercise ordinary inputs, not hostile-input resistance. | Defer focused tooling updates. |
| undici 7.30.0 / high | VSCE networking dependency, absent from runtime dependencies. Reported networking modes have not been established as an extension runtime path; no advisory-specific test of the publishing tool. | Defer tooling update; retain tooling exposure as a risk. |
| fast-uri 3.1.8, postcss-selector-parser 6.1.4, qs 6.16.0 / moderate | Schema, CSS and publishing tooling. No production import or advisory-specific test established. | Defer focused tooling updates. |
| glob 7.2.3 / 10.5.0 / 13.0.6 and minimatch 3.1.5 / 9.0.9 / 10.2.5 / moderate | Newly reported cancellation / pattern-amplification findings propagate through Jest, ESLint, VSCE, Sucrase and related tools. All flagged paths are dev-only. Release globs and filesystem roots are repository-controlled; no advisory-specific test. | Defer a separately reviewed tooling refresh; do not apply npm's suggested forced major changes during release. |

## Evidence

A clean `npm ci` from the existing lockfile preceded v2.7.0 verification. Both
`npm audit` and `npm audit --audit-level=high` exited 1 and reported three affected
packages: one high, one moderate and one low. No dependency upgrade was made as
part of release preparation.

| Package | Locked versions | Severity | Extension applicability | Action |
|---|---|---|---|---|
| brace-expansion | 1.1.18, 2.1.4, 5.0.9 | High | Development tools only (including VSCE and Sucrase); no application import or VSIX dependency tree. Malicious brace inputs could still exhaust tooling CPU/stack. | Defer focused development dependency refresh. |
| markdown-it | 14.2.0 | Moderate | VSCE dependency only; extension markdown uses `marked`. Advisory requires vulnerable linkification paths. | Defer packaging-tool dependency refresh. |
| DOMPurify | 3.4.14 | Low | Ships in the webview, but the advisory requires `IN_PLACE` and a node-removing `afterSanitize` hook. Current caller sanitizes strings and uses neither. | Defer a patched dependency update; retain sanitizer verification. |

Primary advisories: brace-expansion [quadratic expansion](https://github.com/advisories/GHSA-q2hr-2g5m-vwhr),
[recursive groups](https://github.com/advisories/GHSA-qhr7-859c-m2p7),
[comma recursion](https://github.com/advisories/GHSA-6j4f-fj2g-mc7p);
[markdown-it linkification](https://github.com/advisories/GHSA-253c-mchw-3w2r);
[DOMPurify hook / IN_PLACE interaction](https://github.com/advisories/GHSA-p98j-92pf-mc4p).

## Verification and limits

- Existing `MarkdownRenderer.test.tsx` runs the actual sanitizer and covers script,
  event-handler, dangerous-URL, style and image removal. It protects the current
  usage; it does not exercise the unused vulnerable hook configuration.
- Clean installation, all 230 suites / 2,784 tests, typechecks, production build
  and VSIX packaging passed. Build verification is relevant to tooling updates;
  application tests alone do not prove that those tools resist hostile inputs.
- The VSIX has bundled JavaScript and resources, with no `node_modules` tree.
  This is not a clean audit result, and should not be represented as one.

## Recommendation

Use a dedicated maintenance branch to update the affected direct dependencies or
transitive parents to patched versions. Avoid a blanket forced audit fix. Run the
sanitizer tests, full typechecks, production build and packaging, then audit again.

## Related files

- `package-lock.json`
- `packages/core/src/presentation/webview/components/shared/MarkdownRenderer.tsx`
- `packages/core/src/__tests__/presentation/webview/components/shared/MarkdownRenderer.test.tsx`

## Completion criteria

- Locked affected versions are patched and new audit results recorded.
- Sanitizer behavior, build and VSIX packaging remain correct.
- No new DOMPurify hook or `IN_PLACE` usage is introduced without review.
- Archive this item after verification.

## Rechecked during release preparation — 2026-10-04

Both `npm audit --json` and `npm audit --audit-level=high` exited 1. The
committed lockfile now has 44 affected package names: 42 high, one moderate,
one low, and no critical findings. This includes transitive severity
propagation; it is not 44 independent advisories. The newly reported root is
[braces stack exhaustion](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm)
in braces 3.0.3. The previous brace-expansion, markdown-it, and DOMPurify
advisories remain. No dependency upgrade is part of release preparation.

Every high/moderate affected node has `dev: true` in the lockfile. Direct
parents include Jest, ESLint/TypeScript ESLint, VSCE, Tailwind, and ts-loader.
The source has no application import of braces, brace-expansion, micromatch,
or markdown-it. Development globs and packaging Markdown remain reachable
tooling inputs, so this is deferred risk, not a claim that these tools are
invulnerable.

Tests/build/package checks exercise ordinary tooling inputs, not malicious
nested-pattern exploit cases. MarkdownRenderer's real sanitizer regressions
cover the runtime rendering boundary; application Markdown uses marked, not
markdown-it. DOMPurify remains low severity and the current string sanitizer
uses neither IN_PLACE nor afterSanitize hooks. The audit dispositions below
share these usage and test limits.

Npm suggests major parent changes (including a Jest downgrade) for the braces
chain. Do not blindly apply `npm audit fix --force`; investigate a focused
tooling update separately. Refresh this disposition before publication.

### Every high/moderate affected package

| Package | Locked versions | Severity | Advisory or affected child | Action |
|---|---|---|---|---|
| @jest/console | 29.7.0 | high | jest-message-util | Defer tooling refresh |
| @jest/core | 29.7.0 | high | @jest/console, @jest/reporters, @jest/test-result, @jest/transform, jest-config, jest-haste-map, jest-message-util, jest-resolve, jest-resolve-dependencies, jest-runner, jest-runtime, jest-snapshot, jest-watcher, micromatch | Defer tooling refresh |
| @jest/environment | 29.7.0 | high | @jest/fake-timers | Defer tooling refresh |
| @jest/expect | 29.7.0 | high | expect, jest-snapshot | Defer tooling refresh |
| @jest/fake-timers | 29.7.0 | high | jest-message-util | Defer tooling refresh |
| @jest/globals | 29.7.0 | high | @jest/environment, @jest/expect | Defer tooling refresh |
| @jest/reporters | 29.7.0 | high | @jest/console, @jest/test-result, @jest/transform, jest-message-util | Defer tooling refresh |
| @jest/test-result | 29.7.0 | high | @jest/console | Defer tooling refresh |
| @jest/test-sequencer | 29.7.0 | high | @jest/test-result, jest-haste-map | Defer tooling refresh |
| @jest/transform | 29.7.0 | high | jest-haste-map, micromatch | Defer tooling refresh |
| @typescript-eslint/eslint-plugin | 5.62.0 | high | @typescript-eslint/parser, @typescript-eslint/type-utils, @typescript-eslint/utils | Defer tooling refresh |
| @typescript-eslint/parser | 5.62.0 | high | @typescript-eslint/typescript-estree | Defer tooling refresh |
| @typescript-eslint/type-utils | 5.62.0 | high | @typescript-eslint/typescript-estree, @typescript-eslint/utils | Defer tooling refresh |
| @typescript-eslint/typescript-estree | 5.62.0 | high | globby | Defer tooling refresh |
| @typescript-eslint/utils | 5.62.0 | high | @typescript-eslint/typescript-estree | Defer tooling refresh |
| @vscode/vsce | 3.9.2 | high | secretlint | Defer tooling refresh |
| babel-jest | 29.7.0 | high | @jest/transform | Defer tooling refresh |
| brace-expansion | 1.1.18, 2.1.4, 5.0.9 | high | brace-expansion, brace-expansion, brace-expansion, brace-expansion, brace-expansion, brace-expansion, brace-expansion, brace-expansion, brace-expansion | Defer tooling refresh |
| braces | 3.0.3 | high | braces | Defer tooling refresh |
| chokidar | 3.6.0 | high | braces | Defer tooling refresh |
| create-jest | 29.7.0 | high | jest-config | Defer tooling refresh |
| expect | 29.7.0, 30.2.0 | high | jest-message-util | Defer tooling refresh |
| fast-glob | 3.3.3 | high | micromatch | Defer tooling refresh |
| globby | 11.1.0, 14.1.0 | high | fast-glob | Defer tooling refresh |
| jest | 29.7.0 | high | @jest/core, jest-cli | Defer tooling refresh |
| jest-circus | 29.7.0 | high | @jest/environment, @jest/expect, @jest/test-result, jest-message-util, jest-runtime, jest-snapshot | Defer tooling refresh |
| jest-cli | 29.7.0 | high | @jest/core, @jest/test-result, create-jest, jest-config | Defer tooling refresh |
| jest-config | 29.7.0 | high | @jest/test-sequencer, babel-jest, jest-circus, jest-environment-node, jest-resolve, jest-runner, micromatch | Defer tooling refresh |
| jest-environment-jsdom | 29.7.0 | high | @jest/environment, @jest/fake-timers | Defer tooling refresh |
| jest-environment-node | 29.7.0 | high | @jest/environment, @jest/fake-timers | Defer tooling refresh |
| jest-haste-map | 29.7.0 | high | micromatch | Defer tooling refresh |
| jest-message-util | 29.7.0, 30.2.0 | high | micromatch | Defer tooling refresh |
| jest-resolve | 29.7.0 | high | jest-haste-map | Defer tooling refresh |
| jest-resolve-dependencies | 29.7.0 | high | jest-snapshot | Defer tooling refresh |
| jest-runner | 29.7.0 | high | @jest/console, @jest/environment, @jest/test-result, @jest/transform, jest-environment-node, jest-haste-map, jest-message-util, jest-resolve, jest-runtime, jest-watcher | Defer tooling refresh |
| jest-runtime | 29.7.0 | high | @jest/environment, @jest/fake-timers, @jest/globals, @jest/test-result, @jest/transform, jest-haste-map, jest-message-util, jest-resolve, jest-snapshot | Defer tooling refresh |
| jest-snapshot | 29.7.0 | high | @jest/transform, expect, jest-message-util | Defer tooling refresh |
| jest-watcher | 29.7.0 | high | @jest/test-result | Defer tooling refresh |
| markdown-it | 14.2.0 | moderate | markdown-it | Defer tooling refresh |
| micromatch | 4.0.8 | high | braces | Defer tooling refresh |
| secretlint | 10.2.2 | high | globby | Defer tooling refresh |
| tailwindcss | 3.4.18 | high | chokidar, fast-glob, micromatch | Defer tooling refresh |
| ts-loader | 9.5.4 | high | micromatch | Defer tooling refresh |

## Rechecked during release preparation — 2026-10-08

`npm audit --json --registry=https://registry.npmjs.org` and
`npm audit --audit-level=high --registry=https://registry.npmjs.org` report 52
affected package names: 43 high, eight moderate, one low, and zero critical.
This is transitive severity propagation, not 52 separate vulnerabilities.
Every high or moderate affected node is marked `dev: true` in the lockfile;
the VSIX bundles application code rather than this development dependency tree.
`npm audit --omit=dev --json` confirms the runtime dependency subset has only
the low DOMPurify finding, with zero moderate, high, or critical findings.
The existing high/moderate rows above retain their reachability and deferred
tooling-refresh disposition. Newly affected rows are:

| Package | Locked version | Severity | Advisory or affected child | Action |
|---|---|---|---|---|
| @istanbuljs/load-nyc-config | 1.1.0 | Moderate | js-yaml | Defer Jest/coverage tooling refresh |
| argparse | 1.0.10 | Moderate | [unbounded precision through sprintf-js](https://github.com/advisories/GHSA-hp3w-g68c-fv3c) | Defer Jest/coverage tooling refresh |
| babel-plugin-istanbul | 6.1.1 | Moderate | @istanbuljs/load-nyc-config | Defer Jest/coverage tooling refresh |
| js-yaml | 3.15.2 | Moderate | argparse | Defer Jest/coverage tooling refresh |
| postcss-nested | 6.2.0 | Moderate | postcss-selector-parser | Defer Tailwind/build tooling refresh |
| postcss-selector-parser | 6.1.4 | Moderate | [quadratic selector parsing](https://github.com/advisories/GHSA-rj75-hqrm-r3gf) | Defer Tailwind/build tooling refresh |
| source-map-js | 1.2.1 | High | [indexed source-map offset denial of service](https://github.com/advisories/GHSA-68fv-2mgg-jv7q) | Defer build tooling refresh |
| sprintf-js | 1.0.3 | Moderate | [unbounded precision](https://github.com/advisories/GHSA-hp3w-g68c-fv3c) | Defer Jest/coverage tooling refresh |

Ordinary tests and builds exercise these tools but do not prove resistance to
hostile patterns or source maps. No application import or shipped runtime
dependency path was found for the high/moderate nodes. DOMPurify remains the
one low runtime finding and now has a second advisory,
[GHSA-6688-9rhm-gjv2](https://github.com/advisories/GHSA-6688-9rhm-gjv2);
both reported cases require `IN_PLACE`, which the current string-sanitizing
caller does not use. Keep the focused dependency update separate from release
preparation and audit again before public publication.


## Rechecked during v2.11.0 preparation — 2026-10-16

The configured CodeArtifact registry returned HTTP 404 for both full-audit
commands after a network-enabled retry. Public-registry fallbacks
(`npm audit --json --registry=https://registry.npmjs.org` and
`npm audit --audit-level=high --registry=https://registry.npmjs.org`) completed
and returned nonzero for **53 affected package names: one critical, 43 high,
eight moderate, and one low**. These counts include propagated dependency
severity, rather than 53 distinct advisories. All critical/high/moderate nodes
are marked `dev: true` in the lockfile. No dependency declarations or resolutions
were changed for this release.

The new critical node is `handlebars@4.7.9`, pulled in only by `ts-jest@29.4.5`
(`npm explain handlebars`). Its only use inside ts-jest is the `config:init`
command in `dist/cli/config/init.js:101`, which compiles its bundled constant
`JEST_CONFIG_TEMPLATE`. Release tests, coverage, build and packaging do not run
that initializer, and the extension imports no Handlebars code. The reported
[inline embedding](https://github.com/advisories/GHSA-xw65-4hp5-5hc7),
[AST type confusion](https://github.com/advisories/GHSA-8r5x-fm3f-whwj), and
[own-property bypass](https://github.com/advisories/GHSA-p8wg-vrv2-v86f)
paths are not exercised by the release workflow or shipped extension. Defer
its patched tooling update with this existing dependency-maintenance task;
this is a reachability disposition, not a claim that the installed package is
patched or resistant to malicious templates.

The production-only public audit returned **one low DOMPurify finding and
zero critical/high/moderate findings**. Current `MarkdownRenderer` sanitizes
strings and uses neither `IN_PLACE` nor `afterSanitize` hooks. The full-suite
sanitizer tests exercise executable HTML, event handlers, dangerous links,
image beacons, and the parser-failure fallback; they do not constitute an
exploit proof for the upstream advisories. The remaining tooling findings
have the same reachability dispositions as the October 8 audit. Release tests,
coverage, lint and build exercise the ordinary tooling paths; they do not
prove resistance to hostile globs, source maps, selectors, precision
specifiers, or Markdown supplied to those development tools.

Per-package disposition for every current critical/high/moderate node:

| Package | Locked versions | Severity | Advisory package or affected child | Action |
|---|---|---|---|---|
| @istanbuljs/load-nyc-config | 1.1.0 | moderate | js-yaml | Defer focused development-tool refresh |
| @jest/console | 29.7.0 | high | jest-message-util | Defer focused development-tool refresh |
| @jest/core | 29.7.0 | high | @jest/console, @jest/reporters, @jest/test-result, @jest/transform, jest-config, jest-haste-map, jest-message-util, jest-resolve, jest-resolve-dependencies, jest-runner, jest-runtime, jest-snapshot, jest-watcher, micromatch | Defer focused development-tool refresh |
| @jest/environment | 29.7.0 | high | @jest/fake-timers | Defer focused development-tool refresh |
| @jest/expect | 29.7.0 | high | expect, jest-snapshot | Defer focused development-tool refresh |
| @jest/fake-timers | 29.7.0 | high | jest-message-util | Defer focused development-tool refresh |
| @jest/globals | 29.7.0 | high | @jest/environment, @jest/expect | Defer focused development-tool refresh |
| @jest/reporters | 29.7.0 | high | @jest/console, @jest/test-result, @jest/transform, jest-message-util | Defer focused development-tool refresh |
| @jest/test-result | 29.7.0 | high | @jest/console | Defer focused development-tool refresh |
| @jest/test-sequencer | 29.7.0 | high | @jest/test-result, jest-haste-map | Defer focused development-tool refresh |
| @jest/transform | 29.7.0 | high | babel-plugin-istanbul, jest-haste-map, micromatch | Defer focused development-tool refresh |
| @typescript-eslint/eslint-plugin | 5.62.0 | high | @typescript-eslint/parser, @typescript-eslint/type-utils, @typescript-eslint/utils | Defer focused development-tool refresh |
| @typescript-eslint/parser | 5.62.0 | high | @typescript-eslint/typescript-estree | Defer focused development-tool refresh |
| @typescript-eslint/type-utils | 5.62.0 | high | @typescript-eslint/typescript-estree, @typescript-eslint/utils | Defer focused development-tool refresh |
| @typescript-eslint/typescript-estree | 5.62.0 | high | globby | Defer focused development-tool refresh |
| @typescript-eslint/utils | 5.62.0 | high | @typescript-eslint/typescript-estree | Defer focused development-tool refresh |
| @vscode/vsce | 3.9.2 | high | secretlint | Defer focused development-tool refresh |
| argparse | 1.0.10 | moderate | sprintf-js | Defer focused development-tool refresh |
| babel-jest | 29.7.0 | high | @jest/transform, babel-plugin-istanbul | Defer focused development-tool refresh |
| babel-plugin-istanbul | 6.1.1 | moderate | @istanbuljs/load-nyc-config | Defer focused development-tool refresh |
| brace-expansion | 1.1.18, 2.1.4, 5.0.9 | high | brace-expansion | Defer focused development-tool refresh |
| braces | 3.0.3 | high | braces | Defer focused development-tool refresh |
| chokidar | 3.6.0 | high | braces | Defer focused development-tool refresh |
| create-jest | 29.7.0 | high | jest-config | Defer focused development-tool refresh |
| expect | 29.7.0, 30.2.0 | high | jest-message-util | Defer focused development-tool refresh |
| fast-glob | 3.3.3 | high | micromatch | Defer focused development-tool refresh |
| globby | 11.1.0, 14.1.0 | high | fast-glob | Defer focused development-tool refresh |
| handlebars | 4.7.9 | critical | handlebars | Defer config-initialization tooling refresh |
| jest | 29.7.0 | high | @jest/core, jest-cli | Defer focused development-tool refresh |
| jest-circus | 29.7.0 | high | @jest/environment, @jest/expect, @jest/test-result, jest-message-util, jest-runtime, jest-snapshot | Defer focused development-tool refresh |
| jest-cli | 29.7.0 | high | @jest/core, @jest/test-result, create-jest, jest-config | Defer focused development-tool refresh |
| jest-config | 29.7.0 | high | @jest/test-sequencer, babel-jest, jest-circus, jest-environment-node, jest-resolve, jest-runner, micromatch | Defer focused development-tool refresh |
| jest-environment-jsdom | 29.7.0 | high | @jest/environment, @jest/fake-timers | Defer focused development-tool refresh |
| jest-environment-node | 29.7.0 | high | @jest/environment, @jest/fake-timers | Defer focused development-tool refresh |
| jest-haste-map | 29.7.0 | high | micromatch | Defer focused development-tool refresh |
| jest-message-util | 29.7.0, 30.2.0 | high | micromatch | Defer focused development-tool refresh |
| jest-resolve | 29.7.0 | high | jest-haste-map | Defer focused development-tool refresh |
| jest-resolve-dependencies | 29.7.0 | high | jest-snapshot | Defer focused development-tool refresh |
| jest-runner | 29.7.0 | high | @jest/console, @jest/environment, @jest/test-result, @jest/transform, jest-environment-node, jest-haste-map, jest-message-util, jest-resolve, jest-runtime, jest-watcher | Defer focused development-tool refresh |
| jest-runtime | 29.7.0 | high | @jest/environment, @jest/fake-timers, @jest/globals, @jest/test-result, @jest/transform, jest-haste-map, jest-message-util, jest-resolve, jest-snapshot | Defer focused development-tool refresh |
| jest-snapshot | 29.7.0 | high | @jest/transform, expect, jest-message-util | Defer focused development-tool refresh |
| jest-watcher | 29.7.0 | high | @jest/test-result | Defer focused development-tool refresh |
| js-yaml | 3.15.2 | moderate | argparse | Defer focused development-tool refresh |
| markdown-it | 14.2.0 | moderate | markdown-it | Defer focused development-tool refresh |
| micromatch | 4.0.8 | high | braces | Defer focused development-tool refresh |
| postcss-nested | 6.2.0 | moderate | postcss-selector-parser | Defer focused development-tool refresh |
| postcss-selector-parser | 6.1.4 | moderate | postcss-selector-parser | Defer focused development-tool refresh |
| secretlint | 10.2.2 | high | globby | Defer focused development-tool refresh |
| source-map-js | 1.2.1 | high | source-map-js | Defer focused development-tool refresh |
| sprintf-js | 1.0.3 | moderate | sprintf-js | Defer focused development-tool refresh |
| tailwindcss | 3.4.18 | high | chokidar, fast-glob, micromatch, postcss-nested, postcss-selector-parser | Defer focused development-tool refresh |
| ts-loader | 9.5.4 | high | micromatch | Defer focused development-tool refresh |
