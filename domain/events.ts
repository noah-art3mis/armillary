import type { classifications } from "./classifications.ts";
import type { checkStates } from "./frames.ts";

export type Classification = (typeof classifications)[number];
export type Intent = "question" | "instruction" | "correction";
export type Relation = "supports" | "contradicts" | "context" | "insufficient";
export type Description = {
  title: string;
  frame: string;
  roles: Record<string, string>;
};
export type Assertion = Description & { missing: string[] };
export type Check = {
  target: string;
  scope?: number;
  role: string;
  status: (typeof checkStates)[number];
  reason: string;
  value?: string;
};
export type Region = {
  location: string;
  text: string;
  description: string;
  uncertainty: string;
};
export type PublishedCheck = {
  claim: string;
  url: string;
  publisher?: string;
  date?: string;
};
export type SearchResult = {
  title?: string;
  url?: string;
  text?: string;
  publishedDate?: string;
  dateWarning?: string;
};
export type Document = {
  title: string;
  text: string;
  url?: string;
  pages?: string[];
  regions?: Region[];
  origin: string;
  key?: string;
  mime?: string;
  at: string;
  sha256?: string;
  links?: { url: string; label: string }[];
  fromCase?: string;
  fromSource?: string;
  publishedDate?: string;
  dateWarning?: string;
  cost?: number;
  direct?: { key: string };
};

export type Selector =
  | { type: "TextQuoteSelector"; exact: string }
  | { type: "FragmentSelector"; value: string };
type Steering = {
  intent?: Intent;
  duringRun?: boolean;
  references?: { id: string; label: string }[];
};
export type Objection = { reason: string };
export type Review = {
  draft: EventInput<"report">;
  objections: Objection[];
  needsReview?: boolean;
  blocked: boolean;
};
type Payloads = {
  claim: { time?: string; place?: string };
  question: { scopes?: Assertion[] };
  lead: { url?: string };
  note: {
    links?: string[];
    publishedChecks?: PublishedCheck[];
    review?: Review;
    query?: string;
    url?: string;
    cases?: string[];
  };
  search: { query: string; results?: SearchResult[]; excludedByDate?: number };
  source: Pick<
    Document,
    | "url"
    | "sha256"
    | "origin"
    | "publishedDate"
    | "dateWarning"
    | "fromCase"
    | "fromSource"
    | "mime"
    | "pages"
    | "regions"
  > & { capturedAt: string; original?: string; sourceGroup?: number };
  passage: { quote: string; locator?: string; pageText?: string };
  observation: {
    quote: string;
    locator: string;
    pageText?: string;
    selector: Selector;
    region?: number;
    uncertainty?: string;
    original?: string;
    url?: string;
  };
  assertion: Assertion & { links: string[] };
  finding: {
    links: string[];
    relation: Relation;
    role?: string;
    checks?: Check[];
    resolves?: string[];
  };
  correction: Steering;
  instruction: Steering;
  message: Steering;
  stop: Steering;
  report: { links: string[]; classification: Classification };
  gap: { links?: string[]; role?: string; material?: boolean };
  execution: {};
};
export type EventKind = keyof Payloads;
type Common = {
  id: string;
  at: string;
  title: string;
  detail?: string;
  actor?: string;
  status?: string;
  stance?: string;
  cost?: number;
};
// Model fields belonging to a different event as absent. Readers can project
// shared columns while writers must supply the payload for the chosen kind.
type Fields = { [K in EventKind]: keyof Payloads[K] }[EventKind];
export type InvestigationEvent<K extends EventKind = EventKind> = {
  [P in K]: Common & { type: P } & (P extends "claim"
      ? { parent?: never }
      : { parent: string }) &
    Payloads[P] &
    Partial<Record<Exclude<Fields, keyof Payloads[P] | keyof Common>, never>>;
}[K];
export type EventInput<K extends EventKind = EventKind> = {
  [P in K]: Omit<InvestigationEvent<P>, "id" | "at"> & { id?: string };
}[K];
export type Failure = {
  incidentId: string;
  code: string;
  stage: string;
  recovery: string;
  at: string;
};
export type Input = { content: string; requestId: string };
export type Reply = {
  isError: boolean;
  output: { type: "text"; text: string }[];
};
export type Investigation = {
  id: string;
  title: string;
  provider: string;
  funding?: Record<string, string>;
  modelId?: string;
  benchmark?: true;
  sampleId?: string;
  searchProvider?: string;
  endPublishedDate?: string;
  status?: "running" | "paused" | "failed" | "incomplete" | "done";
  updatedAt?: string;
  events: InvestigationEvent[];
  documents: Record<string, Document>;
  operations: Record<
    string,
    { id: string; reply?: Reply } | { id?: never; reply: Reply }
  >;
  modelCost: number;
  tokens: number;
  cost: number;
  budget?: number | null;
  uncertain?: boolean;
  modelPending?: boolean;
  budgetStop?: boolean;
  intake?: boolean;
  pendingInput?: Input;
  revision?: number;
  failure?: Failure;
  failures?: Failure[];
  error?: string;
};
