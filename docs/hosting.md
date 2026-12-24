# Hosted beta on Render

Use the [Blueprint](../render.yaml) to create a single Docker service. The local investigator still runs independently with `npm start`.

## Before opening access

1. Create a Blueprint from the reviewed branch in your personal Render workspace, and deploy manually. Set `ARMILLARY_OPENROUTER_API_KEY` and `ARMILLARY_EXA_API_KEY` to dedicated provider keys with billing and spending limits separate from other projects. Keep the generated `ARMILLARY_SECRET` stable and back it up separately – losing it makes saved keys unreadable.
2. Use the HTTPS origin from `RENDER_EXTERNAL_URL`, or set `ARMILLARY_ORIGIN` to the exact HTTPS origin of a custom domain.
3. Check `/healthz` and create the fictional airport case through the API (see `hosted/check.browser.js`). Verify that a second browser cannot see it. Compare the guest allowance in two browsers on one network and on a different network. Confirm that Render forwards the expected client address before opening public access. Test personal keys separately.
4. Run one process on the 1 GB disk at `/var/data` and monitor `storageLow` on `/healthz`. Below 100 MiB free, the service rejects new investigations, resumes and messages while still allowing reads, pauses, exports, deletions and writes from runs already in progress. Test database backup and recovery before relying on this disk for permanent storage.

## Guest access and optional accounts

The Blueprint starts in guest mode. **Saved investigations → Export all** downloads a ZIP of your library. Each folder contains a portable `case.json` and any original files. Unzip it and import `case.json` for read-only replay. Treat the files as private and open untrusted originals with care.

To enable email accounts, add both `RESEND_API_KEY` and a verified sender in `RESEND_FROM`. Disable link tracking. Open the single-use link in the requesting browser within 15 minutes. Armillary allows three sends per address and ten per browser in an hour. Signing out returns to the browser’s separate guest library.

A secure cookie remembers access for 30 days of inactivity. Clearing it loses access to guest cases and keys. At startup and on health checks, Armillary deletes expired guest libraries, original uploads and saved keys. Active sessions and account data are preserved. Delete cases and disconnect provider keys before leaving a shared browser. Disconnecting removes the saved copy. Revoke access with the provider as well. Armillary encrypts provider keys on the server. Anyone who controls the server and its secret can recover them. Case contents, uploaded files and account emails are stored on disk.

Armillary does not send deletion emails yet. Advance reminders for guests who opt in with a verified address are planned.

## Who pays

OpenRouter and Exa can each use personal or guest credits. Add your OpenRouter or Exa API key in Settings. New investigations use connected personal keys unless you select guest credits. Saved cases retain their payment choices. If you disconnect a required key, reconnect before continuing. Armillary never silently switches a paid case to guest credits.

The Blueprint funds DeepSeek V4.1 Flash 1214 for guests. The defaults allow three distinct investigations per UTC day for each browser, account and network address, one at a time, $0.20 per investigation and $2 per UTC day across the service. These limits apply to guest-funded calls, including when only one provider uses guest credits. People on shared Wi-Fi may share an allowance. Armillary records a keyed hash of the address that changes daily.

Armillary reserves funds before sending requests. It caps model routing at $0.15 per million input tokens and $0.60 per million output tokens, estimates input from request bytes and reduces output to fit the remaining balance. A missing receipt keeps the reservation. Actual charges can differ from estimates. Set provider-side limits as well. Requests including encoded uploads must fit in 16 MiB.

## Benchmark cases

Open **Advanced → Benchmark cases** to browse AVeriTeC, DRUID and MultiFC. The browser downloads the selected release directly from Hugging Face without credentials or a referrer, so Hugging Face sees the visitor's IP address. Searches and full references stay in the browser. Choosing **Use as example** fills a draft. Submitting it sends the claim, benchmark ID and any date to Armillary so the completed report can be compared with its reference. Editing the claim clears the benchmark link.

Armillary does not host copies of these datasets. The browser selects fields and normalises dates from [AVeriTeC](https://fever.ai/dataset/averitec.html) (Michael Schlichtkrull, Zhijiang Guo and Andreas Vlachos, [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/), for non-commercial evaluation) and groups [DRUID](https://huggingface.co/datasets/copenlu/druid) passages by claim (Hagström et al., MIT). [MultiFC](https://huggingface.co/datasets/pszemraj/multi_fc) lists no clear redistribution licence.
