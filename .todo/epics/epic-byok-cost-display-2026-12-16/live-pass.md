# Extension Development Host · B · BYOK costs

Okey, with your Anthropic and OpenAI keys connected in OpenRouter. Record the build, result and any failure beside each step.

- [ ] Run a Workshop reply on an Anthropic model whose OpenRouter provider is Anthropic. Its usage line reads "$… · your Anthropic key", never $0.00. Focus it: the table's cost cell names the key, and the sentence under the table reads "$…, billed to your Anthropic key".
- [ ] Do the same on an OpenAI model ("your OpenAI key").
- [ ] Pick a model OpenRouter serves from its own capacity (for example Claude Sonnet 4.5, served by Bedrock on your account). Its cost reads as OpenRouter's, a plain figure.
- [ ] In a reply with a capability call on another provider, the line reads "… · your keys + OpenRouter" or names one key, and the table shows who paid for each call.
- [ ] In the sidebar, expand the OpenRouter pill: "Last request in this window $…, billed to your … key". In a Workshop tab, focus the composer footer's OpenRouter balance: the same words.
- [ ] Run Proofread and Craft Flags on a short Alice-style file. Each notification ends "…, billed to your … key".
- [ ] Run an Assistant tool. Check its saved report's cost line in the sidebar list and on the Reports tab.
- [ ] Reopen a session saved before this build. Older replies keep their old cost words, with no error. Save it again and reopen it.
- [ ] With the 1-hour cache set (General settings), make a cache write. The cost still reads as reported, since OpenRouter reports BYOK charges with the call.
- [ ] Compare a turn's figure with OpenRouter's activity page and the provider's console.
- [ ] On the Mac live pass (with #498's items 9–10): check at least one of the batch receipt, the Draft Edit card, a saved-report row or a Lightbox board row on a BYOK call. Each should name your key, not $0.00. The release reviewer asked for this, since these four were covered by tests only (#510).
