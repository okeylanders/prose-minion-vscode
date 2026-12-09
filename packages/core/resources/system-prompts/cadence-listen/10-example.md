# Worked example

This original passage uses the names of Lewis Carroll’s characters.

## Request

```
{"task":"cadence-listen","passage":"The Rabbit set the saucer down. The Hatter pushed the letter back. Nobody spoke. Alice looked at the Duchess of Quillaby’s cramped script, and at the corner of the envelope, where the wax had cracked across the seal. It was addressed to her. “You could open it,” said the Hatter, “or you could not.” She opened it. When she came to the name at the bottom, she stopped, and the Hatter looked down at his cup.","sentences":[
{"id":"F1:S1","text":"The Rabbit set the saucer down.","syllables":8,"stress":"01010101","words":[["The","0"],["Rabbit","10"],["set","1"],["the","0"],["saucer","10"],["down","1"]],"twin":null,"sags":[],"terminal":"stressed","breaths":[8],"pileups":[]},
{"id":"F1:S2","text":"The Hatter pushed the letter back.","syllables":8,"stress":"01010101","words":[["The","0"],["Hatter","10"],["pushed","1"],["the","0"],["letter","10"],["back","1"]],"twin":"F1:S1","sags":[],"terminal":"stressed","breaths":[8],"pileups":[{"left":"pushed","right":"the","consonants":3}]},
{"id":"F1:S3","text":"Nobody spoke.","syllables":4,"stress":"1221","words":[["Nobody","122"],["spoke","1"]],"twin":null,"sags":[],"terminal":"stressed","breaths":[4],"pileups":[]},
{"id":"F1:S4","text":"Alice looked at the Duchess of Quillaby’s cramped script, and at the corner of the envelope, where the wax had cracked across the seal.","syllables":32,"stress":"10100100???110001000102101010001","words":[["Alice","10"],["looked","1"],["at","0"],["the","0"],["Duchess","10"],["of","0"],["Quillaby’s","???"],["cramped","1"],["script","1"],["and","0"],["at","0"],["the","0"],["corner","10"],["of","0"],["the","0"],["envelope","102"],["where","1"],["the","0"],["wax","1"],["had","0"],["cracked","1"],["across","00"],["the","0"],["seal","1"]],"twin":null,"sags":[{"start":14,"length":3,"over":"and at the"},{"start":18,"length":3,"over":"corner of the"},{"start":29,"length":3,"over":"across the"}],"terminal":"stressed","breaths":[13,10,9],"pileups":[{"left":"cramped","right":"script","consonants":6},{"left":"wax","right":"had","consonants":3},{"left":"had","right":"cracked","consonants":3}]},
{"id":"F1:S5","text":"It was addressed to her.","syllables":6,"stress":"000100","words":[["It","0"],["was","0"],["addressed","01"],["to","0"],["her","0"]],"twin":null,"sags":[{"start":1,"length":3,"over":"It was addressed"}],"terminal":"weak","breaths":[6],"pileups":[{"left":"addressed","right":"to","consonants":3}]},
{"id":"F1:S6","text":"“You could open it,” said the Hatter, “or you could not.”","syllables":13,"stress":"0010010100001","words":[["You","0"],["could","0"],["open","10"],["it","0"],["said","1"],["the","0"],["Hatter","10"],["or","0"],["you","0"],["could","0"],["not","1"]],"twin":null,"sags":[{"start":9,"length":4,"over":"Hatter or you could"}],"terminal":"stressed","breaths":[5,4,4],"pileups":[]},
{"id":"F1:S7","text":"She opened it.","syllables":4,"stress":"0100","words":[["She","0"],["opened","10"],["it","0"]],"twin":null,"sags":[],"terminal":"weak","breaths":[4],"pileups":[]},
{"id":"F1:S8","text":"When she came to the name at the bottom, she stopped, and the Hatter looked down at his cup.","syllables":21,"stress":"101001001001001011001","words":[["When","1"],["she","0"],["came","1"],["to","0"],["the","0"],["name","1"],["at","0"],["the","0"],["bottom","10"],["she","0"],["stopped","1"],["and","0"],["the","0"],["Hatter","10"],["looked","1"],["down","1"],["at","0"],["his","0"],["cup","1"]],"twin":null,"sags":[],"terminal":"stressed","breaths":[10,2,9],"pileups":[{"left":"and","right":"the","consonants":3},{"left":"looked","right":"down","consonants":3}]}
]}
```

