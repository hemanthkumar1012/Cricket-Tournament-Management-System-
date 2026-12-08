const BASE_URL = import.meta.env.VITE_API_BASE_URL || "";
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
  const headers = {
    Accept: "application/json",
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(accessToken ? { Authorization: "Bearer " + accessToken } : {}),
    ...(options.headers || {})
  };
  const response = await fetch(BASE_URL + path, { ...options, headers });
  const responseText = await response.text();
  let data = null;
  try {
    data = responseText ? JSON.parse(responseText) : null;
  } catch {
    data = responseText;
  }

  if (!response.ok) {
    if (response.status === 401 && accessToken) {
      accessToken = null;
      window.dispatchEvent(new Event("cricpulse:auth-expired"));
    }
    throw new ApiError(data?.message || data?.detail || data?.error || "Request failed (" + response.status + ")", response.status);
  }
  return data;
}

const json = (method, body) => ({ method, body: JSON.stringify(body) });

export const api = {
  login: (body) => request("/api/auth/login", json("POST", body)),
  teams: () => request("/api/teams"),
  team: (id) => request("/api/teams/" + id),
  createTeam: (body) => request("/api/teams", json("POST", body)),
  addPlayer: (teamId, body) => request("/api/teams/" + teamId + "/players", json("POST", body)),
  matches: () => request("/api/matches"),
  match: (id) => request("/api/matches/" + id),
  createMatch: (body) => request("/api/matches", json("POST", body)),
  saveToss: (id, body) => request("/api/matches/" + id + "/toss", json("POST", body)),
  startMatch: (id, body) => request("/api/matches/" + id + "/start", json("POST", body)),
  recordBall: (id, body) => request("/api/matches/" + id + "/balls", json("POST", body)),
  undoLastBall: (id) => request("/api/matches/" + id + "/balls/last", { method: "DELETE" }),
  commentary: (id) => request("/api/matches/" + id + "/commentary"),
  standings: () => request("/api/standings"),
  matchStreamUrl: (id) => BASE_URL + "/api/matches/" + id + "/stream",
  standingsStreamUrl: () => BASE_URL + "/api/standings/stream"
};
