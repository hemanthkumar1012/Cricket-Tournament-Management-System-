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
