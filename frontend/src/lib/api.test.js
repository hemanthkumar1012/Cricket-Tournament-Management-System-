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
  vi.stubGlobal("navigator", { onLine: false });
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Offline")));
  try {
    const { connect } = await import("./api");
    await expect(connect()).rejects.toThrow("live tournament");
  } finally {
    vi.unstubAllGlobals();
  }
});

it("waits for database readiness without downloading the tournament twice", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("location", { protocol: "https:", pathname: "/", search: "" });
  const fetch = vi.fn().mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetch);
  try {
    const { connect } = await import("./api");
    const waiting = connect();
    await vi.advanceTimersByTimeAsync(5000);
    await waiting;
    expect(fetch.mock.calls.map(([path]) => path)).toEqual(["/api/ready", "/api/ready"]);
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

it("does not present sample scores when the homepage receives HTML from the API", async () => {
  vi.stubGlobal("location", { protocol: "https:", pathname: "/", search: "" });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html></html>")));
  try {
    const { connect } = await import("./api");
    await expect(connect()).rejects.toThrow("live tournament");
  } finally {
    vi.unstubAllGlobals();
  }
});
