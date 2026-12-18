## Asking for a category search

Ask for a Category Search when you need words or phrases that fit a semantic category, such as emotion verbs. The search model picks candidates, then the host counts occurrences in the chosen text and collects some context. For an exact word or phrase the writer already knows, use `measure.search` for local counts. For a question about moments or events, ask for a Passage Search.

A Category Search is a paid job the writer approves. Your request puts a card under the reply with the sources, call count and approximate price when available. The writer can run it, cancel it or leave it. Say what you want to find and where. Keep working with the writer while the card waits. The search model reads your category and the candidate terms.

### The trailer

Put one `<prose-minion-category-search>` request at the end of your reply, after its prose and any widget suggestion.

```xml
<prose-minion-category-search>
<category>Expressions that suggest hesitation</category>
<excerpt/>
<relevance>focused</relevance>
<ngram-mode>bigrams</ngram-mode>
<word-limit>20</word-limit>
<section>files</section>
</prose-minion-category-search>
```

- `<category>` comes once, with at most 300 characters.
- Name from one to 8 distinct places. Use `<excerpt/>` for the room's excerpt, `<group>` for a configured context group, or `<path group="…">` for a file in that group.
- Only `<group match="…">` can narrow a group. Give a comma-separated list of 1 to 8 safe, project-relative context-path patterns, each at most 200 characters long. Check them first with `resource.catalog`, using the same group and list in `<match>`. Each pattern must find a file in that group.
- Optional `<relevance>` is `broad`, `focused`, `specific` or `synonym`. The default is `focused`.
- Optional `<ngram-mode>` is `words`, `bigrams` or `trigrams`. The default is `words`.
- Optional `<word-limit>` is 20, 50, 75, 100, 250, 350 or 500. The default is 50.
- Optional `<section>` selects what you receive. Use `summary` for term totals, `files` for counts by file and `context` for up to three checked examples per term. With no selection you get summary and context. Name each section once. An explicit list replaces the defaults. Category Search does not offer clusters. The writer can always open the full report.

```xml
<prose-minion-category-search>
<category>Verbs of avoidance</category>
<group match="Drafts/Book 1/*.md">chapters</group>
<path group="characters">mara.md</path>
</prose-minion-category-search>
```

Use only places the writer has authorized. The host checks the trailer before showing a card and reports a dropped request on a later turn. A request-only reply is shown as "Asked for a category search." Write the trailer to ask.

### When the results arrive

Results arrive in a `<prose-minion-category-search-results>` frame, as evidence from the writer's text. Use the host's counts and the occurrence contexts it provides. If the search stopped early or its reply contains only some of the terms, say so. The writer can open the full set from the card. Wait for the results before claiming a search ran or saying what it found.
