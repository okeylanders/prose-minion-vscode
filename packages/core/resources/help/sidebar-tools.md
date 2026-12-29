# Sidebar tools

## Assistant

Select prose in the editor and choose **Prose Minion → Assistant**, or paste a passage into the Assistant sidebar. For a project-aware reading, supply context or ask the Context Assistant to build a brief from the source document and configured story resources. The resource pills identify the files behind the brief. Run a dialogue and microbeat pass for tags and action beats, a prose pass for pacing, imagery and cadence, or browse Writing Tools to pick a focused pass. You can copy or save the resulting analysis. The same tab opens the Workshop and Lightbox. **Workshop** opens your primary room or brings its tab forward, **+** opens another Workshop tab, and the arrow beside it lists recent saved sessions and closed rooms with recoverable work (see Multiple Workshop tabs).

When a passage comes from an editor selection, the **Source** line identifies its file. Pasting into the excerpt keeps that link only when the whole resulting passage matches the editor selection. Generate context can read that workspace file to understand what comes before and after the passage. Choose **×** beside the source to clear the file association and keep your excerpt. If the file is unavailable or exceeds 1 MiB, the Context Assistant can still use your excerpt and the configured story resources.

To use a whole file, select **Choose file** beside Paste. Browse or search your configured project folders, or select **Explore project folders…** for another text file in the workspace. The file replaces your excerpt immediately. Its source covers line 1 through the end. If the file exceeds 100,000 characters, your current excerpt and source stay in place. Select a scene from the file and use Paste instead.

A chosen file is read again each time you run a tool or Generate context, so the run always uses the text you last saved. If the file changed, the box shows the new text and a line says it was reloaded. Unsaved changes in the editor aren't included, and the Assistant says so. If the file can't be read, nothing is sent: the Assistant says why beside the button you pressed and keeps the text, and **×** lets you run on that text as it is. Once you edit the text in the box, it's your own and is never reloaded. An excerpt that is only part of a file isn't reloaded either.

When pasted text has no matching editor selection, the Assistant looks for the whole excerpt in your configured Chapters and Manuscript files. The **Paste** button also does this when it uses the clipboard. The search runs locally for passages of at least four words. It allows changes in spaces and line breaks while preserving spelling, punctuation and case.

A single match in a complete search adds the file, its lines and **found** to the source line. If several places match, or there is one match in a partial search, **Choose…** lets you select a listed match or **None**. The list shows up to 20 places and counts the rest. Editing your excerpt keeps its source. Clearing the excerpt or choosing **×** clears the source.

The AI passes use your OpenRouter key. Choose the Assistant and Context models separately. Enable craft guides to give applicable passes access to the bundled writing references.

## Dictionary

Select a word or phrase and choose **Word Lookup**, or enter it on the Dictionary tab. Add the surrounding passage for a reading sensitive to the character's voice and the sense used there. Entries can cover pronunciation, connotations, register, related words and examples. Topic & Related Lexicon adds a topic explanation and vocabulary. Chromatic Palettes adds named colors and swatches. New lookups use the Dictionary model.

A successful lookup or full entry requested by a Workshop persona also appears here, marked **Workshop**. You can ask a persona to find an earlier entry by word or definition. For a file filter, copy the name exactly as history shows it. Include the workspace folder only if it appears in that name. Reopening an entry leaves the history unchanged. In a virtual folder or a window with several folders, history lasts until you close the window or add or remove a folder. Returning to one local folder reopens its saved history.

Open **Lookup history** to reopen a saved entry without another model call. Search its word, context or source filename. Tick **Also search definitions** to search the entries themselves. Up to 500 lookups are kept. When a phrase already has an entry, choose **Open latest entry** to reuse it or **Look up again** for a fresh reading.

## Word search

In Search, choose **Word Search**, set the source and enter the words to find. Results show occurrences with context, per-file counts and clusters where occurrences are close. Use the Word Search settings to adjust case sensitivity, the context on either side of a match, the cluster distance and the minimum hits for a cluster. Literal search works offline. Assistant expansion is an optional model-assisted way to broaden the terms.

## Category search

In Search, choose **Category Search** and describe a category, such as clothing or verbs of hesitation. The Category Search model identifies words by meaning and the search tools locate their occurrences in your source. N-gram mode determines whether to include phrases. Minimum phrase occurrences filters the phrases considered. You can cancel a search, inspect partial results and export the report. For an incomplete search, the report shows how many candidates were checked in completed batches and how many never reached the model. A Workshop host or guest can also ask for a Category Search, which you approve on a card under its reply (see A category search a persona asks for).

