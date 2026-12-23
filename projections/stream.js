// Source records can carry entire documents. References are scoped to one
// connection and always refer to the immediately preceding transmitted frame.
export function encode() {
  let previous = new Map();
  return (state) => {
    const next = new Map();
    const events = state.events.map((event) => {
      if (event.type !== "source" || !event.id) return event;
      const value = JSON.stringify(event);
      next.set(event.id, value);
      return previous.get(event.id) === value ? { sourceRef: event.id } : event;
    });
    previous = next;
    return JSON.stringify({ ...state, events });
  };
}
export function decode() {
  let previous = new Map();
  return (text) => {
    const state = JSON.parse(text);
    state.events = state.events.map((event) =>
      event.sourceRef ? previous.get(event.sourceRef) : event,
    );
    previous = new Map(
      state.events.filter((e) => e.type === "source").map((e) => [e.id, e]),
    );
    return state;
  };
}
