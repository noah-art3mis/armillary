# How Armillary would work

Armillary is a separate project based on [Veritrace](https://github.com/noah-art3mis/veritrace). Where the current version follows a fixed sequence of steps, the investigation agent would adapt its search as evidence turns up, record every tool result in a shared graph, and let a fact-checker intervene from any node.

## Follow a claim back to the passage

Suppose an article says an airport closed overnight and links to a statement denying the closure. That link establishes only that the authority issued a denial. Whether the airport closed, when, and for which flights remain separate questions.

The agent would split the pasted Source into claims and link each one to its original wording, so selecting a claim shows where its dates, names and qualifications came from. [SAFE](https://arxiv.org/abs/2403.18802) breaks long answers into facts for web searches and [DnDScore](https://aclanthology.org/2025.emnlp-main.1205/) examines how to preserve context when checking them, though [Akhter and colleagues](https://arxiv.org/abs/2602.10380) found that the benefit of splitting claims depends on matching the right evidence to each part.

The decision to investigate a claim also needs a record. Whether a claim can be checked, whether it matters to a particular audience and what harm it might cause are separate editorial questions, reflecting the criteria [Panchendrarajan and Zubiaga](https://www.zubiaga.org/publications/files/panchendrarajan2024nlp.pdf) distinguish for identifying and prioritizing claims. A claim set aside during triage would remain available for review.

## Decide what to look for next

The agent could follow a link, change its search, revisit a question or leave it unresolved. If several articles quote the same denial, the graph would trace them back to the shared statement. The next useful lead might be a flight log for the hours in question. A failed search would leave the question open. It would give no evidence that flights stopped.

[AVeriTeC](https://papers.nips.cc/paper_files/paper/2023/hash/cd86a30526cd1aff61d6f89f107634e4-Abstract-Datasets_and_Benchmarks.html) connects claims to questions, answers and sources, and its winners illustrate different retrieval choices – [InFact](https://aclanthology.org/2024.fever-1.12/) searched separately for each question in 2024, while [CTU AIC](https://aclanthology.org/2025.fever-1.22/) diversified retrieved passages in 2025. [Aly and Vlachos](https://aclanthology.org/2022.emnlp-main.411/) also studied how one document can help retrieve the next. The agent would treat these as options and choose among them as the evidence changes.

Agreement can hide a shared mistake. [VeriHarness](https://github.com/google-research/veriharness) compares independent attempts and challenges assumptions they share. A single agent looking for evidence against its own conclusion borrows that check, though it lacks the independence of a separate investigation.

## Inspect a connection

Every tool result would update the graph – a search records the documents it found, opening a document records the passage, and an assessment names the exact claim that passage supports, contradicts or leaves unresolved. You could inspect and challenge any assessment, because a source can be quoted accurately and still be wrong.

Structured representations make those links easier to inspect. [RefChecker](https://arxiv.org/abs/2405.14486) represents claims as triples, [XTE](https://arxiv.org/abs/2009.12431) examines whether a hypothesis follows from a premise, and [entailment trees](https://aclanthology.org/2021.emnlp-main.585/) show how several premises can work together. For instance, a departure record and a timetable identifying the airport might establish that a flight left during the disputed period, whereas a scheduled departure alone cannot establish that it took off.

## Direct the investigation

Select any node and ask the agent to follow a lead, challenge a link or stop working on that question – for example, select the denial and ask “Check whether cargo flights continued while passenger flights stopped.” The saved session would keep that instruction beside the selected item, along with the searches it led to, the passages found and any revised assessments. Each action would use a named tool that writes its own record as it runs, so you could reopen the investigation without asking a model to reconstruct it.

The agent could propose a verdict, abstain or ask for help, and each unresolved question would show what is missing or which accounts conflict. The fact-checker would make the final call.

## How we would test it

[Warren and colleagues interviewed professional fact-checkers](https://www.copenlu.com/publication/2025_chi_warren/) about what they need to inspect, and in [a later experiment with non-experts](https://www.copenlu.com/publication/2026_facct_warren/#:~:text=participants%20consistently%20relied%20on%20evidence) found that participants consulted evidence less often when given written explanations. [Sun, Warren and colleagues](https://aclanthology.org/2026.acl-long.2110/) examine how to explain the source of uncertainty. Together, these studies motivate keeping passages and gaps within reach, though whether a graph helps professionals catch errors remains an open question.

We would compare adaptive search against the existing pipeline with the same resources, measuring evidence coverage, missed contradictions, unsupported verdicts and cost. Separately, reviewers would see the same passages and links with or without the graph to test whether they catch a misleading connection, correct it and explain what is missing. We would track mistakes and review time, including cases where a polished graph makes a bad inference look convincing.