## Passage search

In Search, choose **Passage Search** to find moments instead of words: a gesture written five ways, a habit of speech, a kind of scene. A model reads the text, so describe what to find in the **Question** field. The panel is laid out as Category Search is: **Scope**, **Path / Pattern**, the model, then the question. Choose one **Scope** at a time: **Active File**, **Manuscripts**, **Chapters** or **Selection**. **Path / Pattern** shows what that scope reads: the active file's path, or the patterns of the Manuscript Chapters or Draft Chapters & Outlines context group. To search anything else, such as your character or theme notes, type project-relative paths or patterns there, separated by commas (for example characters/*.md). What you type is what is searched; clear the field to go back to the scope's own files. Groups and patterns find matching Markdown and plain-text files across the open workspace folders. **Active File** reads the saved file on disk. **Selection** uses the current selection in the editor and works in an untitled draft. A Workshop persona can still propose a search over several groups at once.

Press **Estimate** before anything is sent. The line shows the number of calls, an approximate price and the model. The price is an estimate, not a limit, and it reads "price unavailable" when the model has no live price. It also says when files are left out. Changing the question, the scope, the path or pattern, the model or the organize option clears the estimate. **Run** sends exactly what was estimated. A progress bar shows the calls read and the instances found. **Stop** makes no further call and keeps what was found. The line reads **Stopping…** until the calls already in flight settle. The result counts files left unread or partly read and calls stopped in flight. A call already sent may still incur a charge. Prose Minion can total the cost only when the provider reports it for every request. Five reads in a row that end in provider failure after any retries also stop a search, and so does changing the API key. If the model's window turns out smaller than the estimate knew, a call that does not fit it is not sent and is not charged, and the result says how many were not.

A busy provider can recover during the search. Passage Search waits before trying a rate-limited or temporarily unavailable read again, up to twice. It can also ask once more for an unreadable reply. After a rate limit it sends one call at a time. If the provider requests a pause longer than 30 seconds, the search lets calls already in flight finish and leaves the remaining reads for you to retry later. Extra calls can affect the final cost.

If a file was searched only in part, the result and report say how many of its reads answered. The file list explains the gaps.

- **Rate limited** means the provider asked the search to slow down.
- **Provider unavailable** means the service or connection failed temporarily.
- **Provider error** means another provider failure prevented an answer.
- **Unreadable reply** means the response could not be used.
- **Too large** means the read would exceed the model's context window.
- **Stopped** means Stop interrupted the read or prevented it from starting.
- **Not sent** means the run ended before that read, for example after a key change, repeated failures or the instance limit.

Choose **Retry failed reads** to see the price for the missing reads. Approving that estimate runs only the eligible reads and combines the findings in reading order. A file that changed since the search is identified and skipped so its old quotes still point to the text that was searched. Start a fresh search to include its new text. After a retry, you can organize the combined findings again.

Each instance shows its file and line, the quoted text with a little context, a note and a label. Every quote is checked against the file, and the counts in the label table are counted by Prose Minion. Press a file and line to open the file there. A selection that has no saved file has nothing to open. **Organize the results** adds one call that reads the instances and writes a headline and an analysis whose numbered cites jump to their instances. Prose Minion checks the analysis against the instances: a claim that cites none of them, or puts words in quotation marks that they do not hold, is left out and counted. When there are too many instances for one call, the analysis reads a sample spread through the text and says how many it read; the list and the label table still hold them all. If the organizing call fails or nothing in its reply can be checked, the result says so and the list stays whole. If you stop a search after it has found instances, you can still organize them. With **Organize the results** selected, choose **Organize these results** to see the price, then **Organize** to approve the call. The result ends with what was left out and why. Copy the report, or save it to prose-minion/reports. Passage Search uses the Passage Search model, which follows the Category Search model until you choose one. Choose it under **Passage Search Model** in the panel or in Settings; **Same as Category Search** goes back to following. Choosing a model clears the estimate.

## Metrics

Choose a source in Metrics. **Prose Statistics** measures words, sentences, paragraphs, reading time, readability and dialogue. Lexical density measures the share of content words. Type-token ratio measures vocabulary variety. For a manuscript comparison, choose a publishing standards preset and a page size for the estimated page count. Multi-file reports can include chapter details when copied or saved.

