# What could a link mean in Armillary?

The debate transcript records what the speaker said. Which connections tell us whether the allegation has any basis?

## What XTE explains

[Silva, Freitas and Handschuh’s 2020 XTE preprint](https://arxiv.org/pdf/2009.12431#page=12) tests whether a hypothesis follows from a text. It uses tree edit distance for syntactic variation and searches dictionary definitions for semantic connections. In its RDF graph, an entity links to its broader category – the supertype – which links to other parts of the definition, such as a distinguishing quality or an event’s location. A path explains how two expressions relate. It cannot establish that an incident occurred.

The authors’ [Java implementation](https://github.com/ssvivian/XTE) includes a WordNet graph and cites their earlier 2019 paper. Their [graph construction paper](https://aclanthology.org/L18-1542.pdf) links to [DefRelExtractor](https://github.com/ssvivian/DefRelExtractor) and [WordNetGraph](https://github.com/Lambda-3/WordnetGraph), whose RDF example uses `has_supertype` and `has_origin_loc`. Here `has_origin_loc` describes a location in a definition and says nothing about where a rumour began.

## What other vocabularies cover

[Schema.org Claim](https://schema.org/Claim) uses `appearance` for a work containing a claim and `firstAppearance` for the first known occurrence. [W3C PROV-O](https://www.w3.org/TR/prov-o/#wasQuotedFrom) distinguishes quotation from general derivation and records which activities used or generated an entity.

[Micropublications](https://link.springer.com/article/10.1186/2041-1480-5-28) models support for and challenges to scientific claims. The [Argument Interchange Format](https://cs.uns.edu.ar/~grs/Publications/2006-Chesnevaretal-KER.pdf#page=5) gives an inference or conflict its own node, so a reader can examine the reasoning separately from the statements.

## Inspect and export the graph

The browser and local exporter build the same kind of graph. Select a card and open Connections to see its sources, assessments and definitions. Choose Menu → Download graph to save the Springfield example as JSON-LD.

To export an investigation, save the JSON returned by `read_session` to a private file outside the repository and run `node export-graph.js < session.json > investigation.jsonld`. The export contains the source, passages and reasoning. Keep it private.

Schema.org links claims to the works where they appear. PROV-O records searches and the provenance of passages. Following AIF’s structure, each assessment connects a set of premises to one target. [Micropublications](https://github.com/timclark001/mp/blob/master/mp.owl) distinguishes support from challenges. Context and missing evidence stay separate. Armillary’s own properties retain the event identifiers, workflow and assessment details.

The Springfield example uses handwritten definitions with WordNetGraph’s semantic roles. No model infers meanings or decides whether an event happened. Saved sessions only include the relationships recorded during the investigation.
