# A session a fact-checker can take over

Proposed acceptance criteria for Armillary

## Set up local access

The fact-checker chooses OpenRouter or ChatGPT. The local server reads API keys from environment variables, which a local `.env` file can supply. The browser has no API key form. OpenRouter uses its API key and ChatGPT uses official OAuth sign-in. Both options require a separate Exa key for web searches.

Armillary selects the investigator model, visual interpreter, search provider, document reader and investigation method. The first version has no advanced settings or named configurations. The fact-checker can still set a spending budget and redirect an investigation as it runs.

## Submit material for checking

In the first local web version, a fact-checker can submit text, URLs, images and documents such as PDFs, separately or together. Audio and video are outside this first version.

Suppose the fact-checker submits a screenshot saying the airport closed and a PDF of the airport bulletin, then asks whether the bulletin supports the post. The investigator identifies what the screenshot claims and checks it against the relevant passage in the bulletin. The reader can open either original and see which item each statement came from.

## Show the initial interpretation

The investigator shows what it understood, which question it will pursue first and why. It starts work without waiting for approval. The fact-checker can edit the scope at any point and see which findings a correction affects.

If an ambiguity would materially change the investigation, ask a focused question before pursuing the affected lead. For example, if the screenshot could refer to either of two airports, ask which airport the sender meant. The investigator can still read the bulletin to establish which airport it covers.

## Consult an earlier case

Each investigation starts with the submitted material and its own history. If a question makes an earlier case relevant, the investigator can search saved investigations, inspect a finding or reopen an archived document. The log explains why the investigator consulted the case and links to the material it used. The investigator reassesses that evidence for the current claim. An earlier verdict never carries over automatically.

## Direct an investigation while it runs

One investigator follows leads across the claims under investigation without waiting for permission at each step. A finding in one thread can change what it checks in another.

The same investigator can run independent tools in parallel without delegating to other agents. For example, it can request the closure bulletin and the flight log together. Each result stays attached to the question that prompted it, whichever arrives first. The investigator explains how the results fit together in one conversation.

Suppose the investigator is checking whether the airport closed and whether passengers were stranded. A fact-checker selects the closure bulletin and asks it to focus on cargo flights. The investigator follows that instruction while leaving the passenger question open. If the fact-checker stops the cargo inquiry, its history stays visible and the investigator can keep checking the passenger claim. Any verdict it proposes remains advisory.

The investigator responds to what the fact-checker means in the context of the selected item. Its reply makes the effect of the message clear.

- “I meant 13 May” immediately changes the working date and flags findings that depended on 12 May. The original submission stays visible.
- “Did any cargo flights land?” opens a new line of inquiry if the investigation has yet to address it.
- “The dispatch log might help” adds a lead without interrupting the current task.
- “Check the dispatch log first” moves that lead to the front.
- “Stop checking cargo flights” ends work on that thread alone.
- “Why are you checking cargo flights?” gets an explanation from the saved record. If the record cannot answer the question, the investigator says what is missing and waits for a request before starting additional research on it.

## Follow the investigation in the margin

A chat beside the graph shows the investigation as it unfolds. Each tool run posts a short note built from its inputs and result, plus the action's purpose if the agent passes one with the call. Explaining the step takes no separate model call.

For example, the agent asks whether cargo flights departed during a reported closure and the flight archive returns no records. The note reads "I checked the flight archive for cargo departures on 12 May. The archive has no records for that day. Whether cargo flights left is still open." An unavailable archive produces a different note.

Select a note to highlight its node. Select a node to read its exchange and reply. If the reviewer writes "Check the cargo operator's dispatch log", the instruction stays with that question even if they move elsewhere, and the next action links back to it. Opening a saved session restores the exchange and its links to the graph.

## Follow a lead

A reader arriving mid-investigation should be able to tell what the investigator is checking, why it matters and what remains open. Give each node a name that makes sense on its own. Use that name in the log and on the graph so people can follow the link without memorising a number or hovering over it.

For example, under “Did cargo flights land overnight?”, the investigator writes “The closure notice exempts cargo flights. I’m checking the arrivals log to see whether any landed.” The reader can open “Airport closure notice” to inspect the exemption. If the arrivals archive is unavailable, say so and leave the question open.

Show what the investigator could try next separately from what it has done. A reader can choose “Check the cargo operator’s dispatch log” and see which question that would help answer. Following a lead should leave the other possibilities available.

Keep the question, findings, corrections and important gaps visible in the conversation. Selecting a named source reveals the passage and its context. Expanding the activity reveals the individual queries, results, failures and times. The reader can inspect the full history without interrupting the investigation.

## Expand a branch

The graph opens with the claims, questions, key sources, findings and unresolved gaps. A reader can see that the airport allowed cargo flights and that whether any landed remains unknown.

Expand “Did cargo flights land overnight?” to see the searches, alternative interpretations and leads the investigator set aside. The failed attempt to open the arrivals archive appears with its reason. Leads the investigator could still pursue are separate from work already attempted. Collapsing the branch hides those details while keeping the unanswered question visible. Neither action starts a search.

## A search anyone can retrace

Select an airport bulletin. Its inspector shows the exact passage, publisher, publication date when known, link and retrieval time. The graph highlights its immediate connections without moving the viewport. Focus isolates that neighborhood and restores the previous view on exit. New results appear beside their parent while other branches stay in place.

