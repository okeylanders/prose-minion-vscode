# I · When a reply is still all thinking

**2.21 · Small to medium · Merged into release (#518, `a0dada1`)** · `fix/all-thinking-follow-ups` → `release/v2.21.0`

The three follow-ups from #517's release review. Okey, 2026-12-22, through Ada: "Fix them in 2.21".

1. [The Dictionary saves an all-thinking result as a lookup](../../archive/tech-debt/2026-12-22-dictionary-saves-all-thinking-result.md)
2. [The Workshop keeps the host's line and pays to synthesize it](../../archive/tech-debt/2026-12-22-workshop-keeps-host-line-and-synthesizes-it.md)
3. [A higher ceiling can be refused on a low balance](../../archive/tech-debt/2026-12-22-higher-ceiling-can-be-refused-on-low-balance.md)

[Kickoff](kickoff-prompt.md) · [Live pass](live-pass.md) · [Ground rules](../../releases/v2.21.0-bundle-ground-rules.md)

## Defaults taken

| Implementation choice | Reason |
|---|---|
| After an all-thinking persona reply, history keeps the exchange, with one fixed app note in place of the reply | Holding nothing would mean re-sending the message, attachments and files read, and a new conversation would be empty. The note says it isn't a reply. |
| After an all-thinking tool run, history holds nothing. The turn stays in the thread with its cost, no synthesis runs, and an earlier report's follow-up conversation stays usable. | The run's conversation had no reply worth keeping. |
| The room marks the turn `noMessage`, now allowed on tool turns too | Guests, recall and export then see that nothing was said, instead of the app's line as someone's words. Optional and forward-only. |
| Search results and Try again roll back an all-thinking answer | Edit offers already do. The results stay sendable and the warning stays. |
| A 402 names the settings to change, and never retries | A retry without the thinking room could think through the whole reply and bill for it, on an account that is nearly empty. |
| The thinking room is trimmed to a speed's limit only for Economy and Fast | On Standard, the smallest limit among a model's providers can be tiny (gpt-oss-120b: 4,096 among 18 endpoints), which would bring empty replies back. |
| `noMessage` is set from the run's outcome, never from text | A model repeating the app's note or line can't be taken for the app. |
| A tool turn with no report records no Rewind mark | It committed no history. Cuts before, at and after it are tested. |
| The Dictionary's missing-sections note covers every failed section | A 402 or a timeout there was silent before. |
| No "was truncated" banner on a turn with no words | Nothing was cut short. |
