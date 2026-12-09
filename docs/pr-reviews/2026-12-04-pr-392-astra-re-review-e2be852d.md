# Astra 6.2 review: Prose Minion #392

**Re-review clear; prior logging P2 fixed.** Reviewed product `e2be852d` against `epic/tech-debt-sweep-2-18` at `fb3dc2d5`. Live target is `b1536038`; this is not a verdict on that integration.

Both preview and lens rejections now log closed error categories and reply lengths, not raw validator messages. The regression covers unknown-field names in both the log and user-facing error; raw details stay in the intentional local recovery artifact. No actionable finding remains in the inspected follow-up.

No PR CI was visible on this product head. Reviewed source and committed tests; no independent native run or provider call. Fable owns merges.
