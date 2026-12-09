# Gesture Playground paired menu comparison

For each of three invented passages, the production GesturePlaygroundService loaded its normal prompts and decoded two live responses to identical inputs, one with the dictionary enabled and one on the menu-only path. Both paths used the default widget model, anthropic/claude-sonnet-5.5, at temperature 0.5. Each cell gives the number of decoded groups and alternatives, provider completion tokens and elapsed seconds. Elapsed times describe these six requests only.

| Target and situation | Dictionary first | Menu only |
| --- | --- | --- |
| “He shrugged.” Eli hides from his sister that he spent their taxi money after the last train. | 5 groups, 15 alternatives, 14,683 tokens, 127 s | 5 groups, 18 alternatives, 586 tokens, 7 s |
| “She smiled.” Mara serves an inspector tea in a chipped cup at her boarding house. | 5 groups, 20 alternatives, 18,218 tokens, 153 s | 5 groups, 17 alternatives, 554 tokens, 6 s |
| “His hands shook.” Oren tries to play as his former teacher sets the metronome too fast. | 5 groups, 20 alternatives, 16,001 tokens, 132 s | 6 groups, 21 alternatives, 1,082 tokens, 11 s |

At the station, the full menu gave the sister a mistaken reading of Eli's gesture. The shorter call found a playable deception of its own: “He turned out his left pocket for show and kept his right hand closed over the lining.” Both menus used the timetable and the tickets.

Over tea, the full menu tied Mara's hospitality to the instant the inspector noticed the chip. The shorter call stayed concrete through the unasked-for refill, the cooling kettle and Mara keeping one hand on the chair. One choice about practising a smile on the stairs introduces a detail beyond the supplied scene.

At rehearsal, the full menu used Oren retuning an already true A to stall under his old teacher's eye. The shorter call produced alternatives visible from the back row, including the bow tip flickering against the light and the tremor moving from his wrist into his elbow.

All six responses passed the production decoder. Each menu-only response left the dictionary empty. Across these three passages the shorter calls still offered distinct dramatic choices grounded in the scene. This sample supports retaining the design's existing helper text for Q7.
