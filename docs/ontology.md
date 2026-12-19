# What could a link mean in Armillary?

The airport post links to an article, the article attributes the closure claim to a passenger, and the bulletin reports a denial. Which of those connections tells us whether the airport closed?

## What XTE explains

[Silva, Freitas and Handschuh’s 2020 XTE preprint](https://arxiv.org/pdf/2009.12431#page=12) tests whether a hypothesis follows from a text. It uses tree edit distance for syntactic variation and searches dictionary definitions for semantic connections. In its RDF graph, an entity links to its broader category – the supertype – which links to other parts of the definition, such as a distinguishing quality or an event’s location. A path explains how two expressions relate. It cannot establish that a flight departed.

The authors’ [Java implementation](https://github.com/ssvivian/XTE) includes a WordNet graph and cites their earlier 2019 paper. Their [graph construction paper](https://aclanthology.org/L18-1542.pdf) links to [DefRelExtractor](https://github.com/ssvivian/DefRelExtractor) and [WordNetGraph](https://github.com/Lambda-3/WordnetGraph), whose RDF example uses `has_supertype` and `has_origin_loc`. Here `has_origin_loc` describes a location in a definition and says nothing about where a rumour began.

## What other vocabularies cover

[Schema.org Claim](https://schema.org/Claim) uses `appearance` for a work containing a claim and `firstAppearance` for the first known occurrence. [W3C PROV-O](https://www.w3.org/TR/prov-o/#wasQuotedFrom) distinguishes quotation from general derivation and records which activities used or generated an entity.

[Micropublications](https://link.springer.com/article/10.1186/2041-1480-5-28) models support for and challenges to scientific claims. The [Argument Interchange Format](https://cs.uns.edu.ar/~grs/Publications/2006-Chesnevaretal-KER.pdf#page=5) gives an inference or conflict its own node, so a reader can examine the reasoning separately from the statements.

## One possible reading of the airport graph

- **Attribution.** Follow the post’s link to the article and the article’s attribution to the passenger message, reserving “quotes” for verified reuse of the wording. The message is the earliest mention found, and its source remains unknown.
- **Discovery.** Connect the search to the bulletin and the flight archive, keeping that empty archive lookup visible because it leaves departures unresolved.
- **Assessment.** Connect the bulletin passage to the statement that the authority issued a denial, and treat the passage as context for the closure claim itself. A reviewer could inspect who made each assessment and why.
- **Inference.** If a departure record turned up, a reviewer could check it alongside the airport identifier and disputed hours in a single inference. A scheduled flight alone would leave the actual departure unverified.

Whether these distinctions live in the inspector or appear as separate nodes and edges remains open.
