# A session a fact-checker can take over

Proposed acceptance criteria for Armillary

## Set up local access

The fact-checker chooses a model on OpenRouter. Live investigations require OpenRouter for the AI model and Exa for web search. The local server verifies and saves each key. The browser only receives its status.

Armillary selects the investigator model, visual interpreter, search provider, document reader and investigation method. The first version has no advanced settings or named configurations. The fact-checker can still set a spending budget and redirect an investigation as it runs.

## Submit material for checking

In the first local web version, a fact-checker can submit text, URLs, images and documents such as PDFs, separately or together. Audio and video are outside this first version.

In the Springfield example, compare a post that shares an arrest video with the reporting that places it in Canton. A reader can open the post and the article separately and see which source each statement came from.

## Show the initial interpretation

The investigator shows what it understood, which question it will pursue first and why. It starts work without waiting for approval. The fact-checker can edit the scope at any point and see which findings a correction affects.

If an ambiguity would materially change the investigation, ask a focused question before pursuing the affected lead. If a post names Springfield without a state, ask which city the sender meant. The investigator can still check the location of the video.

## Consult an earlier case

Each investigation starts with the submitted material and its own history. If a question makes an earlier case relevant, the investigator can search saved investigations, inspect a finding or reopen an archived document. The log explains why the investigator consulted the case and links to the material it used. The investigator reassesses that evidence for the current claim. An earlier verdict never carries over automatically.

## Direct an investigation while it runs

One investigator follows leads across the claims under investigation without waiting for permission at each step. A finding in one thread can change what it checks in another.

The same investigator can request the debate transcript and the local reporting in parallel. Each result stays attached to its question, whichever arrives first. The investigator explains how the results fit together in one conversation.

A fact-checker can select the arrest video and ask the investigator to focus on its location. The question about reports to Springfield police stays open. Stopping the video inquiry preserves its history and lets the investigator continue checking the other question. Any verdict remains advisory.

The investigator responds to what the fact-checker means in the context of the selected item. Its reply makes the effect of the message clear.

- “I meant Canton” corrects the location and flags findings that depended on Springfield. The original submission stays visible.
- “Who first shared the footage?” opens a new line of inquiry if the investigator has yet to address it.
- “The debate transcript might help” adds a lead without interrupting the current task.
- “Check the debate transcript first” moves that lead to the front.
- “Stop checking the video” ends work on that thread alone.
- “Why are you checking the video?” gets an explanation from the saved record. If the record cannot answer the question, the investigator says what is missing and waits for a request before starting additional research.

## Follow the investigation in the margin

A chat beside the graph shows the investigation as it unfolds. Each tool run posts a short note built from its inputs and result, plus the action's purpose if the agent passes one with the call. Explaining the step takes no separate model call.

When a search for the earliest post returns no matches, the note identifies the archive and leaves authorship open. An unavailable archive produces a different note.

Select a note to highlight its node. Select a node to read its exchange and reply. If the reviewer writes “Find the earliest upload”, the instruction stays with that question even if they move elsewhere, and the next action links back to it. Opening a saved session restores the exchange and its links to the graph.

## Follow a lead

A reader arriving mid-investigation should be able to tell what the investigator is checking, why it matters and what remains open. Give each node a name that makes sense on its own. Use that name in the log and on the graph so people can follow the link without memorising a number or hovering over it.

Under “Where was the video filmed?”, the investigator can link to the PolitiFact article identifying Canton. If the original upload is unavailable, the investigator leaves its origin open.

Show what the investigator could try next separately from what it has done. A reader can choose “Find the earliest upload” and see which question that would help answer. Following a lead should leave the other possibilities available.

Keep the question, findings, corrections and important gaps visible in the conversation. Selecting a named source reveals the passage and its context. Expanding the activity reveals the individual queries, results, failures and times. The reader can inspect the full history without interrupting the investigation.

## Expand the investigation

The graph opens with the claims, questions, key sources, findings and unresolved gaps. Readers can see where the footage was recorded even if the first person to associate it with Springfield remains unknown.

Select “Expand all” to see the searches, alternative interpretations and leads the investigator set aside. The failed attempt to open an archived post appears with its reason. Leads the investigator could still pursue are separate from work already attempted. “Collapse all” hides those details while keeping the unanswered question visible. Neither action starts a search.

## A search anyone can retrace

Select the debate transcript. Its inspector shows the exact passage, publisher, publication date when known, link and retrieval time. The graph highlights its direct connections without moving the viewport. Focus isolates that neighborhood and restores the previous view on exit. New results appear beside their parent while other branches stay in place.

Enter “Look for an earlier upload of this video.” The instruction stays attached to the video even if the reviewer selects another node. The session shows who gave the instruction, what the agent tried and what happened. Any node accepts instructions, including a failed search or an earlier conclusion.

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

A chip is a short, clickable label for an item on the graph. Notes and reports place chips beside the statements they support. Selecting the “Debate transcript” chip highlights its node and opens the result in the inspector. The fact-checker can return to the same place in the conversation.

## Leave and resume

Leaving the investigation saves the session and pauses the investigator. No further searches or model calls start while it is paused. Reopening the session restores the graph, notes, instructions and unfinished work. Reading a saved session does not restart the investigator – the fact-checker chooses Resume to continue.

## Decide whether to keep looking

The investigator weighs the quality of the evidence, unresolved questions and contradictions against what another action could establish and what it would cost. When it stops, it explains why, identifies any remaining gaps and says which lead could change the assessment. The fact-checker can pursue that lead from the saved investigation without repeating completed work.

Several articles can repeat the same statement from Springfield police. Another copy is unlikely to establish who first published the rumour. The investigator can leave the question open and explain why the original post would help.

The fact-checker can see spending as the investigation progresses and set a budget. If the budget prevents further work, say so explicitly. Running out of funds changes what the investigator can do, never what the evidence supports.

## End with a short fact-check

The conversation ends with a short report. It leads with the claim and verdict, then explains the decisive evidence and any uncertainty that could change the conclusion. The search history stays in the margin. A reader can follow chips to check individual statements, and the fact-checker makes the final call.

In the Springfield case, a report on the video could open with this question.

> **Does the arrest video show an incident in Springfield?**
>
> **No.** [PolitiFact traced the footage to Canton, Ohio](https://politifact.com/factchecks/2024/sep/12/instagram-posts/arrest-of-a-canton-ohio-woman-unrelated-to-baseles/). Who first linked it to Springfield remains unclear.

The opening summaries in Full Fact’s [Kabul plane check](https://fullfact.org/online/afghanistan-kabul-plane-inflatable/) and [United Airlines check](https://fullfact.org/online/united-airlines-hydraulic-leak/) show the editorial format.

## Recognize the objects on the graph

Polaris is the default theme, with cyan accents. Antares uses amber. The fact-checker can switch between the Original and Horizon logos in either theme.

In the schematic views, each object type has a distinct shape – a diamond for a claim, a circle for a search, a page with a clipped corner for an article and a wide rectangle for a transcript. Selecting an object may change its fill, while its silhouette, text label and meaning stay the same.
