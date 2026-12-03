# Worked example

The passage below is made up for this example. It borrows only the names of
Lewis Carroll's characters.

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
{"version":1,"claims":[
{"sentences":["F1:S1","F1:S2"],"measure":"twin","moment":"The Rabbit sets the saucer down, and the Hatter answers by pushing the letter back across the table.","who":"the Rabbit and the Hatter","stance":"serves","reading":"The second sentence repeats the first beat for beat, so the two gestures read as a move and its reply, each as careful as the other.","suggestion":null,"line":null},
{"sentences":["F1:S4"],"measure":"pileups","moment":"Alice studies the handwriting on the envelope before she takes in anything else.","who":"Alice","stance":"serves","reading":"The consonants crowd where cramped meets script, and the mouth slows there as her eye slows on the tight hand.","suggestion":null,"line":null},
{"sentences":["F1:S5"],"measure":"terminal","moment":"Alice learns the letter is meant for her, the fact the scene turns on.","who":"Alice","stance":"works-against","reading":"The sentence starts on a run of weak beats and falls away after its only stress, so the news arrives quietly and the word that names her passes without weight.","suggestion":"The sentence could close on a stressed word that says whose letter it is.","line":"Her name was on the front."},
{"sentences":["F1:S6","F1:S7"],"measure":"syllables","moment":"The Hatter lays out the choice at his leisure, and Alice makes it at once.","who":"Alice","stance":"serves","reading":"His offer takes its time across its pauses, and her answer is over almost as it starts, which makes the choice sound already made.","suggestion":null,"line":null},
{"sentences":["F1:S8"],"measure":"breaths","moment":"Alice reaches the name at the bottom of the letter and stops. The Hatter looks down.","who":"Alice and the Hatter","stance":"serves","reading":"The pauses isolate she stopped between the sweep down the page and the turn toward the Hatter. His glance into his cup fills the space her silence leaves.","suggestion":null,"line":null}
],"sections":[
{"kind":"verdict","text":"The Rabbit and the Hatter begin by keeping time with each other. Alice breaks their measured exchange by opening the letter almost at once. By the time she stops at the name, the Hatter takes his cue from her. The change of pace puts her in charge of the silence.","claims":[1,4,5]},
{"kind":"movement","text":"Alice spends longer with the handwriting on the envelope than with the decision to open it. The hesitation we might expect at the seal comes later, between reaching the name and seeing the Hatter lower his eyes.","claims":[2,4,5]},
{"kind":"weight","text":"The addressee slips by softly. The name inside gets time to register in the silence that follows, moving the emphasis from who received the letter to whose name has stopped her.","claims":[3,5]},
{"kind":"voice","text":"The Hatter gives each alternative room to sound equally possible. Alice answers with her hands so quickly that his speech sounds like a formality.","claims":[4]},
{"kind":"experiment","text":"A reading that leans on her would make being singled out the first shock. With her passing lightly, the surprise can gather around the name at the bottom.","claims":[3,5]}
]}
===END_CADENCE_LISTEN_V1===
```

Other measured features can pass without a claim. The third sentence is short and ends on a stress,
and it is simply a silence being reported. The fourth sentence has several
marked runs of weak beats, and they pass under small linking words while
Alice's eye travels, which is what a long look sounds like; a sag that does
nothing to the scene is not a finding. The table marks consonants meeting
at pushed and the, and at wax and had, and neither slows a reader. The
fourth sentence also holds a name whose stress is not known, so no claim
leans on how that name is said.

## A short selection

If the writer selects only the last sentence, it becomes F1:S1 in that
request. Its internal pause still has an effect. The earlier exchange is
outside the selection. A local reading can stand on its own.

```
===CADENCE_LISTEN_V1===
{"version":1,"claims":[{"sentences":["F1:S1"],"measure":"breaths","moment":"The reader of the letter stops at the name. The Hatter looks down.","who":"the reader of the letter and the Hatter","stance":"serves","reading":"The pauses isolate she stopped. The glance into the cup takes longer to say, leaving the Hatter in view after she goes still.","suggestion":null,"line":null}],"sections":[{"kind":"verdict","text":"The rhythm gives the Hatter time to answer a silence with his eyes. The name itself stays private while his response is there to be seen.","claims":[1]}]}
===END_CADENCE_LISTEN_V1===
```

A selection containing only the sentence *Nobody spoke.* gives little
evidence of what the silence does. The reply in the same frame is
`{"version":1,"claims":[],"sections":[]}`.
