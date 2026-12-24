import type { Action, Submission } from "../application/session.ts";
import type { Investigation } from "./workspace.ts";
import type { Summary, Configuration } from "./home.ts";
import type { Translate } from "./panel-search.ts";
import { decode } from "../projections/stream.ts";
const messages: Record<string, string> = {
  internal: "Investigation interrupted. Resume to try again.",
  save_failed: "Couldn't save the last update. Reload to see what was saved.",
  provider_auth: "Reconnect OpenRouter, then resume.",
  provider_credit: "Check your OpenRouter credits, then resume.",
  provider_access: "Check your OpenRouter model access, then resume.",
  rate_limited: "The provider is busy. Wait a moment, then resume.",
  provider_unavailable: "The provider is unavailable. Try resuming later.",
};
export function failureText(
  failure: { code: string; recovery?: string },
  t: Translate,
) {
  const code =
    failure.recovery === "wait" && failure.code !== "rate_limited"
      ? "provider_unavailable"
      : failure.code;
  return t(Object.hasOwn(messages, code) ? messages[code] : messages.internal);
}
export const caseUrl = (id: string) =>
  `/api/cases/${encodeURIComponent(id)}` as const;
export function transport(t: Translate, request = globalThis.fetch) {
  let connection: EventSource | null = null;
  let sessionMarker: string | null = null;
  function api(url: "/api/email", body: { email: string }): Promise<void>;
  function api(url: "/api/sign-in", body: { token: string }): Promise<void>;
  function api(
    url: "/api/sign-out",
    body: Record<string, never>,
  ): Promise<void>;
  function api(url: "/api/config"): Promise<Configuration>;
  function api(
    url: "/api/keys",
    body: { provider: string; key: string | null },
    method: "POST",
    signal?: AbortSignal,
  ): Promise<void>;
  function api(url: "/api/cases/export"): Promise<Blob>;
  function api(url: "/api/cases"): Promise<Summary[]>;
  function api(url: "/api/cases", body: Submission): Promise<Investigation>;
  function api(
    url: ReturnType<typeof caseUrl>,
    body?: Action,
  ): Promise<Investigation>;
  function api(
    url: ReturnType<typeof caseUrl>,
    body: undefined,
    method: "DELETE",
  ): Promise<void>;
  function api<T>(url: string): Promise<T>;
  function api<T>(
    url: string,
    body: undefined,
    method: "GET",
    signal: AbortSignal,
  ): Promise<T>;

  async function api(
    url: string,
    body?: unknown,
    method = body ? "POST" : "GET",
    signal?: AbortSignal,
  ) {
    let response;
    try {
      response = await request(url, {
        signal,
        method,
        headers: {
          "Content-Type": "application/json",
          ...(sessionMarker ? { "X-Armillary-Session": sessionMarker } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw Error(t("Check your connection and try again."));
    }
    if (response.status === 403 && sessionMarker) {
      location.replace("/");
      throw Error("Access denied.");
    }
    if (response.ok && url === "/api/cases/export") return response.blob();
    let data;
    try {
      data = response.status === 204 ? null : await response.json();
    } catch {
      throw Object.assign(
        Error(t("Couldn't read the server's response. Try again.")),
        { status: response.status },
      );
    }
    if (!response.ok)
      throw Object.assign(
        Error(
          [t(data?.error ?? response.statusText), data?.incidentId]
            .filter(Boolean)
            .join(" · "),
        ),
        {
          code: data?.code,
          status: response.status,
        },
      );
    // Sign-in precedes configuration and sign-out reloads the document.
    // Once bound, a tab must keep its original session across late responses.
    if (url === "/api/config")
      sessionMarker ??= response.headers.get("X-Armillary-Session");
    return data;
  }

  function disconnect() {
    connection?.close();
    connection = null;
  }

  function watch(
    data: { id: string; start?: string },
    update: (state: Investigation) => void,
    lost: () => void,
  ) {
    if (connection) return;
    const ticket = data.start ? "?start=" + encodeURIComponent(data.start) : "";
    const stream = (connection = new EventSource(
      caseUrl(data.id) + "/events" + ticket,
    ));
    const readFrame = decode();
    function fail() {
      if (stream !== connection) return;
      disconnect();
      lost();
    }
    stream.onmessage = (e) => {
      if (stream !== connection) return;
      let state;
      try {
        state = readFrame(e.data);
      } catch {
        return fail();
      }
      update(state as Investigation);
    };
    stream.onerror = fail;
  }
  return { api, watch, disconnect };
}
