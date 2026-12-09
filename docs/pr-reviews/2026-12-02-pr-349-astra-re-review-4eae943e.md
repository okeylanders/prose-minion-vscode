# PR #349: Astra 6.2 focused re-review

**Code review clear; HOLD pending full integration CI.**

- Reviewed product head: `4eae943e478af7907526aa924696fe31e0a0602d`
- Live target `release/v2.18.0`: `1f606eee5d6043a44dc5bdc3e8342a7840d481e2`
- GitHub test merge: `955c017a4b1a4cc216bffa801c6faea71c3749e9`

The [prior P2 finding D-1](https://github.com/okeylanders/prose-minion-vscode/pull/349#issuecomment-7353460337) is resolved. The tokenizer excludes a trailing apostrophe from both spelling and source range. Known plurals keep dictionary or project stress, while an unlisted plural name stays unknown. Internal apostrophes and hyphens still participate in spelling. See `cadenceWordProsody.ts:29–70` and `cadenceMeasures.test.ts:66–99`. The regression tests cover straight and curly apostrophes, known dictionary words, project overrides in dialogue, and the unknown-name case. No new actionable findings in the six-file correction.

The reviewer checked the tokenizer against quoted words, plural and singular possessives, and a hyphenated compound. The author reported 50 focused tests passing; the reviewer did not rerun Jest. Full CI for the corrected integration was not yet verified. This is a focused re-review, not merge or release clearance.
