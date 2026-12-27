import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The likes client's whole job is to bother the server as little as possible.
 * These tests count requests.
 */

vi.mock("./http", () => {
  class ApiError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.status = status;
    }
  }
  return { API_ORIGIN: "https://api.test", ApiError, apiFetch: vi.fn() };
});

import { ApiError, apiFetch } from "./http";
import { _resetLikes, compactCount, getSnapshot, refreshCounts, setLiked } from "./reel-likes";

const api = vi.mocked(apiFetch);
/** The little of a browser this module touches. */
const store = new Map<string, string>();
const localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
};
const posts = () => api.mock.calls.filter(([, init]) => init?.method === "POST");
const body = (i: number) => JSON.parse(String(posts()[i][1]?.body)) as { slug: string; device: string; liked: boolean };

beforeEach(() => {
  vi.useFakeTimers();
  store.clear();
  vi.stubGlobal("window", { localStorage, addEventListener: () => {} });
  _resetLikes();
  api.mockReset();
  api.mockImplementation(async (_path: string, init?: RequestInit) => {
    if (init?.method === "POST") return { count: 7 } as never;
    return { counts: { "law-firm-website": 4 } } as never;
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("reel likes", () => {
  it("asks for the totals once, however often it is called", async () => {
    await Promise.all([refreshCounts(), refreshCounts(), refreshCounts()]);
    await refreshCounts();
    expect(api).toHaveBeenCalledTimes(1);
    expect(getSnapshot().counts["law-firm-website"]).toBe(4);

    // A minute later it may ask again.
    vi.setSystemTime(Date.now() + 61_000);
    await refreshCounts();
    expect(api).toHaveBeenCalledTimes(2);
  });

  it("shows a like at once and sends it once, after the tapping stops", async () => {
    expect(setLiked("law-firm-website")).toBe(true);
    expect(getSnapshot().liked.has("law-firm-website")).toBe(true);
    expect(getSnapshot().counts["law-firm-website"]).toBe(1);
    expect(posts()).toHaveLength(0);

    // Ten more taps: off, on, off, on…, ending liked.
    for (let i = 0; i < 10; i++) setLiked("law-firm-website");
    await vi.advanceTimersByTimeAsync(800);
    expect(posts()).toHaveLength(1);
    expect(body(0)).toMatchObject({ slug: "law-firm-website", liked: true });
    expect(body(0).device).toMatch(/^[a-f0-9]{32}$/);
    // The server's total replaces the guess.
    expect(getSnapshot().counts["law-firm-website"]).toBe(7);
    expect(JSON.parse(localStorage.getItem("kf-reel-likes")!)).toEqual(["law-firm-website"]);
  });

  it("sends nothing when the taps end where they started", async () => {
    setLiked("year-of-websites");
    setLiked("year-of-websites");
    await vi.advanceTimersByTimeAsync(2000);
    expect(posts()).toHaveLength(0);
  });

  it("remembers likes from an earlier visit without telling the server again", async () => {
    localStorage.setItem("kf-reel-likes", JSON.stringify(["cafe-order-ahead-app"]));
    _resetLikes();
    expect(getSnapshot().liked.has("cafe-order-ahead-app")).toBe(true);
    setLiked("cafe-order-ahead-app", true);
    await vi.advanceTimersByTimeAsync(2000);
    expect(posts()).toHaveLength(0);

    setLiked("cafe-order-ahead-app", false);
    await vi.advanceTimersByTimeAsync(800);
    expect(posts()).toHaveLength(1);
    expect(body(0).liked).toBe(false);
  });

  it("never sends more than 12 likes in a minute", async () => {
    for (let i = 0; i < 20; i++) setLiked(`reel-${i}`, true);
    await vi.advanceTimersByTimeAsync(5000);
    expect(posts()).toHaveLength(12);
    // All twenty hearts are on regardless.
    expect(getSnapshot().liked.size).toBe(20);
    // The rest go once the minute has passed.
    await vi.advanceTimersByTimeAsync(62_000);
    expect(posts()).toHaveLength(20);
  });

  it("goes quiet for a minute when the server says too many requests", async () => {
    api.mockImplementation(async (_path: string, init?: RequestInit) => {
      if (init?.method === "POST") throw new ApiError("Too many requests", 429);
      return { counts: {} } as never;
    });
    setLiked("a-reel", true);
    await vi.advanceTimersByTimeAsync(800);
    expect(posts()).toHaveLength(1);
    expect(getSnapshot().liked.has("a-reel")).toBe(true);

    setLiked("b-reel", true);
    await refreshCounts();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(api).toHaveBeenCalledTimes(1);

    // After the minute, both waiting likes are sent.
    api.mockImplementation(async () => ({ count: 1 }) as never);
    await vi.advanceTimersByTimeAsync(40_000);
    expect(posts().map((_, i) => body(i).slug).sort()).toEqual(["a-reel", "a-reel", "b-reel"]);
  });

  it("keeps working when the request fails", async () => {
    api.mockRejectedValue(new Error("offline"));
    await refreshCounts();
    setLiked("a-reel", true);
    await vi.advanceTimersByTimeAsync(800);
    expect(getSnapshot().liked.has("a-reel")).toBe(true);
  });
});

describe("compactCount", () => {
  it("shortens large numbers", () => {
    expect([0, 7, 999, 1000, 1234, 9999, 12_345, 1_250_000].map(compactCount)).toEqual(["0", "7", "999", "1K", "1.2K", "9.9K", "12K", "1.2M"]);
  });
});
