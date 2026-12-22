import { source } from "../lib/source";
import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { api, setAccessToken } from "../lib/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(null);
  const [username, setUsername] = useState("");

  const logout = () => {
    setAccessToken(null);
    setToken(null);
    setUsername("");
  };

  const login = async (credentials) => {
    const response = await api.login(credentials);
    setAccessToken(response.token);
    setToken(response.token);
    setUsername(credentials.username);
    return response;
  };

  useEffect(() => {
    const handleExpired = () => logout();
    window.addEventListener("cricpulse:auth-expired", handleExpired);
    return () => window.removeEventListener("cricpulse:auth-expired", handleExpired);
  }, []);

  const value = useMemo(() => ({ token, username, isAdmin: source.practice || Boolean(token), login, logout }), [token, username]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