## Response

```
===CADENCE_LISTEN_V1===
{"version":1,"sections":[
{"kind":"verdict","text":"The rhythm makes Alice’s choice feel swift and its consequence slow. She opens the letter almost before the Hatter’s offer has died away. At the name, the pauses leave him time to answer her silence with his eyes.","sentences":["F1:S6","F1:S7","F1:S8"]},
{"kind":"movement","text":"The Rabbit and the Hatter trade gestures in matching time. At cramped script the consonants hold up the mouth, and we linger over the handwriting with Alice while the exchange waits.","sentences":["F1:S1","F1:S2","F1:S4"]},
{"kind":"weight","text":"The address to Alice falls away softly. The later name at the bottom brings her to a halt, giving the person inside the letter more weight than the person receiving it.","sentences":["F1:S5","F1:S8"]},
{"kind":"voice","text":"The pauses in the Hatter’s offer give each alternative room to sound plausible. Alice’s brief action in reply makes his permission sound like a formality.","sentences":["F1:S6","F1:S7"]},
{"kind":"experiment","text":"Leaning on her in the address would let Alice feel singled out immediately. A lighter reading leaves more surprise for the name at the bottom.","sentences":["F1:S5","F1:S8"]}
],"claims":[
{"sentences":["F1:S1","F1:S2"],"measure":"twin","who":"the Rabbit and the Hatter","moment":"The saucer goes down. The letter goes back.","stance":"serves","reading":"Matching stresses make each careful gesture sound like an answer to the other."},
{"sentences":["F1:S4"],"measure":"pileups","who":"Alice","moment":"Alice studies the handwriting.","stance":"serves","reading":"The mouth catches where cramped meets script, holding the eye on the marks before it reaches the cracked seal."},
{"sentences":["F1:S5"],"measure":"terminal","who":"Alice","moment":"The letter is meant for Alice.","stance":"works-against","reading":"The stress falls on addressed. The recipient passes quietly just when her identity might land as news.","suggestion":"The sentence could close on a stressed word identifying her.","line":"Her name was on the front."},
{"sentences":["F1:S6","F1:S7"],"measure":"syllables","who":"Alice","moment":"The Hatter offers a choice. Alice acts.","stance":"serves","reading":"His leisurely offer makes her brief answer sound already settled."},
{"sentences":["F1:S8"],"measure":"breaths","who":"Alice and the Hatter","moment":"Alice stops at the name.","stance":"serves","reading":"The pauses isolate she stopped. The Hatter fills the silence with a glance into his cup."}
]}
===END_CADENCE_LISTEN_V1===
```

The unknown stress in Quillaby’s does not affect the observation about
cramped script. The sentence *Nobody spoke.* is brief, but its silence
needs no separate finding here.

## A short selection

If the writer selects only the final sentence, that sentence becomes F1:S1.
The verdict can carry the whole observation.

```
===CADENCE_LISTEN_V1===
{"version":1,"sections":[
{"kind":"verdict","text":"The pauses hold ‘she stopped’ apart from the surrounding action. The longer stretch on the Hatter lets him answer her silence with his eyes.","sentences":["F1:S1"]}
],"claims":[]}
===END_CADENCE_LISTEN_V1===
```

With only *Nobody spoke.* selected, the silence has too little context for
that judgment. The response body is `{"version":1,"sections":[],"claims":[]}`.
