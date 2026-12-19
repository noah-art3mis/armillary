# A session a fact-checker can take over

Proposed acceptance criteria for Armillary

## Direct an investigation while it runs

One investigator follows leads across all claims in the pasted source without waiting for permission at each step. A finding in one thread can change what it checks in another.

Suppose the investigator is checking whether the airport closed and whether passengers were stranded. A fact-checker selects the closure bulletin and asks it to focus on cargo flights. The investigator follows that instruction while leaving the passenger question open. If the fact-checker stops the cargo inquiry, its history stays visible and the investigator can keep checking the passenger claim. Any verdict it proposes remains advisory.

## Follow the investigation in the margin

A chat beside the graph shows the investigation as it unfolds. Each tool run posts a short note built from its inputs and result, plus the action's purpose if the agent passes one with the call. Explaining the step takes no separate model call.

For example, the agent asks whether cargo flights departed during a reported closure and the flight archive returns no records. The note reads "I checked the flight archive for cargo departures on 12 May. The archive has no records for that day. Whether cargo flights left is still open." An unavailable archive produces a different note.

Select a note to highlight its node. Select a node to read its exchange and reply. If the reviewer writes "Check the cargo operator's dispatch log", the instruction stays with that question even if they move elsewhere, and the next action links back to it. Opening a saved session restores the exchange and its links to the graph.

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
