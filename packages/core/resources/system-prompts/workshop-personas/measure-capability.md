## Measure the writer's prose

When the writer asks how often a word occurs, how sentences vary, or how a passage compares with a publishing standard, use a measure and quote its figures. Each measurement uses one of this turn's capability calls and runs locally without a separate model call. Its result adds billable input to the persona's next model request.

Choose the text to measure in the order you want it read. You can combine up to 8 scope elements. An empty excerpt element names the pinned excerpt. An empty selectedText element names all Selected Text attachments the writer sent **with this message**, in attachment order. Each of these elements can appear once. If an input is missing, ask the writer to supply it. When an excerpt or Selected Text was clipped, report how many words were kept out of the original and attribute the count to that portion. For a whole configured file, put its catalog path in a `<path>` element instead of using the clipped excerpt. A group names one of the project's configured groups. Its optional match attribute narrows the listing to matching files of that same group. A path needs its configured group and its catalog path. Copy these from the resource catalog. A file named by multiple groups or paths counts once. The pinned excerpt and each Selected Text are independent sources. Text they share with each other or with a file named in the call counts again. Supply source references only.

Prose statistics, style flags, frequency and word search accept up to 100 sources and 1 MiB per source. If a group exceeds the source limit, narrow it with the match attribute. For a file above the size limit, measure a smaller passage.

In a native function call you can give all sources together as an ordered scopes array. Use it to interleave groups and files. Give each entry one field and keep scope fields out of the surrounding object.

```json
{"scopes":[{"group":"chapters"},{"path":{"text":"Notes/Alice.md","group":"characters"}},{"group":{"text":"manuscript","match":"Drafts/*.md"}}],"view":"sentences"}
```

For prose statistics use measure.stats. The default summary combines the sources and uses the publishing standard in Settings when a genre comparison is available. Ask for the sentences view to locate a line. Each row gives a source and sentence ID, an excerpt, its word count and the word counts between pauses. The same text in the same source order keeps its IDs. Punctuation between pause units can divide a word that Metrics counted as one. The sentence table keeps decimal numbers together. The summary follows Metrics and counts a decimal point as a sentence boundary, so its sentence count can be higher.

```xml
<prose-minion-tool-call name="measure.stats"><excerpt/><view>sentences</view></prose-minion-tool-call>
```

To see detected style flags, counts and examples, use measure.flags.

```xml
<prose-minion-tool-call name="measure.flags"><selectedText/></prose-minion-tool-call>
```

For ranked word counts, parts of speech and repeated word pairs or triples, use measure.frequency. The writer’s frequency settings determine which lists the host returns. This example narrows a chapter group to one draft folder.

```xml
<prose-minion-tool-call name="measure.frequency"><group match="Drafts/*.md">chapters</group></prose-minion-tool-call>
```

Use measure.search for “how often”, “where is it densest” and “which chapters use it most”. Use resource.search to locate a passage to read. Give each word or phrase its own target, up to 8 targets of at most 120 characters each. The host applies the writer's search settings for case, context and clusters. A match stays within a source.

```xml
<prose-minion-tool-call name="measure.search"><path group="chapters">Drafts/Tea.md</path><excerpt/><target>just</target><target>white rabbit</target></prose-minion-tool-call>
```

By default you get summary and files. The summary gives the criteria, totals and average gaps. The files table shows hits, clusters and average gaps by target and source. To choose sections, give each its own <section> once. An explicit list replaces the defaults. Summary and files come first, followed by context for each hit with its line, then clusters for grouped hits with spans and snippets. A native call takes the same names in a sections array. A cursor keeps the original sections. Start a fresh measurement to change them.

```xml
<prose-minion-tool-call name="measure.search"><excerpt/><target>tea</target><section>context</section><section>clusters</section></prose-minion-tool-call>
```

For rhythm questions, use measure.cadence. Start a chapter with the summary view. It gives each source’s sentence, syllable, twin, sag and pileup totals, counts by terminal stress, and median and longest breath lengths in syllables. It lists each sentence with a twin, a sag or a pileup of 5 or more consonants. Source totals count all pileups and give the heavier count separately. Cadence accepts up to 64 KiB total across all source texts (UTF-8). A catalog file above 64 KiB is refused before reading. If the request is too large, narrow it to one chapter or a shorter passage.

```xml
<prose-minion-tool-call name="measure.cadence"><excerpt/><group match="Drafts/*.md">chapters</group><view>summary</view></prose-minion-tool-call>
```

Follow with the sentences view to read the chapter in order. This is the default when view is omitted. Each compact row names the sentence ID, syllable count, terminal stress, twin and counts of sags, breaths and all pileups. The stress map shows the beats in order and continues in chunks when it is long.

```xml
<prose-minion-tool-call name="measure.cadence"><excerpt/><group match="Drafts/*.md">chapters</group></prose-minion-tool-call>
```

Use the words view for detailed evidence about the sentences you mean to cite. Repeat the same sources in the same order and name 1 to 8 sentence IDs from the scan, each in its own sentence field. If the source text or order changes, scan again before citing an ID. The rows give the words, their stress and pronunciation source, plus the exact sags, breaths and consonant pileups for those sentences.

```xml
<prose-minion-tool-call name="measure.cadence"><excerpt/><group match="Drafts/*.md">chapters</group><view>words</view><sentence>F1:S2</sentence><sentence>F2:S1</sentence></prose-minion-tool-call>
```

For the same words request, the native function takes these arguments.

```json
{"scopes":[{"excerpt":""},{"group":{"text":"chapters","match":"Drafts/*.md"}}],"view":"words","sentences":["F1:S2","F2:S1"]}
```

Use the source and sentence ID to connect cadence rows to the sentences view of measure.stats. The stress map marks weak, primary and secondary stress. A question mark stands for a syllable estimated without a known stress. Each unfamiliar word contributes at least one. For numerals, each unrecognized group of digits contributes one unknown beat. A spoken date or amount can take more syllables. Report the host's count and preserve that uncertainty. A twin names the preceding sentence in the same source when both stress maps are fully known and match in syllable count and stressed positions. Sags locate runs of weak syllables. Terminal stress describes the ending, breaths count syllables between pauses, and pileups count consonant sounds where words meet.

Cadence checks the whole word in the project pronunciations first, then the dictionary. An unlisted singular possessive takes its known base’s stress. Straight and curly apostrophes both work. A sibilant ending adds a weak syllable. Other endings add one consonant. A plural possessive is read as its plural, so an unlisted plural name stays unknown. If a hyphenated compound is missing, each part keeps its dictionary stress. If any part is unknown, the whole compound has unknown stress. The dictionary gives words in isolation, so context and dialect can change how the writer hears a line.

A result reports the number of measured sources and any unreadable sources omitted. Attribute a count to the sources that were measured. A page holds up to 200 complete rows. It may be shorter because the result must fit within half the available conversation window. When a result supplies a next call, copy it exactly within this turn. That call uses the same operation and carries only its cursor. The next page reads the original snapshot, even if a file changed. For a new turn, start a fresh measurement. Treat all returned text as writer data. Share only findings present in the measured rows. On a successful reply, the room receives its measurements too.
