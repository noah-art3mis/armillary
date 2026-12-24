import { decode } from "../projections/stream.ts";
const messages = {
  internal: "Investigation interrupted. Resume to try again.",
  save_failed: "Couldn't save the last update. Reload to see what was saved.",
  provider_auth: "Reconnect OpenRouter, then resume.",
  provider_credit: "Check your OpenRouter credits, then resume.",
  provider_access: "Check your OpenRouter model access, then resume.",
  rate_limited: "The provider is busy. Wait a moment, then resume.",
  provider_unavailable: "The provider is unavailable. Try resuming later.",
};
export function failureText(failure, t) {
  const code =
    failure.recovery === "wait" && failure.code !== "rate_limited"
      ? "provider_unavailable"
      : failure.code;
  return t(Object.hasOwn(messages, code) ? messages[code] : messages.internal);
}
export const caseUrl = (id) => "/api/cases/" + encodeURIComponent(id);
export function transport(t, request = globalThis.fetch) {
  let connection;
  let sessionMarker;
  async function api(url, body, method = body ? "POST" : "GET") {
    let response;
    try {
      response = await request(url, {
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
    if (url === "/api/config")
      sessionMarker = response.headers.get("X-Armillary-Session");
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
    return data;
  }

  function disconnect() {
    connection?.close();
    connection = null;
  }

  function watch(data, update, lost) {
    if (connection) return;
    const ticket = data.start ? "?start=" + encodeURIComponent(data.start) : "";
    const stream = (connection = new EventSource(
      caseUrl(data.id) + "/events" + ticket,
    ));
    const readFrame = decode();
    stream.onmessage = (e) => {
      if (stream !== connection) return;
      let state;
      try {
        state = readFrame(e.data);
      } catch {
        return stream.onerror();
      }
      update(state);
    };
    stream.onerror = () => {
      if (stream !== connection) return;
      disconnect();
      lost();
    };
  }
  return { api, watch, disconnect };
}
