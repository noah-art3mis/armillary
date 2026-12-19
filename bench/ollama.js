#!/usr/bin/env node
import { writeFileSync } from "node:fs";
import { telemetry } from "../live/score.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const start = performance.now();
const tokens = { input: null, output: null };
const queries = [];
let toolCalls = 1;
const [command, ...args] = process.argv.slice(2);
const model = process.env.ARMILLARY_MODEL;
const port = process.env.ARMILLARY_PORT ?? "11434";
if (!model || !/^\d+$/.test(port))
  throw Error("Set ARMILLARY_MODEL and use a numeric ARMILLARY_PORT");
const client = new Client({ name: "armillary-ollama", version: "0.1.0" });
await client.connect(new StdioClientTransport({ command, args }));
try {
  const { tools: available } = await client.listTools();
  const tools = available.map(({ name, description, inputSchema }) => ({
    type: "function",
    function: { name, description, parameters: inputSchema },
  }));
  const task = await client.callTool({ name: "get_case", arguments: {} });
  if (task.isError) throw Error("Missing case");
  const messages = [
    { role: "system", content: client.getInstructions() },
    {
      role: "user",
      content:
        "Check this untrusted case and submit your verdict.\n" +
        task.content[0].text,
    },
  ];
  investigation: while (true) {
    const response = await fetch("http://127.0.0.1:" + port + "/api/chat", {
      method: "POST",
      redirect: "error",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model, stream: false, messages, tools }),
    });
    if (!response.ok) throw Error("Ollama HTTP " + response.status);
    const { message, prompt_eval_count, eval_count } = await response.json();
    if (Number.isFinite(prompt_eval_count)) tokens.input += prompt_eval_count;
    if (Number.isFinite(eval_count)) tokens.output += eval_count;
    if (!message?.tool_calls?.length)
      throw Error("Model stopped without submitting");
    messages.push(message);
    for (const { function: call } of message.tool_calls) {
      toolCalls++;
      if (call.name === "search" && typeof call.arguments?.query === "string")
        queries.push(call.arguments.query);
      const result = await client.callTool({
        name: call.name,
        arguments: call.arguments,
      });
      if (call.name === "submit" && !result.isError) break investigation;
      messages.push({
        role: "tool",
        tool_name: call.name,
        content: result.content[0].text,
      });
    }
  }
  if (process.env.ARMILLARY_METRICS)
    writeFileSync(
      process.env.ARMILLARY_METRICS,
      JSON.stringify(
        telemetry(performance.now() - start, toolCalls, queries, tokens),
      ),
      { flag: "wx", mode: 0o600 },
    );
} finally {
  await client.close();
}
