import React, { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function Login() {
  const { login } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event) => {
    event.preventDefault(); setSaving(true); setError("");
    try {
      await login({ username, password });
      navigate(location.state?.from || "/fixtures", { replace: true });
    } catch (err) { setError(err.message || "Unable to sign in"); }
    finally { setSaving(false); }
  };

  return (
    <div className="login-wrap">
      <section className="login-panel">
        <span className="section-kicker">RESTRICTED ACCESS</span>
        <div className="login-mark">CP</div>
        <h2>Scoring starts<br /><em>at the desk.</em></h2>
        <p>Sign in with your tournament administrator account to manage teams, publish fixtures and score every delivery.</p>
        <form onSubmit={submit}>
          <label>Administrator username<input required autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Username" /></label>
          <label>Password<input required type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" /></label>
          {error && <div className="notice notice-error">{error}</div>}
          <button className="button button-lime" disabled={saving}>{saving ? "Signing in…" : "Sign in to CricPulse"} <span>→</span></button>
        </form>
        <small className="login-footnote">Admin credentials are configured by the server operator.</small>
      </section>
    </div>
  );
}
