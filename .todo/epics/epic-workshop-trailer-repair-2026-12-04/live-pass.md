# Live pass: Dropped Trailers, Repairs, and Opening a Saved Session

What Okey checks by hand in the Extension Development Host. Each slice adds its lines.

- [ ] (slice 1) A persona reply whose Passage Search names a group that doesn't exist shows the centered warning, in host words, with Dismiss.
- [ ] (slice 1) The warning's sentence reads as the design's, with Dismiss beside it; pressing Dismiss removes it and moves focus to the reply, and it stays gone after closing and reopening the session.
- [ ] (slice 1) A reply whose Passage Search tag is misspelled (`<passage-search>`) warns that the request couldn't be read, and the bubble shows no raw tag.
- [ ] (slice 1) A reply that mentions a tag-like word in its prose (`<passage-search>`) mid-sentence, with a real reaction after it, keeps the prose and the reaction.
- [ ] (slice 1) After you send another message, the warning reads "Jill was told with your next message."; with suggested file edits turned off, a dropped file edit says how to turn them on.
