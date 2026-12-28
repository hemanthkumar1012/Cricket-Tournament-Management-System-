import { expect, it, vi } from "vitest";
import { api, setAccessToken } from "./api";

it("ignores a late authentication failure from an earlier session", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(new Response(null, { status: 401 }))
    .mockResolvedValueOnce(new Response("[]"));
  vi.stubGlobal("fetch", fetch);
  try {
    setAccessToken("earlier");
    const pending = api.teams();
    setAccessToken("current");
    await expect(pending).rejects.toMatchObject({ status: 401 });
    await api.teams();
    expect(fetch.mock.calls[1][1].headers.Authorization).toBe("Bearer current");
  } finally {
    setAccessToken(null);
    vi.unstubAllGlobals();
  }
});

it("does not replace a shared match with a sample when the server is unavailable", async () => {
  vi.stubGlobal("location", { protocol: "https:", pathname: "/matches/4", search: "" });
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Offline")));
  try {
    const { connect } = await import("./api");
    await expect(connect()).rejects.toThrow("live tournament");
  } finally {
    vi.unstubAllGlobals();
  }
});

it("sends the version shown to the scorer when saving the toss and starting play", async () => {
  const fetch = vi.fn().mockImplementation(() => Promise.resolve(new Response("{}")));
  vi.stubGlobal("fetch", fetch);
  try {
    await api.saveToss(8, { decision: "BAT", winnerTeamId: 1 }, 4);
    await api.startMatch(8, { strikerId: 1, nonStrikerId: 2, bowlerId: 3 }, 5);
    expect(fetch.mock.calls[0][0]).toContain("/8/toss?expected=4");
    expect(fetch.mock.calls[1][0]).toContain("/8/start?expected=5");
  } finally {
    vi.unstubAllGlobals();
  }
});

it("does not repeat a delivery when the server fails to acknowledge it", async () => {
  vi.useFakeTimers();
  const fetch = vi.fn((_, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener("abort", () => reject(new Error("aborted")));
  }));
  vi.stubGlobal("fetch", fetch);
  try {
    const failed = expect(api.recordBall(4, {}, 3)).rejects.toMatchObject({ status: 408 });
    await vi.advanceTimersByTimeAsync(20000);
    await failed;
    expect(fetch).toHaveBeenCalledTimes(1);
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

it("does not mistake a tracking parameter for an explicit live tournament request", async () => {
  vi.resetModules();
  vi.stubGlobal("location", { protocol: "https:", pathname: "/", search: "?notlive=1" });
  vi.stubGlobal("fetch", vi.fn(async () => new Response("[]")));
  try {
    const { connect } = await import("./api");
    const { source } = await import("./source");
    await connect();
    expect(source.practice).toBe(true);
  } finally {
    vi.unstubAllGlobals();
    vi.resetModules();
  }
});
