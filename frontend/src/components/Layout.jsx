import React, { useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const navigation = [
  { to: "/", label: "Overview", icon: "◫" },
  { to: "/fixtures", label: "Fixtures & results", icon: "▤" },
  { to: "/teams", label: "Teams & squads", icon: "◉" },
  { to: "/standings", label: "Points table", icon: "♜" }
];

const pageTitles = [
  { match: /^\/$/, title: "Your league, in one place.", eyebrow: "TOURNAMENT OVERVIEW" },
  { match: /^\/fixtures/, title: "Every match. Every result.", eyebrow: "FIXTURES & RESULTS" },
  { match: /^\/teams/, title: "The teams behind the game.", eyebrow: "TOURNAMENT ROSTERS" },
  { match: /^\/standings/, title: "The race for the top.", eyebrow: "LEAGUE STANDINGS" },
  { match: /^\/matches\//, title: "Follow the game, ball by ball.", eyebrow: "LIVE MATCH CENTRE" },
  { match: /^\/scorer\//, title: "The next ball is yours.", eyebrow: "SCORER WORKSPACE" },
  { match: /^\/login/, title: "Welcome back to the desk.", eyebrow: "ADMIN ACCESS" }
];

export default function Layout() {
  const { isAdmin, username, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const page = pageTitles.find((item) => item.match.test(location.pathname)) || pageTitles[0];
  const date = new Intl.DateTimeFormat("en-IN", {
    weekday: "short", day: "2-digit", month: "short", year: "numeric"
  }).format(new Date());

  return (
    <div className="app-shell">
      <aside className={"sidebar " + (menuOpen ? "open" : "")}>
        <Link className="brand" to="/" onClick={() => setMenuOpen(false)} aria-label="CricPulse home">
          <span className="brand-mark">CP</span>
          <span><strong>CricPulse</strong><small>LIVE TOURNAMENT OS</small></span>
        </Link>

        <div className="sidebar-caption">YOUR TOURNAMENT</div>
        <nav className="nav-list" aria-label="Main navigation">
          {navigation.map((item, index) => (
            <NavLink
              key={item.to}
              end={item.to === "/"}
              to={item.to}
              className={({ isActive }) => "nav-item" + (isActive ? " active" : "")}
              onClick={() => setMenuOpen(false)}
            >
              <span className="nav-icon" aria-hidden="true">{item.icon}</span>
              <span>{item.label}</span>
              {item.to === "/fixtures" && <span className="nav-pulse" aria-hidden="true" />}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="season-card">
            <span>MADE FOR MATCHDAY</span>
            <strong>Every ball matters.</strong>
            <small>Score · Follow · Compete</small>
          </div>
          {isAdmin ? (
            <div className="admin-session">
              <span className="admin-avatar">{(username || "A").slice(0, 1).toUpperCase()}</span>
              <div><strong>{username}</strong><small>Administrator access</small></div>
              <button onClick={logout} title="Log out" aria-label="Log out">↗</button>
            </div>
          ) : (
            <Link className="admin-link" to="/login" onClick={() => setMenuOpen(false)}>
              <span>Administrator sign in</span><span aria-hidden="true">→</span>
            </Link>
          )}
        </div>
      </aside>

      {menuOpen && (
        <button
          className="sidebar-scrim"
          aria-label="Close navigation"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <div className="app-main">
        <header className="topbar">
          <button
            className="mobile-menu"
            aria-label="Open navigation"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
          >☰</button>
          <div>
            <span className="eyebrow">{page.eyebrow} / CRICPULSE</span>
            <h1>{page.title}</h1>
          </div>
          <div className="topbar-right">
            <span className="today-pill">{date}</span>
            <span className="system-pill"><i /> MATCHDAY HUB</span>
          </div>
        </header>

        <main className="page-content"><Outlet /></main>
        <footer className="app-footer">
          <span>CRICPULSE · LIVE TOURNAMENT OS</span>
          <span>Built for the players, the scorers and everyone in the stands.</span>
        </footer>
      </div>
    </div>
  );
}
