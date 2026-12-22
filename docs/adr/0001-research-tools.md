# Armillary runs searches and retrieves sources

Armillary gives every model the same tools to search the web and read sources. Running them in Armillary lets us trace any quotation back to the retrieved passage and compare models without switching search providers. A search result is a lead until the investigator checks the source.

## Checking a source

The investigator uses Exa to find leads. Before citing a source, Armillary retrieves its text directly and checks the quoted passage against it. If direct retrieval fails, Armillary can fall back to Exa’s copy, recording which copy it read.

## Preserving sources locally

For each document the investigator opens, Armillary keeps the original file when available, the extracted text, the URL and the retrieval time. If only Exa’s copy is available, Armillary identifies it as such. A fact-checker can revisit the passage offline and repeat the extraction from a saved original even if the publisher changes or removes the document.

This decision covers local investigations only. Sharing and hosted retention remain separate decisions.
