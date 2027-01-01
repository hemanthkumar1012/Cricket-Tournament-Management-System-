import { openPractice } from "./source";
const BASE_URL = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");
let accessToken = null;

export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export function setAccessToken(token) {
  accessToken = token || null;
}

async function request(path, options = {}) {
  const session = accessToken;
  const headers = {
    Accept: "application/json",
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(accessToken ? { Authorization: "Bearer " + accessToken } : {}),
    ...(options.headers || {}),
  };
  const controller = options.signal ? null : new AbortController();
  const timeout = controller && setTimeout(() => controller.abort(), 20000);
  let response;
  let responseText;
  try {
    response = await fetch(BASE_URL + path, { ...options, headers, signal: options.signal || controller.signal });
    responseText = await response.text();
  } catch (error) {
    if (!controller?.signal.aborted) {
      if (options.method && options.method !== "GET" && path.startsWith("/api/matches/"))
        throw new ApiError("The connection dropped. Refresh the match to check whether the change was saved.", 408);
      throw error;
    }
    throw new ApiError(options.method
      ? "The server did not confirm the change. Refresh before trying again."
      : "The server took too long to respond. Please try again.", 408);
  } finally {
    if (timeout) clearTimeout(timeout);
  }
  let data = null;
  try {
    data = responseText ? JSON.parse(responseText) : null;
  } catch {
    if (response.ok) throw new ApiError("Expected tournament data but received a web page.");
    data = null;
  }

  if (!response.ok) {
    if (response.status === 401 && session && session === accessToken) {
      accessToken = null;
      window.dispatchEvent(new Event("cricpulse:auth-expired"));
    }
    throw new ApiError(
      data?.message || data?.detail || data?.error || "Request failed (" + response.status + ")",
      response.status,
    );
  }
  return data;
}

const json = (method, body) => ({ method, body: JSON.stringify(body) });

const revision = (expected) => (expected == null ? "" : "?expected=" + expected);

const online = {
  login: (body) => request("/api/auth/login", json("POST", body)),
  teams: () => request("/api/teams"),
  team: (id) => request("/api/teams/" + id),
  createTeam: (body) => request("/api/teams", json("POST", body)),
  addSquad: (id, players) => request("/api/teams/" + id + "/players/batch", json("POST", { players })),
  addPlayer: (teamId, body) => request("/api/teams/" + teamId + "/players", json("POST", body)),
  matches: () => request("/api/matches"),
  revision: (id) => request("/api/matches/" + id + "/revision", { cache: "no-store" }),
  match: (id) => request("/api/matches/" + id),
  createCup: (body) => request("/api/cups", json("POST", body)),
  advanceCup: (body) => request("/api/cups/advance", json("POST", body)),
  createMatch: (body) => request("/api/matches", json("POST", body)),
  reschedule: (id, body, expected) =>
    request("/api/matches/" + id + "/schedule" + revision(expected), json("PUT", body)),
  recordWashout: (id, expected) => request("/api/matches/" + id + "/washout" + revision(expected), { method: "POST" }),
  saveToss: (id, body, expected) => request("/api/matches/" + id + "/toss" + revision(expected), json("POST", body)),
  startMatch: (id, body, expected) => request("/api/matches/" + id + "/start" + revision(expected), json("POST", body)),
  recordBall: (id, body, expected) =>
    request("/api/matches/" + id + "/balls" + revision(expected), json("POST", body)),
  undoLastBall: (id, expected) =>
    request("/api/matches/" + id + "/balls/last" + revision(expected), { method: "DELETE" }),
  commentary: (id, innings, over, before) => {
    const query = new URLSearchParams();
    if (innings) query.set("innings", innings);
    if (before) query.set("before", before);
    if (over) query.set("over", over);
    return request("/api/matches/" + id + "/commentary" + (query.size ? "?" + query : ""));
  },
  standings: () => request("/api/standings"),
  matchStreamUrl: (id) => BASE_URL + "/api/matches/" + id + "/stream",
  standingsStreamUrl: () => BASE_URL + "/api/standings/stream",
};

export let api = online;

// Only retry the readiness check. A scoring request must never be replayed.
export async function connect(onRetry = () => {}) {
  if (location.protocol === "file:" || new URLSearchParams(location.search).has("practice")) {
    api = openPractice("");
    return;
  }

  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) {
      onRetry(attempt);
      await new Promise(resolve => setTimeout(resolve, 5000 * attempt));
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(BASE_URL + "/api/ready", {
        signal: controller.signal,
        cache: "no-store",
      });
      if (response.status === 204) return;
      if (response.status < 500) break;
    } catch {
      if (navigator.onLine === false) break;
    } finally {
      clearTimeout(timer);
    }
  }
  throw new ApiError("Could not reach the live tournament.");
}
