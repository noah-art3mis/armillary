import type { Receipt } from "../domain/turn.ts";
import type { Objection } from "../domain/events.ts";
export type Decision = { confirmed: boolean; reason: string };
export type Reviews = {
  fidelity: { checks: Record<string, { faithful: boolean; reason: string }> };
  challenge: { objections: Objection[] };
  verify: { decisions: Decision[] };
  repair: {
    decisions: Decision[];
    change: "editorial" | "interpretation" | "evidence";
  };
};
export type Reviewer = <K extends keyof Reviews>(
  stage: K,
  data: object,
  signal: AbortSignal,
  account: (receipt: Receipt) => void,
) => Promise<Reviews[K]>;
import type { Snapshot } from "../projections/snapshot.ts";
import type {
  Investigation,
  InvestigationEvent,
  Document,
  SearchResult,
  PublishedCheck,
  Region,
  Failure,
  Input,
} from "../domain/events.ts";

export type SubmissionFile = { name: string; type: string; data: string };
export type Submission = {
  provider: string;
  modelId?: string;
  funding?: Investigation["funding"];
  benchmark?: true;
  sampleId?: string;
  searchProvider?: string;
  text?: string;
  files?: SubmissionFile[];
  budget?: number | null;
  time?: string;
  place?: string;
  endPublishedDate?: string;
};
export type Action = {
  action: "message" | "pause" | "resume" | "stop" | "pursue";
  target?: string;
  text?: string;
  budget?: number | null;
};
export type SearchOptions = { signal?: AbortSignal; endPublishedDate?: string };
export type Files = {
  original(key: string): Promise<{ bytes: Buffer; mime: string }>;
  upload(
    file: SubmissionFile,
    signal: AbortSignal,
  ): Promise<Document & { mime: string; key: string }>;
};
export type Research = Files & {
  prices: { search: number; read: number };
  search(
    query: string,
    options: SearchOptions,
  ): Promise<{
    results: SearchResult[];
    cost: number;
    excludedByDate?: number;
  }>;
  read(
    url: string,
    options: SearchOptions & { allowFallback: boolean; beforeFallback(): void },
  ): Promise<Document>;
};
type Publication = Pick<Document, "publishedDate" | "dateWarning">;
export type PublicationPolicy = {
  tooLate(event: Publication, cutoff: string): boolean;
  verifyPublication(info: Publication, cutoff?: string): Publication;
  publication(value?: string, cutoff?: string): Publication;
};
export type Summary = Pick<
  Investigation,
  "id" | "title" | "provider" | "status" | "updatedAt"
>;
export type Store = {
  list(options?: {
    includeGraphs?: boolean;
  }): (Summary & { graph?: (string | number | null)[][] })[];
  histories(id: string): (Summary & { events: InvestigationEvent[] })[];
  load(id: string): Investigation;
  save(state: Investigation): void;
  titles(): { id: string; title: string }[];
  ids(): string[];
  drop(id: string): void;
  close(): void;
};
export type Investigator = {
  close(): Promise<void>;
  run(input?: Input): Promise<void>;
  steer(content: string): Promise<unknown>;
};
export type Connection = {
  review?: Reviewer;
  interpret?(
    file: Pick<SubmissionFile, "data" | "type">,
    options: { signal: AbortSignal },
  ): Promise<{
    regions: Region[];
    reader?: string;
    text: string;
    observations: string[];
    cost?: number;
    uncertain?: boolean;
    usage?: { totalTokens: number };
  }>;
};
export type Admission<C extends Connection> = {
  metered: boolean;
  connect(): Promise<C> | C;
  release?(options?: { cancelIntake: boolean }): void;
  blocked?(): boolean;
  research(): Research;
};
export type Diagnostics = {
  incident(
    stage: string,
    error: unknown,
    code?: string,
    recovery?: string,
  ): Failure;
  safeMessage(stage: string, error: unknown): string;
  runFailure(session: Session, stage: string, error: unknown): Failure;
};
export type Watcher = (data: Snapshot) => void;
export type Session = {
  review?: Reviewer;
  reviewing?: boolean;
  reviewUnavailable?: boolean;
  state: Investigation;
  research: Research;
  diagnostics: Diagnostics;
  watchers: Set<Watcher>;
  controller: AbortController;
  signal: AbortSignal;
  metered: boolean;
  providerStatus?: number;
  stopReason?: "guest" | "budget" | "user";
  phase?:
    "connect" | "intake" | "runtime" | "investigate" | "closing" | "settled";
  task?: Promise<Snapshot>;
  investigator?: Investigator;
  stop?(): Promise<void>;
  copy(caseId: string, sourceId: string): Promise<Document>;
  matchClaims?: (query: string) => PublishedCheck[];
  recall(request: { query: string; caseId?: string }): { id: string }[];
  save(): void;
  notify: Watcher;
  canSpend(amount: number): boolean;
};
export type Launcher<C extends Connection> = (
  session: Session,
  connection: C,
) => Promise<Investigator>;
export type CaseDependencies<C extends Connection> = {
  matchClaims?: Session["matchClaims"];
  publicationPolicy: PublicationPolicy;
  store: Store;
  assets: {
    sources(id: string): Files;
    allocate(id: string): Promise<void>;
    remove(id: string): Promise<void>;
  };
  settings(provider: string): {
    modelId?: string;
    searchProvider?: string;
    exampleTitle?: string;
    readOnly?: boolean;
  };
  prepare?(state: Investigation): Promise<C> | C | undefined;
  admit(state: Investigation): Admission<C>;
  checkSession?(provider: string): void;
  onIdle?(): void;
  openInvestigator: Launcher<C>;
  diagnostics: Diagnostics;
  defer?: boolean;
};
