# PR #355: Astra 6.2 focused re-review

**Changes requested: one new P2.** Product head `e486b5e87f6284ec2031d71143252808112d1359`; live release base `55e2f5e6fbedb00d0fe2f0452a7116109c6a5995`.

## P2: Make the source of a paid Listen explicit in confirmation

[CadencePanel.tsx:170–185](https://github.com/okeylanders/prose-minion-vscode/blob/e486b5e87f6284ec2031d71143252808112d1359/packages/core/src/presentation/webview/components/metrics/cadence/CadencePanel.tsx#L170-L185) names the live editor preview in the source well; the measured source name is in a separate tab. [CadenceListenPanel.tsx:74–79](https://github.com/okeylanders/prose-minion-vscode/blob/e486b5e87f6284ec2031d71143252808112d1359/packages/core/src/presentation/webview/components/metrics/cadence/CadenceListenPanel.tsx#L74-L79) gives only sentence and word counts for the frozen passage, even though [useCadence.ts:153–169](https://github.com/okeylanders/prose-minion-vscode/blob/e486b5e87f6284ec2031d71143252808112d1359/packages/core/src/presentation/webview/hooks/domain/useCadence.ts#L153-L169) retains the prior measurement when the source changes. On Analysis, the currently named file or scope can differ from the measured passage behind Start reading. Counts need not distinguish them. The writer can authorize a paid dispatch believing it will send the newly displayed source.

Name the frozen file and selection range or whole-file scope immediately next to the confirmation, or require a new Measure when the selected source differs. Pin the case with two measured/live sources of equal counts while Analysis is selected, using an offline provider.

The four prior P2 fixes are present: metadata-only Active File preview, explicit committed-but-not-refreshed result, evidence-aware linking, and guarded edits during paid Listen. The separately reported reply framing issue is resolved by the current decoder and covered by the release re-review. Full integration CI was still running at the last check. Static re-review only; no native VS Code, browser, or paid provider run.