**Style Flags** groups patterns such as repeated words, adverbs, filler, hedges, intensifiers, weak verbs and placeholders, with example sentences. These reports run locally and do not need an API key.

## Word frequency

In Metrics choose **Word Frequency** to see the most common words. The Word Frequency settings control the top list length, minimum word length, content-word filtering and a separate stopword table. Enable hapax legomena for words used once and set how many to display. Other options add bigrams, trigrams, parts of speech, group inflections by lemma, or adjust the word-length histogram. The counts are computed locally on the source you choose.

## Cadence

Open **Metrics → Cadence** and choose **Selection** or **Active File**. **Measure** and **Rhythm reading** sit side by side beneath the source, with **Read aloud** near them. Press **Measure** to count syllables and map stress locally for free. Cadence accepts up to 64 KiB of UTF-8 text, including unsaved edits. For a longer file, select a chapter or shorter passage. The source line follows the editor. **Measured** shows the sentences and IDs from your last measurement.

To request a model reading, expand **Rhythm reading** in the source box. It was called Listen before 2.22. If you open it before measuring, it prompts you to measure first. For passages up to 1,500 words, check the **Cadence model (Rhythm reading)**, estimated price and the sentence and word counts for the passage you will send. Opening the quote is free. The estimate includes the passage, its measures, the expected visible reply and any expected reasoning tokens. The final charge depends on the tokens the model uses. The model follows the Workshop model by default. Choose a different model here or in Settings. The price updates before the next **Start reading** press. Choose **Same as Workshop** to follow the Workshop model again.

Check the **Measured source** filename and line range or whole-file scope beside the confirmation. This stays tied to the last measurement when you change the editor selection or active file. Press **Start reading** to send the measured passage and its measures in one paid call using your OpenRouter key. You can proceed when the model has no listed price. If the price changes, review the new estimate before pressing again. **Stop** interrupts a reading in progress. A call already sent may still be charged.

In **Measured**, read each word above its beats. A large filled dot (●) means stressed, a ring (○) means lighter stress, a small dot (·) means weak, and a boxed question mark (?) means the syllable was counted but its stress is unknown. The **Key** lets you switch four overlays on or off. **Sags** underline runs of at least three weak beats. **Pileups** tie together adjacent words where consonants meet, with a heavier tie at five or more consonants. **Breaths** mark pauses and show each group’s length in syllables. **Twins** mark consecutive sentences with the same known stress pattern, counting primary and secondary stress alike. Speech and dialect can change how a line sounds.

Press a sentence ID to open its details in words. Use Up or Down to move between IDs, and Home or End to jump to the first or last. **Show in editor** selects the measured occurrence if its text still matches. **Copy the measures as text** copies the detailed table for the measured passage.

