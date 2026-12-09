/* Made-up, Alice-style Mermaid diagrams for the slice 2 harness and export page. */
const DIAGRAMS = {
  flowchart: `flowchart LR
  A[Alice finds the key] --> B{Does she open the door?}
  B -- yes --> C[The garden]
  B -- no --> D[She waits for the Rabbit]
  D --> B`,
  sequence: `sequenceDiagram
  participant Alice
  participant Rabbit
  Alice->>Rabbit: Where are you going?
  Rabbit-->>Alice: I'm late!
  Alice->>Rabbit: Late for what?`,
  timeline: `timeline
  title The first five chapters
  Chapter 1 : The riverbank
  Chapter 2 : The pool of tears
  Chapter 3 : The caucus race
  Chapter 4 : The Rabbit's house
  Chapter 5 : The caterpillar`,
  mindmap: `mindmap
  root((Alice))
    Wants
      To get home
      To grow the right size
    Fears
      Being late
      The Queen`,
  quadrant: `quadrantChart
  title Scenes by tension and length
  x-axis Short --> Long
  y-axis Calm --> Tense
  quadrant-1 Trim
  quadrant-2 Keep
  quadrant-3 Cut
  quadrant-4 Expand
  The dock: [0.3, 0.9]
  The tea party: [0.8, 0.4]`,
  state: `stateDiagram-v2
  [*] --> Curious
  Curious --> Lost: falls down the hole
  Lost --> Brave: finds the key
  Brave --> [*]`,
  journey: `journey
  title Alice's afternoon
  section The garden
    Find the door: 3: Alice
    Shrink: 2: Alice
  section The tea party
    Meet the Hatter: 4: Alice, Hatter`
};
const UNSUPPORTED = `pie title Time spent
  "Talking" : 60
  "Growing" : 40`;
const BROKEN = `flowchart LR
  A[unclosed --> `;
module.exports = { DIAGRAMS, UNSUPPORTED, BROKEN };
