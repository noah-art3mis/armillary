# Research tasks for automated fact-checking

A newspaper reports that the police received no complaints of fraud. Ten sites repeat the article. Someone posts “There was no fraud.” What did the police say? Where did the stronger claim come from? What actually happened?

These questions lead to different research tasks. Use the English search terms below to find papers across **automated fact-checking**, **computational journalism**, **computational social science** and **computational argumentation**. Some entries name a prediction task. Others name a field studying how people investigate. This is a reading guide, not a feature list.

See the [glossary](../GLOSSARY.md) for Armillary’s terms, the [methodology](methodology.md) for how to assess evidence and the [research notes](research.md) for work an investigator could borrow.

## 1. Identify the claim

| Search term                  | Investigation question                                                       |
| ---                          | ---                                                                          |
| Claim detection              | Which sentences make checkable assertions?                                   |
| Check-worthiness estimation  | Which claims merit attention? The fact-checker chooses what to investigate.  |
| Claim extraction             | What exact words express the claim, and where do they appear?                |
| Claim decomposition          | Which parts of a statement could have different answers?                     |
| Claim decontextualization    | What names, dates or context does a claim need to stand alone?               |
| Claim normalization          | How do we express variants consistently without losing their qualifications? |
| Claim matching               | Do two appearances express the same proposition?                             |
| Semantic role labeling (SRL) | Who did what to whom, when and where?                                        |
| Frame semantic parsing       | What situation does the statement describe, and which roles does it involve? |
| Event extraction             | Which events and participants does the account describe?                     |