Press a dotted-underlined word or **Say how it’s stressed** to correct an unknown stress. For a known word, open the sentence’s details and choose **Change how a word is stressed**, then **Edit pronunciation**. Set the syllable count and press each beat to change its stress. **Save for this project** remeasures the captured text. Under **Pronunciations in this project**, use **Edit** or **Remove**. All folders in the workspace share the list of up to 128 entries. New sheet entries store stress only, so Cadence skips consonant pileups at their edges. If a word already has ARPABET sounds, changing stress keeps those sounds. Changing its syllable count replaces the sounds with stress alone. To change the sounds themselves, edit the ARPABET pronunciation in Workspace Settings. See [Project pronunciations in the Workshop reference](workshop.md#project-pronunciations).

A completed reading opens **Analysis**. **Does the rhythm work?** describes how the rhythm fits the story beat. A short selection may need only that paragraph. When the passage supports a fuller reading, **How the passage moves** follows changes in pace across the scene, **Where the weight lands** identifies which moment gets the emphasis, and **Voice and counterpoint** connects those choices to a character or point of view. **Listen again** offers an optional experiment to try aloud.

Sections can cite sentences directly. Press a sentence chip to jump to **Measured**, then **Back to** to return to its citation in **Analysis**. Cadence marks missing assessments and partial replies. Expand **Why sections were left out** for the recorded reasons. Older readings may show only the count.

Under **Detailed findings**, each claim connects a measured feature to a moment in the story. A short passage may yield one finding, while a longer scene may support several. Cadence checks each finding against the cited sentences and their measures. When a section cites a numbered finding, its sentence chips link to the supporting sentences. Press a claim to highlight the sentences it cites. Choose a sentence chip to switch to **Measured** and focus that sentence. Choose the claim tag beside the sentence to return to the claim in **Analysis**. To switch results directly, focus either result tab and use the Left or Right arrow. Home selects the first tab and End selects the last. Cadence measures suggested wording locally. A completed reading can have no findings when the rhythm gives little reason to single out a sentence. The call still counts. Measuring the same text again keeps its reading linked when its measures still match. If a pronunciation correction changes the figures, the cards say **Read from an earlier measurement of this text** and their sentence links are inactive. After you measure changed text, the old cards say **Read from an earlier version of this text** and their sentence links are inactive.

After a measurement, **Scansion Report** runs [Scansion](#scansion) on that passage.

Reloading the window clears the measurement and reading. Cadence remembers your source choice and four overlay switches. Saved pronunciations and the Cadence model (Rhythm reading) setting stay in Settings.

## Read aloud

A voice model reads a measured passage to you. Open **Metrics → Cadence**, press **Measure**, then open **Read aloud**. It starts on ElevenLabs' Eleven v4 Turbo, with the voice George, and you can choose others. The panel shows an estimated price, how long the audio should be and the measured source. Nothing is sent until you press **Generate audio**, and each press is one paid call on your OpenRouter key. If the price has changed since you saw it, nothing is sent and the new price is shown.

**Voice model (Read aloud)** opens a list of voice models. Each one shows its price for your passage, how many voices it has, the longest passage it takes and whether the provider may keep your text. **Zero retention** shows only models with a route that keeps nothing. A star after those words means the provider may still keep text its safety checks flag. The same choice is in Prose Minion's Settings and as `proseMinion.readAloud.model`. **Voice** opens that model's voices. Search them, star your favourites, or press **Sample** to hear one read your passage's first sentence. Each new sample is one paid call at the price on its button. When it's ready, press **Play sample**; playing it again is free. Each model remembers the voice you last chose, your favourites and your recent voices.

Two choices sit right above **Generate audio**, and in Settings. They work with voice models that can be directed: Eleven v4, v4 Turbo and v3, Gemini and a few others. **Read italics as thoughts** (`proseMinion.readAloud.thoughts`) is on from the start. A whole sentence in italics is read quietly, as a character's thought. A title, one stressed word or a line someone says aloud is not. Turn it off if your italics are letters or songs. It costs no extra call.

**Rhythm** (`proseMinion.readAloud.rhythm`) is off from the start. **Measured rhythm** adds pauses where Cadence measured a long breath, and weight to a few words. The **Helper model** picks those words first, so the price says **2 calls**. **Measured rhythm and Scansion Report** also uses the comments of a saved Scansion Report on exactly this passage, never its rewrites, and never runs a report for you. The player says which was used, or **pauses only** if the words couldn't be picked. The picks are kept until you reload the window. All of this goes only into the copy that is sent. Your text never changes.

Read aloud takes up to 1,500 words, about eight minutes. It reads your words as you wrote them. Markdown marks, hidden link addresses, comments, code blocks and front matter are left out, and square brackets are unwrapped, because some voice models act out what is inside them. If some of the measured words won't be read, the line under the price says how many will. Your file never changes.

When the audio arrives, press **Play**. It never starts by itself. Drag the slider, or focus it and use Left and Right to move five seconds, Home for the start and End for the end. The audio pauses when you leave Cadence for another tool. It keeps playing when you hide the sidebar, so you can follow along in the editor. If the audio is much shorter than the passage should take, a note says the voice may have stopped before the end.

What the call really cost appears beside the voice a few seconds after the audio. OpenRouter reports it separately, so the player doesn't wait. If you use your own provider key, the line says who billed you. If no answer comes, it says **cost not reported**.

**Stop** ends a call in progress and keeps no audio. The call may still be charged in full: some providers charge for the whole passage. The panel says what it cost once OpenRouter reports it. A failed call is never sent again by itself.

The audio is kept on your computer, in Prose Minion's own storage. It is never in your project and never in Git. In a Remote or WSL window it is on the remote machine. The newest 20 readings and 40 voice samples are kept, up to 300 MB, and older ones are removed to make room. After you reload the window, measure the same passage again and open **Read aloud** to get its audio back. **Delete audio** removes it at once. **Generate again…** shows the price for another reading and keeps the current audio until the new one arrives.

Only the passage is sent, through OpenRouter, to the voice model. With a rhythm on, it also goes to the helper model. Where OpenRouter lists a voice route that keeps nothing, that route is the only one used. Where it lists none, the panel says the provider may keep the text.

For a written analysis of the rhythm instead of sound, use **Rhythm reading** in [Cadence](#cadence).

## Craft Steering

In the Assistant's Writing Tools picker, open **Craft & Voice → Craft Steering**. The same pass is in the Workshop Tools picker, and you can ask a persona to run it on a passage. Use it when a paragraph sounds wrong aloud or a transition between sentences feels abrupt. The report examines sound, rhythm, narration and how one sentence leads to the next. It identifies what to preserve and offers revisions with their gains and costs. Creative Variations explore different treatments of the passage. Bound Creative Variations isolate particular craft choices for comparison.

## Scansion

In the Assistant's Writing Tools picker, open **Craft & Voice → Scansion**. The same pass is in the Workshop Tools picker, you can ask a persona to run it on a passage, and the Cadence tab's **Scansion Report** button runs it on the passage you measured, with the Assistant tab's context brief, and opens the report in the Assistant tab. A line under the button names the file and lines that were measured, which is what the report reads even if the editor has since moved elsewhere. Copy and Save record that measured passage and its source. Use it when you want a full report on how a passage sounds read aloud and whether that rhythm serves the moment. Scansion takes your context and craft guides like the other writing tools.

Prose Minion measures the passage locally with the Cadence engine before sending it to the model. The report opens with **Quick Diagnostic**, a reading of how the rhythm serves the scene. The model walks through the passage aloud, looking at echoes and twins, sags and breath, endings and peak lines, mouth traps and voice. It offers revision priorities, sample revisions, creative variations and craft notes.

When Scansion knows where the passage begins in a file, a citation such as **S3 (line 42)** points to the file line where that sentence starts. The final table includes a **Line** column. This works with a located Assistant or Workshop excerpt, a Cadence measurement from a file, or a configured project file you ask a Workshop persona to read. If a paste moves line breaks or you edit the excerpt, its source label still identifies the file and range. The report cites sentences by number alone. For pasted text with no known file location, the citation is simply **S3** and the table omits the Line column.

After the model’s prose, Prose Minion adds a note if the reading appears to state a count or stress pattern. The measured tables give the figures to use. **Measured revisions** follows when at least one revised passage could be measured. Revision 2 is the second fenced passage in the report. An empty, overlong or cut-off revision keeps its number and says why it could not be measured. Revisions have no file lines.

**Measured** comes last, even if you stop the report or the model’s reply is cut off. It gives each original sentence’s syllables, stress word by word, breaths, ending, twin, sags and pileups. Compare it with **Measured revisions** to hear what changed. A word shown as `?` has no known stress. Add it to the project’s pronunciation list in [Cadence](#cadence) and run Scansion again.

A Scansion report reads up to 2,000 words. For a longer passage, select one scene. If the passage is too long, has no sentences, or cannot be measured, Scansion explains why before making a model call.

For a short, linked reading of a measured passage, use **Rhythm reading** in [Cadence](#cadence). For sound and sentence-to-sentence movement without measurements, use [Craft Steering](#craft-steering).

## Restraint & Resonance

In the Assistant's Writing Tools picker, open **Craft & Voice → Restraint & Resonance**. The same pass is in the Workshop Tools picker, and you can ask a persona to run it on a passage. Use it when a passage is full of good lines and still feels crowded, or when you suspect it explains what it has already shown. The report first lists the lines to protect, including ones that look like excess and are doing a character's or a narrator's work. It then shows where strong lines compete and which one it would let keep the floor, where the prose goes on after a moment has landed, and which dialogue beats and tags the exchange could lose. Its changes only cut, use plainer words or move a line; it adds nothing. A **Volume Ladder** shows one stretch as written, quieter and plainest. For stale phrasing use Cliché, and for repeated words or gestures use Repetition.

## Verbs & Vitality

In the Assistant's Writing Tools picker, open **Craft & Voice → Verbs & Vitality**. The same pass is in the Workshop Tools picker, and you can ask a persona to run it on a passage. Use it when sentences are correct and feel stalled. The report asks where each sentence's energy sits: in the verb, or in a noun, a string of auxiliaries, a trailing participle, or a hand that acts for its owner. It first lists the still lines, passives and unusual verbs to keep, and says what each one does. An **Agency Map** shows who acts on whom. For each candidate it writes three levels of change: minimal, structural, and a discovery line that tries a verb with a new claim. It states no counts; for those, run Style Flags in Metrics. For a word that is merely safe, use Decision Points.
