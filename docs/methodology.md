# How Armillary checks a claim

In [interviews with professional fact-checkers](https://www.copenlu.com/publication/2025_chi_warren/), Warren and colleagues found that reviewers wanted to retrace a check, inspect the evidence behind each decision and see where information was missing. That is why Armillary links each finding to specific passages and keeps open questions visible alongside the verdict.

## What a passage establishes

In his [Independence Day address on 1 October 2020](https://statehouse.gov.ng/independence-day-address-by-president-muhammadu-buhari/), Nigeria’s president Muhammadu Buhari reported a “60 per cent drop in government revenue”. The speech establishes who made the claim and when. It does not say which revenues he meant or which periods he was comparing.

[Africa Check](https://africacheck.org/fact-checks/reports/nigerias-population-economy-and-history-fact-checking-buharis-independence-day) reported that Nigeria had cut its 2020 oil and gas revenue target from ₦7.67 trillion to ₦3.03 trillion, about 60%. That percentage describes a revision to a forecast for one source of income. It tells us little about how much revenue the government actually collected. Africa Check rated the claim unproven.

## What AVeriTeC adds

[AVeriTeC](https://papers.nips.cc/paper_files/paper/2023/hash/cd86a30526cd1aff61d6f89f107634e4-Abstract-Datasets_and_Benchmarks.html) pairs real claims with questions, answers, sources and a verdict justification. The first question for [development item 233](https://huggingface.co/chenxwh/AVeriTeC/blob/main/data/dev.json) asks which country the claim concerns. Identifying Nigeria resolves that question. It leaves open whether Buhari meant all revenue before distribution or only the share the federal government kept.

The AVeriTeC reference label is **Not Enough Evidence**. The comparison periods are missing and the available figures may cover only part of government income. In the hosted version, when the annotated dataset is available, Armillary withholds the reference answers and verdict from the investigator. Once the matching check is complete, readers can compare its report with the reference and see which questions each investigation answered.

## Which claim does the evidence address?

“Revenue fell” loses the country, the amount and the distinction between a forecast and receipts. [SAFE](https://arxiv.org/abs/2403.18802) breaks long answers into individually checkable facts. [DnDScore](https://aclanthology.org/2025.emnlp-main.1205/) asks how to preserve the context each fact needs, and [Akhter and colleagues](https://arxiv.org/abs/2602.10380) show how a check can go wrong when a passage is paired with the wrong part of a claim.

[RefChecker](https://arxiv.org/abs/2405.14486) represents claims as triples linking a subject, a relation and an object. Armillary records how a finding bears on the claim.

Silva, Freitas and Handschuh’s [XTE (Explainable Text Entailment)](https://arxiv.org/abs/2009.12431) asks whether a conclusion follows from a text. Here the budget figures support a finding about the target. A finding about actual receipts would need a record of collections. Work on [entailment trees](https://aclanthology.org/2021.emnlp-main.585/) informs how Armillary links several findings to a further conclusion so readers can inspect each step.

## Where to look next

The speech gives a reason to look for budget records, and the revised target gives a reason to look for actual receipts. That progression echoes [Aly and Vlachos](https://aclanthology.org/2022.emnlp-main.411/), who study how one document can guide retrieval of the next. Two AVeriTeC systems illustrate different search choices. [InFact](https://aclanthology.org/2024.fever-1.12/) searches for each question separately and [CTU AIC](https://aclanthology.org/2025.fever-1.22/) favours varied passages to avoid repetition.

[VeriHarness](https://github.com/google-research/veriharness) compares independent attempts and challenges assumptions they share. A single Armillary investigation lacks that independence. Still, the same scepticism applies when checking whether every source citing a 60% figure is simply repeating the same budget revision.

## What the harness records

A harness is the software that gives a language model tools and memory. Armillary’s live investigator chooses what to look into next. Its harness saves the case history, logs searches and document reads as they happen, checks quoted passages against saved sources and requires each finding to cite a passage or an earlier finding.

## Which claims deserve a check?

[Jing Yang’s doctoral research at Unicamp](https://ic.unicamp.br/evento/defesa-de-doutorado-de-jing-yang/) explores how to group similar messages and use questions to locate disagreements. [Panchendrarajan and Zubiaga](https://www.zubiaga.org/publications/files/panchendrarajan2024nlp.pdf) distinguish whether a claim can be checked from whether it merits attention. Those are useful editorial questions when several posts repeat one figure. A new post may supply the missing dates, or simply repeat the same wording.

## Why the report stays tied to sources

In [a later study with non-experts](https://www.copenlu.com/publication/2026_facct_warren/), Warren and colleagues found that participants consulted the evidence less often when they saw a written explanation. To counter that, Armillary keeps the supporting passages directly accessible from the report so readers can judge whether the conclusion follows.

[Sun, Warren and colleagues](https://aclanthology.org/2026.acl-long.2110/) examine how to explain the source of uncertainty, which shapes how Armillary states what is still missing. Here, naming the missing comparison period tells a reader why the evidence falls short and what to look for next.
