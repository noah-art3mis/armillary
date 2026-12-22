# Store investigation history and original files separately

A reader should be able to open the exact image or document behind a finding after a move from local disk to hosted storage. The investigator uses two ports. The investigation store saves and loads the history, including references to files. The object store writes and reads bytes by stable key. The first adapters use SQLite and the local filesystem. An S3-compatible adapter can later implement the same object store operations without changing how the investigator refers to a source.

## What a reference preserves

Keep the identity of the submission separate from the identity of the file. Two people can submit the same photograph with different captions. Each appearance keeps its own context even if the bytes are identical. Keep the object key, digest, media type and byte length with the file record. A local path or temporary download URL belongs to the adapter.

Save the original before recording it as available. If a write fails, show that the file could not be saved. If a later read fails, keep the investigation history and report the missing original. Reopening an investigation must never silently substitute a newer document from the web.

## How to check an adapter

Save the same screenshot twice with different captions. Reopen each submission and check that its caption and observations point to the correct original. Move the objects to another adapter under the same keys and repeat the read without rewriting the investigation. Verify that reopening makes no model or research calls.
