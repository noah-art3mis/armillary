# How Armillary checks a claim

You can follow a verdict back through the findings to the passages they cite, and see which questions the investigator left open. In [interviews with professional fact-checkers](https://www.copenlu.com/publication/2025_chi_warren/), Warren and colleagues identified both as requirements for reviewing automated checks.

The investigator is a language model that decides what to investigate next. The **harness** is the software that gives it tools and memory. It saves the case history, logs searches and document reads as they happen, checks quotations against saved sources and requires each finding to cite a passage or an earlier finding.

## What needs checking?

You choose the claim. [Panchendrarajan and Zubiaga](https://www.zubiaga.org/publications/files/panchendrarajan2024nlp.pdf) distinguish between identifying a verifiable claim and deciding whether it is worth checking. [CheckThat! 2022 Task 1](https://checkthat.gitlab.io/clef2022/tasks/task1/definition/) evaluates them separately.

When similar posts circulate, [Jing Yang’s doctoral research at Unicamp](https://ic.unicamp.br/evento/defesa-de-doutorado-de-jing-yang/) suggests asking what each version adds or changes. [CheckThat! 2022 Task 2](https://gitlab.com/checkthat_lab/clef2022-checkthat-lab/clef2022-checkthat-lab/-/tree/main/task2) asks systems to rank previously checked claims by how useful they are for verifying a new one. It could serve as a benchmark for Armillary’s [planned claim-matching module](https://github.com/noah-art3mis/armillary/issues/45).

The investigator can split a claim into questions while keeping the original wording in view. [SAFE](https://arxiv.org/abs/2403.18802) explores checking individual facts, and [DnDScore](https://aclanthology.org/2025.emnlp-main.1205/) shows why each needs context. A date, place or qualification can change which evidence applies.

## How does the investigator find evidence?

The investigation log shows what the model searched for, which results it opened and where the search changed direction. One document can guide the search for the next, a strategy studied by [Aly and Vlachos](https://aclanthology.org/2022.emnlp-main.411/).

Systems built for the AVeriTeC benchmark illustrate different search choices. [InFact](https://aclanthology.org/2024.fever-1.12/) searches separately for each question, while [CTU AIC](https://aclanthology.org/2025.fever-1.22/) favours a varied set of passages. Several articles can repeat a single account.

[VeriHarness](https://github.com/google-research/veriharness) challenges assumptions shared by independent attempts, a check a single Armillary run cannot provide.

## Does the evidence support the finding?

The harness checks that a quotation appears in a saved source. You can still ask whether it answers the question. [Akhter and colleagues](https://arxiv.org/abs/2602.10380) examine this risk when matching evidence to parts of a claim. [RefChecker](https://arxiv.org/abs/2405.14486) makes the subject, relation and object explicit.

Silva, Freitas and Handschuh’s [XTE (Explainable Text Entailment)](https://arxiv.org/abs/2009.12431) asks whether the proposed conclusion follows from the text.

Armillary records how each finding relates to the claim. When a finding depends on other findings, you can inspect each link, an idea drawn from [entailment trees](https://aclanthology.org/2021.emnlp-main.585/).

In [a later study with non-experts](https://www.copenlu.com/publication/2026_facct_warren/), Warren and colleagues found that written explanations can make readers less likely to consult the evidence. Armillary keeps the cited passages accessible from the report. Work by [Sun, Warren and colleagues](https://aclanthology.org/2026.acl-long.2110/) informs how the report explains what remains uncertain and why.

## How can we evaluate a check?

Armillary records open questions in a structure informed by [AVeriTeC](https://papers.nips.cc/paper_files/paper/2023/hash/cd86a30526cd1aff61d6f89f107634e4-Abstract-Datasets_and_Benchmarks.html), which pairs real claims with questions, sourced answers and a justification for the verdict.

When the hosted app has the [annotated development set](https://huggingface.co/chenxwh/AVeriTeC/blob/main/data/dev.json), it withholds the reference answers and verdict from the investigator. After a matching check finishes, a comparison section in the report lets you review the questions, evidence and conclusions against the reference. Even if the verdicts agree, did the investigator miss a question that could change the result?
