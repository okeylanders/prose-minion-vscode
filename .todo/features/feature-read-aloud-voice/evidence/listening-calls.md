# The 11 listening calls, 2026-12-28

Okey said yes to these on 2026-12-28 ("Make the 11 calls"). They cost **$0.40** on OpenRouter's own records. Nothing was retried.

- **Text:** *Alice's Adventures in Wonderland*, chapter I. The short one is the first two paragraphs (112 words, 592 characters). The long one is 1,445 words, 7,540 characters; part of it was typed from memory, so a word may differ from the printed book.
- **Pauses** are silences of 0.22 seconds or more, measured by software. **Nothing here says how a voice sounds:** I can't hear.

| # | Model and voice | Text | First sound | All of it | Length | Words a minute | Pauses | Estimate | Charged | Record ready after |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | elevenlabs/eleven-v4-turbo, george | short | 0.74 s | 5.92 s | 35.7 s | 188 | 13 | $0.0237 | $0.0237 | 13 s |
| 2 | mistralai/voxtral-mini-tts-3-1, en_paul_neutral | short | 1.04 s | 5.54 s | 32.4 s | 207 | 5 | $0.0077 | $0.0077 | 7 s |
| 3 | microsoft/mai-voice-2.1, en-US-Harper | short | 1.17 s | 1.74 s | 32.6 s | 206 | 12 | $0.0130 | $0.0130 | 13 s |
| 4 | google/gemini-3.8-flash-tts, Kore | short | 9.97 s | 10.48 s | 36.7 s | 183 | 12 | $0.0101 | $0.0083 | 7 s |
| 5 | x-ai/grok-voice-tts-1.0, eve | short | 0.47 s | 2.31 s | 31.7 s | 212 | 11 | $0.0089 | $0.0089 | 13 s |
| 6 | inworld/inworld-tts-2, Ashley | short, one bracket | 0.22 s | 4.82 s | 31.1 s | 218 | 5 | $0.0120 | $0.0120 | 13 s |
| 7 | google/gemini-3.8-flash-tts, Kore | short, rhythm notes | 13.61 s | 13.76 s | 50.6 s | 133 | 19 | $0.0101 | $0.0115 | 7 s |
| 8 | inworld/inworld-tts-2, Ashley | short, one bracket, rhythm notes | 0.21 s | 6.02 s | 37.9 s | 179 | 12 | $0.0120 | $0.0120 | 7 s |
| 9 | google/gemini-3.8-flash-tts, Kore | long | 53.91 s | 55.46 s | 479.6 s | 181 | 167 | $0.1310 | $0.1088 | 7 s |
| 10 | mistralai/voxtral-mini-tts-3-1, en_paul_neutral | long | 0.95 s | 14.1 s | 417.4 s | 208 | 154 | $0.0980 | $0.0980 | 7 s |
| 11 | mistralai/voxtral-mini-tts-3-1, en_paul_neutral | long, stopped at 2 s | 1.14 s | 2.0 s | 5.8 s |  | 2 | $0.0980 | $0.0980 | 20 s |

The rhythm notes in calls 7 and 8, written by hand to match what Cadence could say:

> Take a full breath after each of these words: "bank", "do", "reading", "it", "mind", "stupid", "daisies". Give extra weight to these words: "tired", "nothing", "pictures", "use", "suddenly", "White Rabbit". Read from "when suddenly" to "close by her" quickly, in one breath.

The recordings went to Okey in the planning session. They aren't in the repository.

## Two more, 2026-12-29: can Eleven follow the rhythm?

Okey said yes again ("Make the 2 calls"). Eleven v4 Turbo, `george`, the same 112 words, compared with call 1. They cost $0.0518, so the 13 calls came to $0.45.

| # | What was sent | Length | Pauses | Of half a second or more | All pauses | Charged |
|---|---|---|---|---|---|---|
| 1 | the text as it is | 35.7 s | 13 | 3 | 5.0 s | $0.0237 |
| 12 | `[pause]` at the seven breath places | 38.2 s | 11 | 8 | 6.2 s | $0.0259 |
| 13 | the same, and six stressed words in capitals | 38.6 s | 12 | 8 | 7.0 s | $0.0259 |

**Seconds of silence at each marked place,** matched to the text by order and time:

| After | Plain | 12 | 13 |
|---|---|---|---|
| bank | 0.27 | 0.73 | 0.94 |
| to do | 0.72 | 0.93 | 0.96 |
| reading | 0.39 | 0.57 | 0.76 |
| in it | 0.43 | 0.61 | 0.70 |
| mind | 0.32 | 0.50 | 0.63 |
| stupid | 0.52 | 0.56 | 0.61 |
| daisies | 0.40 | 0.54 | 0.57 |

All seven grew, both times. The two unmarked commas around "thought Alice" barely moved. The change is gentler than Gemini's or Inworld's. The words' weight can't be measured this way.
