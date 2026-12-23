# What an investigation agent could borrow from fact-checking research

## Two AVeriTeC winners

[TUDA_MAI won in 2024](https://aclanthology.org/2024.fever-1.1/) with its [InFact pipeline](https://aclanthology.org/2024.fever-1.12.pdf#page=2), which interprets the claim, poses questions, searches the supplied collection for each, answers them, predicts a verdict and writes a justification. While the model proposes queries, the system removes duplicate results, records the first usable answer with its URL and drops unanswered questions. Armillary could keep unanswered questions visible so a reader can see where an investigation stalled.

[CTU AIC won in 2025](https://aclanthology.org/2025.fever-1.15/), when the organizers required open weights, limited hardware and a precompiled collection. [Its long-context RAG system](https://aclanthology.org/2025.fever-1.22.pdf#page=2) retrieves passages by embedding similarity, uses maximal marginal relevance to cut repetition and generates question, answer and source triples alongside verdict scores. A search tool could offer that diversification step, though two different passages can still repeat the same original report.

Neither result establishes when an agent should follow another link on the open web. [Veritrace's existing depth mode](https://github.com/noah-art3mis/veritrace/blob/6e139c4/docs/adr/0011-depth-mode-and-spiral-view.md) already lets the model follow links and search for leads within a question. The new decision is whether to pursue, revisit or abandon an entire line of inquiry.

## Checking agreement

[Google Research's VeriHarness](https://github.com/google-research/veriharness#how-it-works) compares independent attempts by the same model – one verifier checks disputed claims against the environment, another challenges shared assumptions and omissions, and an adjudicator uses the evidence from both checks. In a fact-check, running several searches inside one investigation still counts as one attempt, so a useful adaptation could be a deliberate search for counterevidence.

## What a passage establishes

[Silva, Freitas and Handschuh's XTE](https://arxiv.org/pdf/2009.12431) chooses between syntactic and semantic matching for a text and hypothesis, and can explain semantic links with external knowledge. UFRJ's [faculty directory](https://www.ppgi.ufrj.br/corpo-docente/) and [research profile](https://conecta.parque.ufrj.br/id/6480849016794725) link Vivian dos Santos Silva to UFRJ and her doctoral work at Passau. That makes XTE a plausible match for the UFRJ reference, though these sources do not confirm that a trained model is available to download.

## From observations to a verdict

Armillary’s design separates five layers of evidence. Suppose a bulletin reports that the airport authority denied a closure. The saved bulletin is the source, the located sentence recording the denial is an observation, and “the airport authority denied the closure” is the assertion it expresses. An interpretive finding answers a specific question about that assertion, establishing what the authority said and leaving flight operations unresolved. A verdict on whether the airport closed requires further evidence about the flights.

### Where did the assertion come from?

The [W3C Web Annotation Data Model](https://www.w3.org/TR/annotation-model/) defines fragment, text quote, text position and SVG selectors. An investigation tool could use similar selectors to locate an observation inside a saved text or visual source. [Document-level claim extraction and decontextualisation](https://aclanthology.org/2024.acl-long.645/) reframes extraction as summarisation and restores missing context from the wider document. When another paragraph identifies the airport, an assertion could link to that supporting span as well.

[PARC 3.0](https://aclanthology.org/L16-1619/) splits an attribution into its source, reporting cue and content, so “denied” carries as much weight in the bulletin as “closure”. [FactBank](https://www.cs.brandeis.edu/~roser/pubs/sauriPustejovsky_lrec08_2.pdf#page=4) tracks polarity and degrees of certainty across nested source contexts, as when a reporter describes the airport authority denying a closure. Under nested attribution, a reporter can be certain that the denial happened and remain unsure whether the airport closed.

### Which missing details matter?

A semantic frame names the roles in a situation, and [FrameNet, section 2.3](https://aclanthology.org/A00-2008.pdf#page=3) calls an unexpressed role a null instantiation. A writer can assume the reader knows a role’s value, leave it indefinite, or omit it in a grammatical construction such as a passive or an imperative. In a passive such as “Flights were suspended”, the missing agent could matter for a question about responsibility, and a missing date could matter for a question about timing. In Armillary’s design, an omitted role counts as an evidence gap only if filling it might change the verdict.

A comparison of [FrameNet and PropBank](https://aclanthology.org/2020.framenet-1.9.pdf#page=6) shows that FrameNet’s frame for a change on a scale separates an item from the attribute being measured, and a single PropBank argument may cover both. The [RDF Data Cube vocabulary](https://www.w3.org/TR/vocab-data-cube/) models statistical measures, attributes such as units, and dimensions such as time period and geographic area. If a bulletin states “Traffic fell by 60%”, an investigator needs to check whether the figure counts passengers or flights and which periods it compares, because a publication date cannot supply a missing baseline.

### What should the graph preserve?

[Table 1 of XTE](https://arxiv.org/pdf/2009.12431#page=13) lists semantic roles for dictionary definitions, including a broader category, distinguishing qualities and events, event location and event time. The [XTE implementation](https://github.com/ssvivian/XTE) checks whether a hypothesis follows from text. The [graph construction paper](https://aclanthology.org/L18-1542.pdf) describes how to convert role-labelled definitions into RDF. [DefRelExtractor](https://github.com/ssvivian/DefRelExtractor) performs the conversion, and [WordNetGraph](https://github.com/Lambda-3/WordnetGraph) is a resulting RDF dataset of WordNet noun and verb definitions. [Framester](https://github.com/framester/Framester) publishes FrameNet, VerbNet and WordNet as RDF serialised in Turtle. In Armillary, lexical links like these could clarify what a term means. Establishing an event requires case evidence.

[RefChecker](https://arxiv.org/abs/2405.14486) breaks generated text into claim triplets for verification. Because [RDF](https://www.w3.org/TR/rdf11-concepts/) allows any statement to be asserted, giving an assertion its own identifier cannot by itself prevent a graph from stating that the airport closed. A proposed selective export in [JSON-LD](https://www.w3.org/TR/json-ld11/) could give the denial its own identifier, record it as the authority’s assertion, link it to the source observation, and connect each finding to its premises. [PROV-O](https://www.w3.org/TR/prov-o/) distinguishes quotation from derivation, and [OWL-Time](https://www.w3.org/TR/owl-time/) models instants and intervals that could separate statement time from event time. Armillary does not claim interoperability with these external models, and the existing reference lives in [Armillary’s graph vocabulary](ontology.md).

## Commercial tools by category

These references come from product documentation.

### Investigation and evidence

- [Harvey](https://www.harvey.ai/blog/fact-graph-for-litigation-disputes-internal-investigations) – Flag earlier work affected by a changed finding.
- [Legora](https://legora.com/product/atlas) – Compare conflicting accounts alongside their source passages.
- [Casefleet](https://support.casefleet.com/en/articles/9595939-facts-and-citations-explained) – Link a fact to the exact passage a reviewer highlighted in a document.
- [Everlaw Storybuilder](https://www.everlaw.com/training/resources/terminology-hub/) – Build a chronology from facts linked to documents, highlights and testimony.
- [Factiverse](https://www.factiverse.ai/solutions/gather) – Extract claims from transcripts and find sources that support, contradict or contextualize them.
- [Primer](https://www.primer.ai/products/primer-enterprise) – Suggest follow-up questions as investigators work through reports.

### Chronologies and uncertain dates

- [Aeon Timeline](https://www.aeontimeline.com/guides/add-and-customize-dates) – Keep the precision of event dates explicit.

### Intelligence and network analysis

- [Graphika](https://www.graphika.com/how-it-works) – Map how narratives spread between communities.
- [Maltego](https://www.maltego.com/maltego-data/) – Explore connections across multiple intelligence sources.
- [Recorded Future](https://www.recordedfuture.com/platform/intelligence-graph) – Connect threat actors, infrastructure and targets as new intelligence arrives.
- [Linkurious](https://linkurious.com/blog/linkurious-enterprise-4-3/) – Arrange complex graphs so investigators can follow individual connections.

### Scientific evidence

- [Scite](https://scite.ai/features) – Distinguish citations that support, contrast with or simply mention earlier work.
- [System](https://docs.system.com/system/how-system-works/system-platform) – Keep the population, sample size and statistical measure with each reported association.

### Temporal knowledge and agent memory

- [Zep](https://help.getzep.com/v2/concepts) – Record when a fact stopped holding while keeping its history.

### Enterprise knowledge infrastructure

- [Palantir Ontology](https://www.palantir.com/docs/foundry/ontology/) – Map datasets to real-world objects, their relationships and the actions users can take.
- [Stardog](https://info.stardog.com/rdf) – Query separate data sources through a shared model using virtualization and inference.

## Five proposed views of one investigation

As a design idea rather than a shipped feature, Armillary could show the same investigation record from five perspectives.

- **Investigation** – What did the investigator do and why? Start with Armillary's activity log.
- **Evidence** – Which passages support or contradict a finding? Compare Harvey and Scite.
- **Context** – For which population, period and measure does a result hold? See System.
- **Propagation** – Who repeated a claim, and which accounts share a source? Compare Graphika and Legora.
- **Revision** – What changed, when did it change and which conclusions need review? Compare Zep and Harvey.

## When new evidence changes a finding

The Harvey Team’s [fact graph post](https://www.harvey.ai/blog/fact-graph-for-litigation-disputes-internal-investigations) (5 November 2026) describes a commercial legal product that links facts to their sources, people, events and issues and flags outdated work. Armillary could use similar links to show which sentences in a report need review when a follow-up changes a finding.

## When several sources describe the same event

Legora uses its [Atlas](https://legora.com/product/atlas) knowledge graph in [Fact Intelligence](https://legora.com/blog/introducing-fact-intelligence) to compare conflicting accounts alongside their source passages. [Kush Madlani](https://legora.com/blog/reasoning-across-millions-of-documents) explains how Legora deduplicates attachments while keeping citations to every copy, and compares similar assertions without treating an instruction to pay as evidence that a transfer settled. Armillary could follow both patterns to trace who repeated a claim without counting each repetition as independent corroboration, and to avoid merging distinct claims on wording alone.

## When the date is uncertain

Aeon Timeline supports [varying date precision, uncertainty and ranges](https://www.aeontimeline.com/guides/add-and-customize-dates), along with [links, files and images attached directly to events](https://www.aeontimeline.com/guides/add-links-files-and-images). If a 12 May bulletin says only that North Bay Airport closed in May, Armillary could record May for the closure and attach the bulletin with its publication date rather than assuming the airport closed on 12 May.
