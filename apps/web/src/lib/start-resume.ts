import type { AnalysisAudience } from "./types";

export type StartMode = "project" | "commit";

export type StartDraft = {
  url: string;
  mode: StartMode;
  audience: AnalysisAudience;
};

type StoredStartDraft = StartDraft & {
  createdAt: number;
};

const START_DRAFT_KEY = "knowyourcode.pendingStart";
const START_DRAFT_MAX_AGE_MS = 20 * 60 * 1000;
const MAX_URL_LENGTH = 2048;

export function savePendingStart(draft: StartDraft, now = Date.now()): boolean {
  if (typeof window === "undefined") return false;

  const normalized = normalizeDraft({ ...draft, createdAt: now }, now);
  if (!normalized) return false;

  try {
    window.sessionStorage.setItem(START_DRAFT_KEY, JSON.stringify(normalized));
    return true;
  } catch {
    return false;
  }
}

export function loadPendingStart(now = Date.now()): StoredStartDraft | null {
  if (typeof window === "undefined") return null;

  try {
    const raw = window.sessionStorage.getItem(START_DRAFT_KEY);
    if (!raw) return null;
    const normalized = normalizeDraft(JSON.parse(raw) as unknown, now);
    if (!normalized) window.sessionStorage.removeItem(START_DRAFT_KEY);
    return normalized;
  } catch {
    clearPendingStart();
    return null;
  }
}

export function consumePendingStart(now = Date.now()): StoredStartDraft | null {
  const draft = loadPendingStart(now);
  clearPendingStart();
  return draft;
}

export function clearPendingStart(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(START_DRAFT_KEY);
  } catch {
    // The flow can continue without a stored draft when browser storage is unavailable.
  }
}

export function parsePendingStart(raw: string | null, now = Date.now()): StoredStartDraft | null {
  if (!raw) return null;
  try {
    return normalizeDraft(JSON.parse(raw) as unknown, now);
  } catch {
    return null;
  }
}

function normalizeDraft(value: unknown, now: number): StoredStartDraft | null {
  if (!value || typeof value !== "object") return null;

  const draft = value as Partial<StoredStartDraft>;
  const url = typeof draft.url === "string" ? draft.url.trim() : "";
  if (!url || url.length > MAX_URL_LENGTH) return null;
  if (draft.mode !== "project" && draft.mode !== "commit") return null;
  if (draft.audience !== "builder" && draft.audience !== "interview" && draft.audience !== "review") return null;
  if (typeof draft.createdAt !== "number" || !Number.isFinite(draft.createdAt)) return null;
  if (draft.createdAt > now || now - draft.createdAt > START_DRAFT_MAX_AGE_MS) return null;

  return {
    url,
    mode: draft.mode,
    audience: draft.audience,
    createdAt: draft.createdAt
  };
}
