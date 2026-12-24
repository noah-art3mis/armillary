// These callbacks run inside the browser and cannot close over runner state.
type MockStream = {
  closed: boolean;
  onmessage: (event: Pick<MessageEvent<string>, "data">) => void;
};

declare global {
  interface Window {
    stream: MockStream;
    streamUrl: string;
    send: (event: { type: string } & Record<string, unknown>) => void;
    finishRead: () => void;
    keySignal?: AbortSignal | null;
    copied: string;
    flights: number;
    outbound?: string;
    reversed: boolean;
  }
}

export function installStream() {
  Object.defineProperty(window, "EventSource", {
    value: class implements MockStream {
      closed = false;
      onmessage!: MockStream["onmessage"];

      constructor(url: string) {
        window.stream = this;
        window.streamUrl = url;
      }

      close() {
        this.closed = true;
      }
    },
    writable: true,
  });
}

export function deliverSnapshot(state: unknown) {
  window.stream.onmessage({ data: JSON.stringify(state) });
}

export function check(ok: unknown, message: string) {
  if (!ok) throw Error(message);
}