Enter “Look for cargo departures during the reported closure.” That instruction stays attached to the bulletin even if the reviewer selects another node before the search finishes. The session shows the instruction, who gave it, what the agent tried and what happened. Any node accepts instructions the same way, including a failed search or an earlier conclusion.

The agent works only through the supplied tools and cannot run arbitrary scripts. When it needs a capability it lacks, it records the gap and can ask for help. [FIRE](https://aclanthology.org/2025.findings-naacl.158/) alternates retrieval and verification, and [Zhang and colleagues](https://aclanthology.org/2023.findings-emnlp.422/) study how verifier feedback can guide retrieval – here, the test for any next action is whether it could resolve a specific gap.

## What a tool records

- **Open a thread.** Name the question and link the claim or discovery that prompted it.
- **Search.** Record the actual query and the documents returned, keeping an empty response distinct from an unavailable service.
- **Read.** Save the document identity, version and exact passage location. Reuse a document reached by different routes while preserving both paths.
- **Assess.** Record which passage bears on which claim, who made the assessment and whether the passage supports, contradicts or merely gives context. Keep the speaker’s position separate from what the passage establishes.
- **Connect premises.** Show which premises must hold together for a conclusion to follow, keeping any missing premise visible. A later correction flags dependent conclusions for review.
- **Set aside or reopen a thread.** Record the reason and any unanswered question. A stop instruction affects only the selected thread while unrelated work continues.
- **Request review or propose a verdict.** Identify the remaining disagreement or the evidence behind a recommendation. Allowing the agent to withhold a verdict follows [selective prediction](https://aclanthology.org/2021.acl-long.84/).

## What survives a reload

Each saved action carries an ID, actor, time, target, inputs, result and links to the changes it produced, and a correction points back to the earlier assessment. The graph and human-readable history share the same records, so reopening a session reconstructs both without another model call or search. Retrying delivery of the same result cannot create a duplicate, and interrupted work stays visibly unfinished.

## Provenance and evidence

A reviewer can distinguish a source quotation, a tool observation, an agent assessment and a human correction. A search hit creates only a discovery link, whereas adding a support or contradiction link requires an explicit assessment. A repeated newswire story still has a single origin. In a test case with a correct verdict and a missing premise, the missing evidence must remain detectable – [Ev²R](https://aclanthology.org/2026.tacl-1.25/) offers a way to evaluate evidence coverage alongside the verdict.

## Open the passage behind a search result

Every search result shows its original URL. When a tool finds a relevant passage, the link opens the publisher's page with that passage highlighted, using exact document text and enough surrounding words to distinguish repeated passages. A search snippet or model paraphrase cannot stand in for a verified quotation.

[Browser text fragments](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment/Text_fragments) depend on the page and browser, and can fail if the publisher changes the text or disables highlighting. Each result with a passage also links to the saved copy in the investigation, showing the quotation highlighted in context alongside its original URL and retrieval time. That copy is labeled so a reviewer can tell it apart from the live page. When the agent retrieves only a URL, the result shows the link and marks the passage as unavailable.

## Jump from the conversation to the graph

A chip is a short, clickable label for an item on the graph. Notes and reports place chips beside the statements they support. Selecting the “Flight archive” chip highlights its node and opens the result in the inspector. The fact-checker can return to the same place in the conversation.

## Leave and resume

Leaving the investigation saves the session and pauses the investigator. No further searches or model calls start while it is paused. Reopening the session restores the graph, notes, instructions and unfinished work. Reading a saved session does not restart the investigator – the fact-checker chooses Resume to continue.

## Decide whether to keep looking

The investigator weighs the quality of the evidence, unresolved questions and contradictions against what another action could establish and what it would cost. When it stops, it explains why, identifies any remaining gaps and says which lead could change the assessment. The fact-checker can pursue that lead from the saved investigation without repeating completed work.

For example, several articles repeat the same airport bulletin. Reading another copy is unlikely to settle whether a cargo flight landed. The investigator can stop with that question open and explain how the operator’s dispatch log could help.

The fact-checker can see spending as the investigation progresses and set a budget. If the budget prevents further work, say so explicitly. Running out of funds changes what the investigator can do, never what the evidence supports.

## End with a short fact-check

The conversation ends with a short report. It leads with the claim and proposed verdict, then explains the decisive evidence and any uncertainty that could change the conclusion. The search history stays in the margin. A reader can follow chips to check individual statements, and the fact-checker makes the final call.

In the fictional airport case, the report could read like this.

> **Did the airport close on 12 May?**
>
> **Unconfirmed.** The airport authority denied the closure. The flight archive has no records for that day, so we couldn’t establish which flights actually departed.

“Airport authority” and “Flight archive” link to the bulletin and the lookup result. The opening summaries in Full Fact’s [Kabul plane check](https://fullfact.org/online/afghanistan-kabul-plane-inflatable/) and [United Airlines check](https://fullfact.org/online/united-airlines-hydraulic-leak/) show the editorial format.

## Recognize the objects on the graph

Polaris is the default theme, with cyan accents. Antares uses amber. The fact-checker can switch between the Original and Horizon logos in either theme.

In the schematic views, each object type has a distinct shape – a diamond for a claim, a circle for a search, a page with a clipped corner for a bulletin and a wide rectangle for a flight log. Selecting an object may change its fill, while its silhouette, text label and meaning stay the same.
