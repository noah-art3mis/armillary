# Hosted beta on Render

Use the [Blueprint](../render.yaml) to create a single Docker service. The local investigator still runs independently with `npm start`.

## Before opening access

1. Create a Blueprint from the reviewed branch. Supply `OPENROUTER_API_KEY`, `EXA_API_KEY`, `RESEND_API_KEY` and a verified sender in `RESEND_FROM` through Render. Use dedicated provider keys with spending controls. Keep the generated `ARMILLARY_SECRET` stable and back it up separately. Losing it makes saved keys unreadable.
2. Use the HTTPS origin in `RENDER_EXTERNAL_URL`. For a custom domain, set `ARMILLARY_ORIGIN` to its exact HTTPS origin and use that address throughout. Check that OpenRouter returns to `/auth/router` on that origin. Disable email link tracking so sign-in links go directly to Armillary.
3. Check `/healthz`, then run the fictional airport case. Verify that a second browser cannot see it. Test sign-in, sign-out and provider connections with test accounts before enabling paid checks. Manual deployments are enabled.
4. Monitor the 1 GB disk mounted at `/var/data`. Keep one instance and one process. Back up the disk and test restoring it together with the secret. Never put credentials, real cases or dataset files in the image.

## Accounts and data

Guests can start immediately. Sign in to use the same library and provider keys on other devices. Open the single-use email link in the requesting browser within 15 minutes. Armillary allows three sends per email address and ten per browser in an hour. Signing out returns to that browser’s separate guest library.

A secure cookie remembers access for 30 days of inactivity. Clearing it loses access to guest cases and keys. Expiry leaves data on disk. Delete cases and disconnect provider keys before leaving a shared browser. Disconnecting removes the saved copy. Revoke access with the provider as well. Armillary encrypts provider keys on the server. Anyone who controls the server and its secret can recover them. Case contents, uploaded files and account emails are stored on disk. Set a retention policy before public use.

## Who pays

OpenRouter and Exa can each use personal or guest credits. New investigations use connected personal keys unless you select guest credits. Saved cases retain their payment choices. If you disconnect a required key, reconnect before continuing. Armillary never silently switches a paid case to guest credits.

The Blueprint funds DeepSeek V4.1 Flash 1214 for guests. The defaults allow three distinct investigations per UTC day for each browser and each account, one at a time, $0.20 per investigation and $10 per UTC day across the service. These limits apply to guest-funded calls, including when only one provider uses guest credits. A fresh browser can obtain a fresh guest identity. The shared allowance still applies.

Armillary reserves funds before sending requests. It caps model routing at $0.15 per million input tokens and $0.60 per million output tokens, estimates input from request bytes and reduces output to fit the remaining balance. A missing receipt keeps the reservation. Actual charges can differ from estimates. Set provider-side limits as well. Requests including encoded uploads must fit in 16 MiB.

## Optional AVeriTeC comparison

Leave `AVERITEC_DIR` unset to disable the picker and comparison. For permitted noncommercial evaluation, place `averitec-dev.json` in a private directory on the disk and set `AVERITEC_DIR` to that directory. Restart the service. Pick a sample from the menu and finish the investigation. Open the report to compare the result with the reference verdict, justification and evidence. Editing the claim can prevent a match. See [AVeriTeC by Schlichtkrull et al.](https://fever.ai/dataset/averitec.html) for attribution and licensing.