Keep “no complaints” and “no fraud” separate even when they refer to the same incident. [Document-level claim extraction and decontextualisation](https://aclanthology.org/2024.acl-long.645/) studies how to restore context from the surrounding document. Keep the original wording alongside any rewrite.

## 2. Find evidence

| Search term                             | Investigation question                                             |
| ---                                     | ---                                                                |
| Evidence retrieval                      | Which sources could answer a question?                             |
| Evidence selection                      | Which passages in those sources bear on the claim?                 |
| Question generation                     | What do we need to establish before reaching a verdict?            |
| Query reformulation                     | What other search terms could uncover missing evidence?            |
| Multi-hop question answering            | How do answers from different documents fit together?              |
| Open-domain question answering          | Where can we find an answer across a broad collection?             |
| Previously fact-checked claim retrieval | Has a fact-checker already assessed this claim or a close variant? |
| Evidence sufficiency prediction         | Does the available material settle this question?                  |
| Active information seeking              | Which observation should we seek next?                             |

Searching the department’s monthly complaint register is one way to pursue “Did the police receive complaints?”, and an empty search leaves the question open. [ClaimCheck](https://aclanthology.org/2025.knowledgenlp-1.26/) combines claim matching, questions, retrieval and verdict prediction.

## 3. Trace the rumour

| Search term                    | Investigation question                                             |
| ---                            | ---                                                                |
| Attribution extraction         | Who said what, and which words introduce the attribution?          |
| Quotation extraction           | Which words appear as a quotation?                                 |
| Quotation attribution          | Whose words does the article quote?                                |
| Information provenance         | Where did this information come from, and how did it change hands? |
| Source tracing                 | Which earlier publication did each account rely on?                |
| Rumour source detection        | Where might the rumour have started, given the observed spread?    |
| Information diffusion analysis | How did the claim travel through a network?                        |
| Text reuse detection           | Which passages were copied or closely paraphrased?                 |
| Source dependency detection    | Which apparent witnesses or outlets rely on a single account?      |
| Narrative tracking             | When did “no complaints” become “no fraud”?                        |

Ten copies of one article are still one account. The earliest copy we find may itself be a repost. [Shah and Zaman](https://dspace.mit.edu/entities/publication/bba610ff-1a85-4b0b-b848-8fb2c698eabd) study how to estimate a rumour’s source under a network model. Documenting who quoted whom requires evidence for each link. The origin can remain unknown even after the claim is settled.

Read the **propagation graph** as part of the investigation graph, separate from the investigator’s action history. An investigator may follow a link from a post back to a newspaper, while the claim itself travelled the other way. A hyperlink shows where to look, and similar wording flags passages to compare, yet even together they cannot establish borrowing or direction because both articles could share an earlier source. One article might repeat a police statement and independently interview a witness, so only the first passage depends on the police account.

## 4. Interpret what a source says

> A polícia informou que não recebeu denúncias de fraude.

An **observation** anchors this sentence to the article. An **assertion** records that the article reports the police as saying they received no complaints. A **finding** explains what that establishes for a particular question. The article documents only the attribution. Checking what the police actually said calls for the original statement, and checking what they received may require records. Even then, fraud could have occurred without anyone reporting it.

| Search term                      | Investigation question                                             |
| ---                              | ---                                                                |
| Natural language inference (NLI) | Does the passage support, contradict or leave the hypothesis open? |
| Textual entailment               | Does the proposed conclusion follow from the passage?              |
| Stance detection                 | Does a speaker endorse, dispute or question a claim?               |
| Factuality profiling             | With what certainty does each source present an event?             |
| Event factuality prediction      | Does the text present the event as having happened?                |
| Hedge detection                  | Which words limit certainty or scope?                              |
| Contradiction detection          | Can two assertions both hold under the same conditions?            |
| Temporal reasoning               | Do the dates and reporting periods line up?                        |
| Numerical reasoning              | Do the totals, rates and denominators support the comparison?      |
| Causal relation extraction       | Which events does the source describe as causes or effects?        |

## 5. Weigh competing explanations

| Search term                      | Investigation question                                           |
| ---                              | ---                                                              |
| Argument mining                  | What premises and conclusions does the argument contain?         |
| Argument relation identification | Which premises support or attack which conclusions?              |
| Argument quality assessment      | How strong is the reasoning?                                     |
| Evidence aggregation             | What do the findings establish together?                         |
| Source credibility assessment    | How reliable is this source on this question?                    |
| Belief revision                  | Which assessments change when new evidence arrives?              |
| Defeasible reasoning             | What exception or new fact would overturn this inference?        |
| Abductive reasoning              | What plausible explanations could account for the observations?  |
| Truth discovery                  | Which reported values are likely accurate when sources disagree? |
| Uncertainty quantification       | How much uncertainty remains, and how can we express it?         |

[Truth discovery and copying detection](https://www.vldb.org/pvldb/vol2/vldb09-335.pdf) studies how copying affects estimates of source reliability and the values inferred from conflicting reports. For Armillary, the practical question is which findings would survive if every copy of the original article disappeared.

## 6. Verify and explain

| Search term                           | Investigation question                                             |
| ---                                   | ---                                                                |
| Claim verification                    | How does the evidence bear on the precise claim?                   |
| Veracity prediction                   | Which verdict label fits the available evidence?                   |
| Rumour verification                   | What can we establish about a circulating account?                 |
| Explainable fact-checking             | Can a reader inspect the grounds for the verdict?                  |
| Evidence-based explanation generation | How do we explain the assessment from the findings?                |
| Faithfulness evaluation               | Does the explanation preserve the evidence and its qualifications? |
| Citation verification                 | Does each cited passage support the sentence attached to it?       |
| Multimodal fact-checking              | How do images, video, audio and text bear on the same claim?       |

A report could establish that the department received no complaints in a given month and still leave the fraud allegation unresolved. Inspect the scope of the verdict as carefully as its label.

## 7. Decide how to investigate

[Pirolli and Card on sensemaking](https://www.researchgate.net/publication/215439203_The_sensemaking_process_and_leverage_points_for_analyst_technology_as_identified_through_cognitive_task_analysis) connect searching for information with organising evidence and revising hypotheses. The terms below cover both the investigator and the interface.

| Search term                         | Investigation question                                                         |
| ---                                 | ---                                                                            |
| Investigative information retrieval | How can a search support a continuing line of inquiry?                         |
| Interactive information retrieval   | How should feedback on results change the next search?                         |
| Exploratory search                  | How do people search while still defining the problem?                         |
| Mixed-initiative systems            | When should the investigator or the fact-checker take the lead?                |
| Human-in-the-loop fact-checking     | Where can a reviewer correct a claim, challenge an inference or redirect work? |
| Agentic information seeking         | How does an agent choose and follow leads across searches?                     |
| Automated scientific discovery      | How might a system generate explanations and design tests?                     |
| Hypothesis generation and testing   | Which observation would distinguish competing explanations?                    |
| Epistemic planning                  | Which action could resolve a gap in what we know?                              |
| Argument visualization              | How can a reader inspect a disputed inference?                                 |
| Sensemaking                         | How do analysts organise evidence and revisit earlier interpretations?         |
| Visual analytics                    | How can interaction reveal dependencies, conflicts or gaps?                    |

Ending a thread records why work stopped, and the claim can remain unresolved. For more on that distinction, search **computational epistemology** and **intelligence analysis**.

### Which distinctions should the investigator work with?

A **domain-driven design** exercise might ask a fact-checker to walk through the first time “no complaints” became “no fraud” and identify which words changed their judgement. A semantic frame for attribution makes the speaker, reporting verb and content explicit. An ontology can separate a publication from the assertions it carries and specify which assertion draws on which earlier account. [Jonice Oliveira’s projects](https://pesc.coppe.ufrj.br/~jonice/projects.htm) point to a further question for **collaborative ontology engineering**. How can investigators agree on these distinctions and revise them when a case exposes an exception?

Two papers co-authored by Jonice Oliveira suggest experiments for the fraud case.

- **[Ontology alignment](https://doi.org/10.4018/jitwe.2010070103)**. Suppose a police register counts signed complaints and a hotline counts anonymous tips. If both datasets label the column “complaints”, would an investigator notice that they follow different inclusion rules?
- **[Case-based reasoning](https://www.joniceoliveira.net/journal-publications)**. Bomfim, Oliveira and de Souza studied how to reuse educational processes. Could a previous investigation suggest which register to request, leaving the new claim to stand on its own evidence?

[Neuro-symbolic AI](https://arxiv.org/abs/2012.05876) combines learned interpretations with explicit rules. [Logic-LM](https://arxiv.org/abs/2305.12295) uses a language model to translate a problem for a symbolic solver, and [DeepProbLog](https://proceedings.neurips.cc/paper/2018/file/dc5d637ed5e62c36ecb73b654b05ba2a-Paper.pdf) incorporates neural predictions into probabilistic logic programs.

As a proposed experiment, Armillary could let a model suggest which passages depend on earlier accounts, then apply rules over those links to flag reports that share a source. A reviewer could challenge any link, and the absence of a link would leave independence undecided.

Does giving the investigator these distinctions help without prescribing the order of searches? One test would compare a [Freehand](https://arxiv.org/abs/2612.02442) approach with one that supplies the relations and a third that also checks them, holding the model, source material and budget fixed. It would measure how often each setup treats copies as independent evidence or overlooks an independent interview in a copied story.

## What the benchmarks measure

| Dataset or shared task                                                            | What to look for                                                                            |
| ---                                                                               | ---                                                                                         |
| [FEVER](https://fever.ai/dataset/fever.html)                                      | Retrieving Wikipedia sentences and judging support, refutation or insufficient information. |
| [FEVEROUS](https://fever.ai/dataset/feverous.html)                                | Verifying claims with sentences and table cells.                                            |
| [AVeriTeC](https://fever.ai/dataset/averitec.html)                                | Connecting real claims to questions, web evidence, answers and justified verdicts.          |
| [SciFact](https://aclanthology.org/2020.emnlp-main.609/)                          | Checking scientific claims against abstracts and identifying evidence.                      |
| [CheckThat!](https://checkthat.gitlab.io/editions/)                               | Shared tasks on check-worthiness, extraction, normalization and retrieval across editions.  |
| [RumourEval](https://aclanthology.org/S19-2147/)                                  | Distinguishing a post’s stance from a rumour’s veracity.                                    |
| [FactBank](https://www.cs.brandeis.edu/~roser/pubs/sauriPustejovsky_lrec08_2.pdf) | How certain each source is that an event happened.                                          |
| [PARC 3.0](https://aclanthology.org/L16-1619/)                                    | Identifying the source, reporting cue and attributed content.                               |
| [MultiFC](https://aclanthology.org/D19-1475/)                                     | Real claims across subjects and fact-checking outlets.                                      |
| [EX-FEVER](https://aclanthology.org/2024.findings-acl.556/)                       | Explaining how evidence from multiple documents connects to a verdict.                      |

See [What an evidence trail can show](benchmarks.md) before using FEVER or AVeriTeC to evaluate an investigation. Reference verdicts and passages cannot tell us which lead to follow next or who first spread the claim.

## How the tasks transfer to precedent research

| Armillary            | Precedent research                                                     |
| ---                  | ---                                                                    |
| Claim extraction     | Decompose a legal argument into claims.                                |
| Rumour trail         | Trace decisions through a citation network.                            |
| Source retrieval     | Retrieve relevant precedents.                                          |
| Source attribution   | Distinguish a party’s argument from the court’s reasoning.             |
| Evidence passage     | Identify the passage that supports a legal proposition.                |
| Finding              | Explain how a proposed citation bears on the claim.                    |
| Conflicting evidence | Analyse competing precedents.                                          |
| Source credibility   | Examine a court’s authority and how later courts treated the decision. |
| Verdict              | Assess whether a citation supports using the proposition in a brief.   |
| Investigation        | Organise a dossier so a reviewer can inspect the reasoning.            |

The analogy has limits. Repeated news reports can mean that several outlets relied on one witness, whereas a court that follows an earlier decision can give that precedent additional legal weight. In both settings, the reader needs to know what the link means.
