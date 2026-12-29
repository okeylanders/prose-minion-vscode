# Settings

## Setting model run preferences

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.modelRunPreferences | object | {} | Speed tier and reasoning effort chosen in the model picker, saved separately for each scope and model. |

## Setting assistant model

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.assistantModel | string | "anthropic/claude-sonnet-5.5" | AI model for assistant tools (Prose/Dialogue analysis). See Settings Overlay for curated list, or enter any OpenRouter model ID. |

## Setting dictionary model

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.dictionaryModel | string | "anthropic/claude-haiku-5.5" | AI model for dictionary and utility tools. See Settings Overlay for curated list, or enter any OpenRouter model ID. |

## Setting context model

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.contextModel | string | "openai/gpt-6.2-sol" | AI model for context bot features. See Settings Overlay for curated list, or enter any OpenRouter model ID. |

## Setting widget model

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.widgetModel | string | "anthropic/claude-sonnet-5.5" | AI model for quality-first Conversation Widget generation (for example, Gesture Playground's semantic scan and alternatives). Enter any OpenRouter model ID. |

## Setting lightbox model

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.lightboxModel | string | "" | AI model for the Lightbox's analyses. Leave empty to use the same model as the Workshop (`#proseMinion.assistantModel#`), following it when it changes. Choosing a model here, or in the Lightbox's model picker, gives the Lightbox its own, and never changes the Workshop's. Enter any OpenRouter model ID. |

## Setting proofread model

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.proofreadModel | string | "anthropic/claude-haiku-5.5" | AI model for Proofread (the editor's right-click **Prose Minion: Proofread** commands). Proofreading wants precise, repeatable corrections across many small calls, so the default is a fast, inexpensive model. Enter any OpenRouter model ID. |

## Setting craft model

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.craftModel | string | "" | AI model for Craft Flags (the editor's right-click **Prose Minion: Craft Flags** command), which reads a whole chapter and flags line notes such as clichés and shifts of register. Leave empty to use the same model as the Workshop (`#proseMinion.assistantModel#`), following it when it changes. Choosing a model here gives Craft Flags its own, and never changes the Workshop's. Enter any OpenRouter model ID. |

## Setting cadence model

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.cadenceModel | string | "" | **Cadence model (Rhythm reading)** reads the measured passage in **Metrics → Cadence**. Leave empty to follow the Workshop model (`#proseMinion.assistantModel#`), or enter an OpenRouter model ID for Rhythm reading. |

## Setting read aloud model

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.readAloud.model | string | "elevenlabs/eleven-v4-turbo" | **Voice model (Read aloud)** reads a measured passage in **Metrics → Cadence**. Choose it there or in Prose Minion's Settings, where each voice model shows its price and whether it may keep your text. Enter an OpenRouter speech model ID. |

## Setting read aloud thoughts

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.readAloud.thoughts | boolean | true | **Read italics as thoughts (Read aloud)** reads a whole sentence in italics quietly, as a character's thought. A title or one stressed word isn't one. Turn it off if your italics are letters or songs. Only voice models that can be directed use it. |

## Setting read aloud rhythm

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.readAloud.rhythm | string | "off" | **Rhythm (Read aloud)** shapes a reading in **Metrics → Cadence** by what Cadence measured. Only voice models that can be directed use it. |

## Setting helper model

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.helperModel | string | "" | AI model for the helper agent's small automatic tasks, such as drafting a memory's title and summary when you save a Workshop reply to memory. Leave empty to use the same model as Proofread (`#proseMinion.proofreadModel#`), following it when it changes. Choosing a model here gives the helper its own, and never changes Proofread's. Enter any OpenRouter model ID. |

## Setting passage search model

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.passageSearchModel | string | "" | AI model for Passage Search, which reads your files to find the passages that answer a question. Leave empty to use the same model as Category Search (`#proseMinion.categoryModel#`), following it when it changes. Choosing a model here gives Passage Search its own, and never changes Category Search's. Enter any OpenRouter model ID. |

## Setting craft flags categories

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.craftFlags.categories | array | ["cliche","register","gesture","continuity"] | Which line notes **Prose Minion: Craft Flags** looks for. Each one is a request of its own, priced in the confirmation before anything is sent. Words inside quotation marks are always left alone; a gesture in a dialogue beat is narration, and is read. |

## Setting craft flags reasoning

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.craftFlags.reasoning | string | "standard" | How much reasoning **Prose Minion: Craft Flags** requests for each category when the model supports it. Thinking gets its own room on top of the reply and is billed. Light reduces the estimated cost. An older `off` setting uses Standard. |

## Setting proofread fix review

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.proofread.fixReview | string | "preview" | How **Prose Minion: Proofread and Fix**, and the *Fix all* quick fix, bring their fixes to the file. Either way the fixes are one undoable change and the file is never saved for you, and tense and agreement issues are only ever flagged. A single *Replace with* quick fix always applies at once. |

## Setting proofread spelling convention

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.proofread.spellingConvention | string | "auto" | The spelling **Prose Minion: Proofread** holds your text to. With a convention named, a word spelled to another one (*colour* or *color*) is flagged, and **Proofread and Fix** corrects it when the change is small. With `auto`, only a spelling that breaks the text's own pattern is flagged. Proper names keep their own spelling. When a file writes a word both ways (*grey* and *gray*), the convention's spelling is the one kept; with `auto`, the more used. |

## Setting proofread word list

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.proofread.wordList | array | [] | Names and invented words **Prose Minion: Proofread** accepts as spelled: never flagged as a spelling or wrong word, in any case or with a possessive (*Dinah's*), and never flagged as a variant of another name or as a word spelled two ways. An entry of several words counts word by word. Set it in your workspace settings to keep a list per project. |

## Setting cadence pronunciations

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.cadence.pronunciations | object | {} | In Workspace Settings (JSON), give a word either CMU ARPABET sounds, as in `{"Dinah":"D AY1 N AH0"}`, or one space-separated stress digit per syllable, as in `{"Quillaby":"1 0 0"}`. Use 1 for primary stress, 2 for lighter stress and 0 for weak syllables. In ARPABET, add the digit to each vowel. A stress-only entry gives the rhythm and leaves consonant sounds unknown. All folders in the workspace share the list of up to 128 words. |

## Setting proofread reasoning

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.proofread.reasoning | string | "light" | How much a thinking model may think before it proofreads each passage. Thinking gets its own room on top of the reply's and is billed. Models differ in how closely they follow the level. A model the OpenRouter catalog marks as always thinking cannot be asked for `off`: Proofread then sends nothing and says so, and you choose a level or another model. If a reply is still cut off, the Output panel says how much went to thinking. Models that do not think ignore this. |

## Setting category model

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.categoryModel | string | "openai/gpt-oss-120b:nitro" | AI model for Category Search (curated list) |

## Setting include craft guides

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.includeCraftGuides | boolean | true | Include craft guides in AI prompts (provides additional writing guidance but uses more tokens) |

## Setting reports save automatically

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.reports.saveAutomatically | boolean | true | Save a copy of completed Assistant and Workshop analyses of a file or selection. Turn this off in User settings to disable automatic copies in every project, or in Workspace settings for this project. In a single-folder workspace, reports can travel with the project through Git. With no folder or several folders, they last for this window only. |

## Setting ui show token widget

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.ui.showTokenWidget | boolean | true | Show the session token usage widget in the header (tokens and optional cost). |

## Setting ui theme

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.ui.theme | string | "follow-vscode" | Palette for the sidebar and the Workshop and Lightbox tabs: follow your active VS Code color theme (the default), or pin Prose Minion's warm-dark brand look. Also toggleable from each header. |

## Setting temperature

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.temperature | number | 0.7 | AI creativity level (0 = focused, 2 = very creative) |

## Setting max tokens

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.maxTokens | number | 10000 | Maximum length of a reply, in tokens. A model that thinks first gets extra room for it, set by its Reasoning level, and that thinking is billed on top. |

## Setting claude cache ttl

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.claudeCacheTtl | string | "5m" | Cache duration for retained Claude conversations. Reuse refreshes the window. Cache-read pricing is unchanged. Applies to subsequent requests. |

## Setting context paths characters

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.contextPaths.characters | string | "characters/**/*,Characters/**/*" | Comma-separated glob patterns for character reference files (only .md and .txt files are used). |

## Setting context paths locations

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.contextPaths.locations | string | "locations/**/*,Locations/**/*,Locations-Settings/**/*" | Comma-separated glob patterns for setting/location files (only .md and .txt files are used). |

## Setting context paths themes

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.contextPaths.themes | string | "themes/**/*,Themes/**/*" | Comma-separated glob patterns for theme notebooks (only .md and .txt files are used). |

## Setting context paths things

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.contextPaths.things | string | "things/**/*,Things/**/*" | Comma-separated glob patterns for important objects or props (only .md and .txt files are used). |

## Setting context paths chapters

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.contextPaths.chapters | string | "drafts/**/*,Drafts/**/*,outlines/**/*,Outlines/**/*" | Comma-separated glob patterns for draft chapters and outlines (only .md and .txt files are used). |

## Setting context paths manuscript

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.contextPaths.manuscript | string | "manuscript/**/*,Manuscript/**/*" | Comma-separated glob patterns for polished manuscript chapters (only .md and .txt files are used). |

## Setting context paths project brief

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.contextPaths.projectBrief | string | "brief/**/*,Brief/**/*" | Comma-separated glob patterns for project brief materials (only .md and .txt files are used). |

## Setting context paths general

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.contextPaths.general | string | "research/**/*,Research/**/*,tone-and-style/**/*,Tone-And-Style/**/*,literary-devices/**/*,Literary-Devices/**/*,**/story-bible.md,**/synopsis.md,**/voice-and-tone.md,**/genre-conventions.md" | Comma-separated glob patterns for general reference material (only .md and .txt files are used). |

## Setting workshop conversation behavior

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.workshop.conversationBehavior | object | {"interactionMode":"balanced","expressionLevel":"full","relationalDepth":"attuned","carryCuesThroughSession":true,"proactiveAssistance":true} | Durable defaults for Workshop conversation behavior. These explicit choices survive restart; inferred conversation-cue memory remains session-scoped. |

## Setting workshop writer profile

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.workshop.writerProfile | object | {"enabled":false,"preferredAddress":"","bio":""} | Optional global writer profile shared only with Workshop personas. It is not session memory and is not copied into project data. |

## Setting workshop project memory

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.workshop.projectMemory | string | "off" | Workshop Project Memory. One switch for every project; each project keeps its own notes in `prose-minion/memory/`. Personas see the notes only while this is on. |

## Setting workshop file edits

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.workshop.fileEdits | string | "ask" | Workshop persona file edits. A persona can propose an edit to a project file (a note, a chapter, or the excerpt's document). Nothing in a file changes until you press Apply on its card. |

## Setting workshop memory suggestions

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.workshop.memory.suggestions | string | "sparingly" | How readily Workshop personas suggest project notes. One choice for every project. It changes how often a persona suggests a note, never what a note may hold. It applies while Workshop Project Memory (`#proseMinion.workshop.projectMemory#`) is on; when that saves notes without asking, at most 5 are saved in one conversation and the rest wait as cards. |

## Setting workshop memory list size

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.workshop.memory.listSize | string | "standard" | How much of this project's notes Workshop personas are shown at the start of each conversation: the newest notes by title and summary, then every other note by its title alone, as many as fit. One choice for every project. Notes set to load in full are separate, and keep their own 5,000 tokens at every size. A change applies from the next conversation; an open conversation keeps the list it started with. It applies while Workshop Project Memory (`#proseMinion.workshop.projectMemory#`) is on. |

## Setting workshop helper drafts

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.workshop.helperDrafts | boolean | true | Let the helper draft in Workshop sheets as they open: a project memory's title, summary and kind when you save a message to memory, and a session's name and topics when you save or export an unnamed session. Anything you type first is kept. Each draft is a small call on the helper's model (`#proseMinion.helperModel#`). Turn this off to fill the sheets yourself; **Draft again** and **Suggest a draft** still ask the helper when you press them. |

## Setting workshop memory helper drafts

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.workshop.memory.helperDrafts | boolean | true | Renamed to `#proseMinion.workshop.helperDrafts#`. |

## Setting workshop tool call repair

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.workshop.toolCallRepair | string | "auto" | When a Workshop persona's request doesn't go through, the helper can correct the request's form for the persona to resend: when you press **Try again** on a request at the end of a reply, and on its own, mid-reply, when a persona's capability request (reading a file, looking up a word) is refused. The helper sees only the request's shape, never your text, and each correction is a small call on the helper's model (`#proseMinion.helperModel#`). Prose Minion checks every correction before the persona sees it and never sends one itself. Turn this off and Try again still runs, and a refused request is still explained to the persona. |

## Setting workshop reactions personas

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.workshop.reactions.personas | boolean | true | Let Workshop personas react to your message with an emoji, rarely and at most once a reply. Turn this off and personas no longer react; your own reactions, and what personas hear of them, stay as they are. |

## Setting workshop instructions drawings

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.workshop.instructions.drawings | boolean | false | An optional set of Workshop persona instructions (Conversation settings → Advanced). Teach personas to draw in their replies: a small SVG picture when it explains better than prose (an arc, a timeline, a map of who wants what). Off by default: drawings cost output tokens and their instructions cost context. Off, personas only know that drawings exist and that you can turn them on; a drawing a persona writes anyway still shows. |

## Setting workshop instructions next prompt

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.workshop.instructions.nextPrompt | boolean | true | An optional set of Workshop persona instructions (Conversation settings → Advanced). Let a Workshop persona suggest your next message when there's a clear next step. The suggestion shows as faint text in the empty message box: press **Tab** to make it your draft, **Esc** to dismiss it, or just type. It is never sent unless you send it. Turn this off and personas only know that suggestions exist and that you can turn them on, and suggestions already given stop showing. |

## Setting workshop web research

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.workshop.webResearch | object | {"enabled":false} | Optional per-window live-web research for Workshop persona conversations. Research may share active conversation context with OpenRouter and search providers. Workshop tools remain unchanged. |

## Setting publishing standards preset

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.publishingStandards.preset | string | "none" | Publishing standards preset for Metrics comparison: 'none', 'manuscript', or 'genre:<abbreviation\|name\|slug>'. |

## Setting publishing standards page size key

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.publishingStandards.pageSizeKey | string | "" | Selected trim size key for the chosen genre (uses page_sizes[].format when available, otherwise WIDTHxHEIGHT). |

## Setting word frequency top n

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.wordFrequency.topN | number | 100 | Top N words to include in the Word Frequency report. |

## Setting word frequency include hapax list

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.wordFrequency.includeHapaxList | boolean | true | Include the Hapax (frequency=1) word list at the bottom of the Word Frequency report. |

## Setting word frequency hapax display max

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.wordFrequency.hapaxDisplayMax | number | 300 | Maximum Hapax words to display inline in the report (full list still counted). |

## Setting word frequency include stopwords table

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.wordFrequency.includeStopwordsTable | boolean | true | Include a Top Stopwords table with counts and percentages. |

## Setting word frequency content words only

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.wordFrequency.contentWordsOnly | boolean | true | Show Top Words using content words only (excludes stopwords). |

## Setting word frequency pos enabled

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.wordFrequency.posEnabled | boolean | true | Enable POS sections using wink-pos-tagger. If the tagger cannot initialize, sections are marked unavailable. |

## Setting word frequency include bigrams

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.wordFrequency.includeBigrams | boolean | true | Include Top Bigrams (two-word phrases). |

## Setting word frequency include trigrams

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.wordFrequency.includeTrigrams | boolean | true | Include Top Trigrams (three-word phrases). |

## Setting word frequency enable lemmas

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.wordFrequency.enableLemmas | boolean | false | Enable a lemmatized Top Words view (experimental). |

## Setting word frequency length histogram max chars

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.wordFrequency.lengthHistogramMaxChars | number | 10 | Maximum token length to show in the Word Length Distribution histogram. |

## Setting word frequency min character length

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.wordFrequency.minCharacterLength | number | 1 | Minimum character length for words in Word Frequency results. Filter helps identify longer, more distinctive word patterns by excluding short common words. **1+** = all words, **3+** = excludes 'it', 'is', 'an', **5+** = multi-syllable words, **6+** = distinctive vocabulary, **7+** = complex words, **8+** = advanced vocabulary, **9+** = rare/specialized words. Applied to Top Words, POS, Bigrams/Trigrams, Hapax List, and Lemmas. Does NOT filter Stop Words or Length Histogram. |

## Setting word search context words

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.wordSearch.contextWords | number | 3 | Number of words to show around each word search match for context |

## Setting word search cluster window

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.wordSearch.clusterWindow | number | 50 | Maximum word distance to group matches into a cluster |

## Setting word search min cluster size

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.wordSearch.minClusterSize | number | 2 | Minimum number of matches required to form a cluster |

## Setting word search case sensitive

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.wordSearch.caseSensitive | boolean | false | Enable case-sensitive word search matching |

## Setting word search enable assistant expansion

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.wordSearch.enableAssistantExpansion | boolean | false | Enable assistant-based expansion for target words (synonyms, inflections). |

## Setting apply context window trimming

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.applyContextWindowTrimming | boolean | true | Apply context window trimming to prevent token limit errors. **Limits**: UI recommends 500-word excerpts; Context Agent (50K words), Analysis Agents (75K words total: excerpt + context + guides). Targets 128K token context window. Disable if using models with larger context windows (e.g., 200K+). |

## Setting debug logging

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.debugLogging | boolean | false | Log full rejected AI responses to the Output channel for protocol diagnosis. **Privacy**: these dumps may quote your manuscript text — leave off unless debugging, and avoid pasting the Output channel into public bug reports while enabled. |

## Setting category search ngram mode

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.categorySearch.ngramMode | string | "words" | Default search mode for new searches. Words = individual words, Bigrams = 2-word phrases, Trigrams = 3-word phrases. Changes take effect on panel reload. |

## Setting category search min phrase occurrences

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| proseMinion.categorySearch.minPhraseOccurrences | number | 2 | Default minimum phrase occurrences for bigram/trigram searches. Phrases appearing fewer times are filtered out. Changes take effect on panel reload. |
