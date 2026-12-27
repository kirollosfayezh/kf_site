import { API_ORIGIN, ApiError, apiFetch } from "./http";

/**
 * Likes on the reels, without an account.
 *
 * The visitor's own likes live in their browser; the totals live on the
 * server (kf_backend `routes/public/reels.routes.ts`). This module is the
 * only thing that talks to that API, and it is deliberately stingy:
 *
 * - the totals for every reel come in ONE request, kept for a minute, and
 *   asked for only once somebody opens a reel (the grid asks for nothing);
 * - a like is sent 0.7 s after the last tap on that heart, so tapping it ten
 *   times sends one request, or none if it ends where it started;
 * - never more than 12 likes a minute leave this browser, which keeps a real
 *   person well inside the server's own limit of 20 a minute per address;
 * - if the server does say "too many requests", nothing more is sent for a
 *   minute. The heart keeps working on screen the whole time.
 */

const DEVICE_KEY = "kf-reel-device";
const LIKED_KEY = "kf-reel-likes";
const COUNTS_TTL_MS = 60_000;
const SEND_DELAY_MS = 700;
const SENDS_PER_MINUTE = 12;
const BACKOFF_MS = 60_000;
/** Far more reels than the site has; a cap on what one browser stores. */
const MAX_LIKED = 300;

export interface LikesState {
  counts: Readonly<Record<string, number>>;
  liked: ReadonlySet<string>;
}

const EMPTY: LikesState = { counts: {}, liked: new Set() };
let state: LikesState = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

/** What the server has been told, per reel. Until told otherwise: what this browser remembers. */
const told = new Map<string, boolean>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();
let sends: number[] = [];
let quietUntil = 0;
let countsAt = 0;
let countsRequest: Promise<void> | null = null;
let memoryDevice = "";

function emit(next: LikesState): void {
  state = next;
  for (const fn of listeners) fn();
}

