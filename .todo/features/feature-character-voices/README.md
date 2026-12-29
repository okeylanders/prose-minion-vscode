# Feature #91: Stored Voices for Named Characters

**Date Identified:** 2026-12-29
**Status:** Idea, for later. C1–C9 open, each with a lean.
**Priority:** Medium
**Origin:** Okey, 2026-12-29:

> a new idea in the future. Allow for stored character voices for named characters. This will be model heavy and require memory storage for projects.

## Idea

The project remembers who sounds like what. Each named character has a voice, the narrator has one, and Read aloud uses them: George reads the narration, and Alice speaks in hers.

1. **A cast list for the project:** each character's name and nicknames, a voice model, a voice, and an optional line of direction ("dry, quick, never raises it").
2. **Read aloud finds who is speaking** in the passage, and gives each line of dialogue to its speaker's voice.
3. **The writer sees the casting before paying:** each line's speaker, any line it wasn't sure of, and the price.

## What's hard about it

- **Who is speaking.** Many lines have no "said Alice". A model has to work it out, and gets some wrong. The writer needs to see the answer and fix it.
- **Several voices in one reading.** From #61's plan: only Gemini and Fish take more than one speaker in a single call. With any other voice, each speech is its own paid call, and the pieces have to be joined into one recording.
- **Joining the pieces.** Loudness, pace and the pauses between speakers have to match. A failure partway through has already cost money.
- **Voices go away.** A provider can drop a voice a character depends on.

## Open questions

| # | Question | Ada's lean |
|---|---|---|
| C1 | Where is the cast kept? | **Its own file in the project,** `prose-minion/character-voices.json`, as pinned context has. It travels with the book. It's a table, not prose, so it doesn't fit a project memory note. |
| C2 | Who fills it in? | **The writer,** hearing samples first. A persona may suggest a character and a direction, and the writer applies it. |
| C3 | Who finds the speakers? | **A small model, once per passage,** returning line numbers and names only, as #61's rhythm does. The answer is kept with the passage, so it isn't paid for twice. |
| C4 | What about a line it isn't sure of? | **It's marked before Generate,** and the narrator reads it if the writer leaves it. |
| C5 | One model for everyone, or any mix? | **Start with one model for the whole cast** that takes several speakers in one call. Mixing models means many calls and joining. |
| C6 | A character with no voice yet? | **The narrator reads them.** No voice is picked without asking. |
| C7 | Thoughts in italics? | **In the thinking character's voice, quietly,** when it's clear whose they are. #61 already finds them. |
| C8 | Can a persona use it? | **Yes, later:** its Read aloud card uses the cast. |
| C9 | Cloning a real person's voice? | **No.** Only the voices the models offer. |

## Depends on

- [#61, Read aloud](../feature-read-aloud-voice/README.md): the voice client, the audio store, the player, prices and voice choice. Its plan already sets "Dialogue in different voices" aside as a feature of its own. This is that feature.
- Following the words as they're read, and longer passages in parts, both after 2.22. The second also has to join audio.

## Before it's designed

A paid listening test, with Okey's yes: one page of dialogue, two speakers and a narrator, on a model that takes several speakers in one call, against separate calls joined together.

## Completion criteria

To be written with the design.

## Related

- [#62, a song from an excerpt](../feature-song-from-excerpt/README.md)
- [Project memory](../feature-workshop-project-memory/README.md)
