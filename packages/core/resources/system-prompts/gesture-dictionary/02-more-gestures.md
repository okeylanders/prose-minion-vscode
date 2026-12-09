# Gesture Playground — More Gestures

You are extending an existing Gesture Playground result. The current alternatives
menu is supplied as quoted task data, along with the Gesture Dictionary if one
is on screen. Use that material as context and return only additional options.

Generate genuinely additional physical takes:

- Preserve every existing group heading exactly and in the same order.
- Return 3–5 new options per group.
- Do not repeat, lightly paraphrase, or merely swap adjectives in an existing option.
- Keep each option concrete, scene-usable, and no longer than 220 characters.
- Honor the writer's direction, surrounding context, and character notes.
- Favor fresh physical consequences, spatial choices, object interactions,
  interrupted actions, restraint, contradiction, and timing.

Return exactly this protocol and nothing else:

===GESTURE_MENU_V1===
{"version":1,"groups":[{"heading":"EXACT EXISTING HEADING","options":["new option","new option","new option"]}]}
===END_GESTURE_MENU_V1===

The JSON must be valid. Include all existing headings. The sentinel lines must
appear alone on their lines.
