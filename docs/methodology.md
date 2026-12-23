# How Armillary checks a claim

## What needs checking?

### Choosing what to check

You choose which claim to investigate.

- [Panchendrarajan & Zubiaga](https://www.zubiaga.org/publications/files/panchendrarajan2024nlp.pdf "Paper") A claim can be verifiable without being worth checking.
- [CheckThat! Task 1](https://checkthat.gitlab.io/clef2022/tasks/task1/definition/ "Benchmark") The 2022 task evaluates whether a claim is verifiable separately from whether it is worth checking.

### Matching repeated claims

Compare circulating versions of a claim to see what each adds or changes.

- [Jing Yang](https://ic.unicamp.br/evento/defesa-de-doutorado-de-jing-yang/ "Thesis") Jing Yang’s doctoral research at Unicamp examines what repeated versions of a post add or change.
- [CheckThat! Task 2](https://gitlab.com/checkthat_lab/clef2022-checkthat-lab/clef2022-checkthat-lab/-/tree/main/task2 "Benchmark") The 2022 task asks systems to rank previously checked claims by how useful they are for verifying a new one.
- [Claim matching](https://github.com/noah-art3mis/armillary/issues/45 "Planned feature") This planned module could use CheckThat! 2022 Task 2 as a benchmark.

### Keeping facts in context

Split a claim into questions while keeping the dates, places and qualifications that affect which evidence applies.

- [SAFE](https://arxiv.org/abs/2403.18802 "Paper") SAFE checks individual facts separately.
- [DnDScore](https://aclanthology.org/2025.emnlp-main.1205/ "Paper") A fact taken out of context can require different evidence.

## How does the investigator find evidence?

### Following a search trail

The investigation log records searches, opened results and changes of direction.

- [Aly & Vlachos](https://aclanthology.org/2022.emnlp-main.411/ "Paper") One document can guide the search for the next.

### Diversity of evidence

Several articles can repeat a single account.

- [InFact](https://aclanthology.org/2024.fever-1.12/ "Paper") InFact searches separately for each question.
- [CTU AIC](https://aclanthology.org/2025.fever-1.22/ "Paper") CTU AIC favours a varied set of passages.

### Challenging shared assumptions

A single Armillary run cannot test assumptions shared across independent attempts.

- [VeriHarness](https://github.com/google-research/veriharness "Project") VeriHarness challenges assumptions shared by independent attempts.

## Does the evidence support the finding?

### Matching evidence to claims

A quotation can appear in a source without answering the question.

- [Akhter et al.](https://arxiv.org/abs/2602.10380 "Paper") Akhter and colleagues examine the risk that evidence matched to part of a claim does not answer the question.
- [RefChecker](https://arxiv.org/abs/2405.14486 "Paper") RefChecker spells out the subject, relation and object being checked.

### Testing an inference

Does the conclusion follow from the cited passage?

- [XTE](https://arxiv.org/abs/2009.12431 "Paper") Silva, Freitas and Handschuh study explainable text entailment by asking whether a proposed conclusion follows from a text.

### Chains of reasoning

Inspect how each finding relates to the claim and to the earlier findings it depends on.

- [Entailment trees](https://aclanthology.org/2021.emnlp-main.585/ "Paper") Each inference connects a conclusion to the premises it depends on.

### Explanations and uncertainty

Armillary keeps cited passages accessible from the report.

- [Warren et al. (2026)](https://www.copenlu.com/publication/2026_facct_warren/ "Study") Written explanations can make non-expert readers less likely to consult the evidence.
- [Sun, Warren et al.](https://aclanthology.org/2026.acl-long.2110/ "Paper") This work informs how Armillary’s report explains what remains uncertain and why.

## How can we evaluate a check?

### Open questions

A question left open can change the verdict.

- [AVeriTeC](https://papers.nips.cc/paper_files/paper/2023/hash/cd86a30526cd1aff61d6f89f107634e4-Abstract-Datasets_and_Benchmarks.html "Benchmark") AVeriTeC pairs real claims with questions, sourced answers and a justification for each verdict.

### Comparing against a reference

Compare the questions and evidence even when two verdicts agree.

- [AVeriTeC development set](https://huggingface.co/chenxwh/AVeriTeC/blob/main/data/dev.json "Dataset") When the annotated development set is loaded, the hosted app withholds the reference answers and verdict from the investigator until a matching check finishes.

## How can you review a check?

### Reviewing a verdict

Follow each finding back to its cited evidence and check which questions remain open.

- [Warren et al. (2025)](https://www.copenlu.com/publication/2025_chi_warren/ "Study") Professional fact-checkers needed to trace cited evidence and see what an automated check left unresolved.

### Tools and memory

The model chooses what to investigate next. The harness logs searches and reads, checks quotations against saved sources and requires citations for each finding.
