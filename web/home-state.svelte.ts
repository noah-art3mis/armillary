import type { Sample } from "./benchmarks.ts";
import type { HomeSession } from "./home.ts";
import type { Funding, Hosted, Payer } from "./hosted.ts";

export type LocalKeys = Record<string, "missing" | "external" | "saved">;
export type Attachment = { file: File; preview?: string };

type HomeState = {
  navigateSky?: NonNullable<
    ReturnType<typeof import("./sky.ts").homeSky>
  >["navigateSky"];
  visible: boolean;
  configured: boolean;
  localKeys?: LocalKeys;
  account?: Hosted;
  useGuest: Record<Payer, boolean>;
  accountPending: string[];
  accountMessage: string;
  access?: string;
  t: HomeSession["t"];
  api?: HomeSession["api"];
  draft: {
    claim: string;
    time: string;
    place: string;
    contextOpen: boolean;
    sample?: Sample;
    attachments: Attachment[];
  };
  submitting: boolean;
  budget?: number;
  setup?: () => void;
  editingKey?: Payer;
  actions?: {
    showSettings(focusEmail?: boolean): Promise<void>;
    openSample(item: Sample): void;
    showLibrary(): void;
    submit(): Promise<void>;
    deleteAttachment(attachment: Attachment): void;
    attach(files: FileList | null): void;
    releaseDraft(): void;
    saveKey(provider: Payer, key: string | null): Promise<void>;
    chooseFunding(provider: Payer, guest: boolean): Promise<void>;
    signIn(email: string): Promise<void>;
    signOut(): Promise<void>;
    closeSettings(): void;
    focus(): void;
  };
};

export const homeState = $state<HomeState>({
  visible: false,
  configured: false,
  useGuest: { openrouter: false, exa: false },
  accountPending: [],
  accountMessage: "",
  t: (key) => key,
  draft: {
    claim: "",
    time: "",
    place: "",
    contextOpen: false,
    attachments: [],
  },
  submitting: false,
});

export function funding(): Funding | undefined {
  if (!homeState.account) return;
  const credit = (id: Payer) =>
    homeState.account?.connected[id] && !homeState.useGuest[id]
      ? "personal"
      : "guest";
  return { openrouter: credit("openrouter"), exa: credit("exa") };
}

export function localReady() {
  const keys = homeState.localKeys;
  return keys?.openrouter !== "missing" && keys?.exa !== "missing";
}

export const localCost =
  "Local checks use your OpenRouter and Exa credits. Free daily checks are only available in the hosted app.";
