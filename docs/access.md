# How people use Armillary

Armillary is designed so anyone who receives a forwarded message can ask "Is this true?" and trace the answer back to its sources without managing an investigation ID, installing developer tools or choosing a model. Today you can run it locally or [open a saved report](https://simulacro.cv/armillary/). The chat integration is available for local testing.

## In a conversation

The intended starting point is a connected app inside ChatGPT or Claude. Paste a claim or a public link, or share an image and ask the chat host to identify the relevant words and describe what it sees. If a page contains several unrelated claims, the agent asks which one matters, and if it cannot read the source material it asks for the relevant excerpt.

The graph opens with the claim. As the agent investigates, you can follow references from one publication to another – with direct citations distinguished from searches prompted by a document – while the investigation log explains what the agent tried and what changed. When the check finishes, a short report opens unless you are already inspecting a source, and selecting a finding leads to the passage and its publisher. Where a claim began may remain unknown even when the verdict is clear.

The chat agent runs the research with its own tools and usage allowance while Armillary records the evidence. Even when a chat host cannot display the graph, the agent returns a sourced answer in chat.

## Support levels

| Priority | Who needs help                  | What they can do today                                          | What comes next                                                      |
| -------- | ------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------------------- |
| P0       | Someone checking a message      | Try the embedded viewer in a local test host.                   | Connect once in ChatGPT or Claude on the web and check from chat.    |
| P0       | Someone receiving a report      | Open a replay link or HTML file without an account or model.    | Verify the full journey from a shared message to the cited evidence. |
| P1       | Desktop, Cowork and phone users | Read a saved report in a browser.                               | Test each host separately for inline viewing and text fallback.      |
| P1       | Claude Code and Codex users     | [Set up once](setup.md) and use the skill in a new chat.        | Verify the browser handoff in more IDEs and desktop coding sessions. |
| P2       | Researchers and developers      | Use the runner, benchmark harness or [private server](http.md). | Keep the protocol, model settings and evidence assumptions explicit. |

## What works today

The local skill, browser viewer and portable replays are available from this checkout, and the embedded graph uses the same workbench. A local test host exercises the MCP Apps protocol with a fictional airport investigation using buttons that simulate agent activity, and a private HTTP adapter supports local tests across separate accounts.

A local server address only works on machines that can reach it. Treat downloaded replays as private – they contain searches, public notes, quotations and links, and anyone who receives a copy can read them.

## What is planned

This repository does not yet provide a hosted connector, a public app listing or a mobile share extension. Development starts with the shared viewer and chat integrations while keeping local setup available for people who need to control their own installation.

Once the basic route from message to evidence is validated, Armillary may expand to browser selection, the mobile share sheet, WhatsApp, Telegram and newsroom embeds. Each new channel will require an explicit decision about what gets sent and who can read it.