function loadLocal(): void {
  loaded = true;
  if (typeof window === "undefined") return;
  try {
    const raw = JSON.parse(window.localStorage.getItem(LIKED_KEY) ?? "[]") as unknown;
    const liked = new Set(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string").slice(0, MAX_LIKED) : []);
    for (const slug of liked) told.set(slug, true);
    state = { counts: state.counts, liked };
  } catch {
    /* Storage is off or holds something else: start with no likes. */
  }
  // A like tapped a moment before leaving still reaches the server.
  window.addEventListener("pagehide", () => flushAll(true));
}

function saveLocal(liked: ReadonlySet<string>): void {
  try {
    window.localStorage.setItem(LIKED_KEY, JSON.stringify([...liked].slice(-MAX_LIKED)));
  } catch {
    /* Storage is off: the like lasts for this visit. */
  }
}

/** A random name for this browser, made the first time it likes something. */
function deviceId(): string {
  try {
    const kept = window.localStorage.getItem(DEVICE_KEY);
    if (kept && /^[A-Za-z0-9_-]{16,64}$/.test(kept)) return kept;
  } catch {
    /* fall through */
  }
  if (!memoryDevice) {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    memoryDevice = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  try {
    window.localStorage.setItem(DEVICE_KEY, memoryDevice);
  } catch {
    /* Kept in memory for this visit. */
  }
  return memoryDevice;
}

export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getSnapshot(): LikesState {
  if (!loaded) loadLocal();
  return state;
}

export function getServerSnapshot(): LikesState {
  return EMPTY;
}

/** Likes this browser has changed that the server has not heard about yet. */
function pending(): [string, boolean][] {
  const out: [string, boolean][] = [];
  for (const slug of new Set([...told.keys(), ...state.liked])) {
    const want = state.liked.has(slug);
    if ((told.get(slug) ?? false) !== want) out.push([slug, want]);
  }
  return out;
}

/** Asks for every reel's total, at most once a minute. Silent on failure. */
export function refreshCounts(now: number = Date.now()): Promise<void> {
  if (!loaded) loadLocal();
  if (!API_ORIGIN || now < quietUntil) return Promise.resolve();
  if (countsRequest) return countsRequest;
  if (countsAt && now - countsAt < COUNTS_TTL_MS) return Promise.resolve();
  countsAt = now;
  countsRequest = apiFetch<{ counts: Record<string, number> }>("/reels/likes")
    .then((data) => {
      const counts: Record<string, number> = { ...(data?.counts ?? {}) };
      // The server's number does not include a like still waiting to be sent.
      for (const [slug, want] of pending()) counts[slug] = Math.max(0, (counts[slug] ?? 0) + (want ? 1 : -1));
      emit({ counts, liked: state.liked });
    })
    .catch((err: unknown) => {
      if (err instanceof ApiError && err.status === 429) quietUntil = Date.now() + BACKOFF_MS;
    })
    .finally(() => {
      countsRequest = null;
    });
  return countsRequest;
}

/** Likes or unlikes on screen at once; the server hears about it shortly after. */
export function setLiked(slug: string, on?: boolean): boolean {
  if (!loaded) loadLocal();
  const was = state.liked.has(slug);
  const next = on ?? !was;
  if (next === was) return was;
  const liked = new Set(state.liked);
  if (next) liked.add(slug);
  else liked.delete(slug);
  const counts = { ...state.counts, [slug]: Math.max(0, (state.counts[slug] ?? 0) + (next ? 1 : -1)) };
  saveLocal(liked);
  emit({ counts, liked });
  schedule(slug, SEND_DELAY_MS);
  return next;
}

function schedule(slug: string, delay: number): void {
  const old = timers.get(slug);
  if (old) clearTimeout(old);
  timers.set(
    slug,
    setTimeout(() => {
      timers.delete(slug);
      void send(slug, false);
    }, delay),
  );
}

async function send(slug: string, leaving: boolean): Promise<void> {
  const want = state.liked.has(slug);
  if ((told.get(slug) ?? false) === want || !API_ORIGIN) return;
  const now = Date.now();
  sends = sends.filter((at) => now - at < 60_000);
  const wait = Math.max(quietUntil - now, sends.length >= SENDS_PER_MINUTE ? sends[0] + 60_000 - now : 0);
  if (wait > 0) {
    if (!leaving) schedule(slug, wait + 50);
    return;
  }
  sends.push(now);
  // Assume it arrives: a second tap during the request is then compared with this.
  told.set(slug, want);
  try {
    const res = await apiFetch<{ count: number }>("/reels/likes", {
      method: "POST",
      body: JSON.stringify({ slug, device: deviceId(), liked: want }),
      keepalive: leaving,
    });
    if (state.liked.has(slug) === want && typeof res?.count === "number" && res.count !== state.counts[slug]) {
      emit({ counts: { ...state.counts, [slug]: res.count }, liked: state.liked });
    }
  } catch (err) {
    // Not delivered: the heart stays as the visitor left it. Only "too many
    // requests" is retried; anything else (offline, server down) is not, so a
    // struggling server is never hit again and again by open pages.
    told.set(slug, !want);
    if (err instanceof ApiError && err.status === 429) {
      quietUntil = Date.now() + BACKOFF_MS;
      if (!leaving) schedule(slug, BACKOFF_MS + 50);
    }
  }
}

function flushAll(leaving: boolean): void {
  for (const [slug, timer] of timers) {
    clearTimeout(timer);
    timers.delete(slug);
    void send(slug, leaving);
  }
}

/** 1 234 → "1.2K". The numbers under a heart have no room for more. */
export function compactCount(n: number): string {
  if (n < 1000) return String(n);
  if (n < 10_000) return `${(Math.floor(n / 100) / 10).toFixed(1).replace(/\.0$/, "")}K`;
  if (n < 1_000_000) return `${Math.floor(n / 1000)}K`;
  return `${(Math.floor(n / 100_000) / 10).toFixed(1).replace(/\.0$/, "")}M`;
}

/** For tests: forget everything. */
export function _resetLikes(): void {
  for (const timer of timers.values()) clearTimeout(timer);
  timers.clear();
  told.clear();
  listeners.clear();
  sends = [];
  quietUntil = 0;
  countsAt = 0;
  countsRequest = null;
  memoryDevice = "";
  loaded = false;
  state = EMPTY;
}
