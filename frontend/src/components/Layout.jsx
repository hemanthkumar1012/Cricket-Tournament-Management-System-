import React, { useState } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const navigation = [
  { to: "/", label: "Overview", icon: "◫" },
  { to: "/fixtures", label: "Fixtures", icon: "▦" },
  { to: "/teams", label: "Teams", icon: "◉" },
  { to: "/standings", label: "Points table", icon: "♜" }
];

export default function Layout() {
  const { isAdmin, username, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <div className="app-shell">
      <aside className={"sidebar " + (menuOpen ? "open" : "")}>
        <Link className="brand" to="/" onClick={() => setMenuOpen(false)}>
          <span className="brand-mark">CP</span>
          <span><strong>CricPulse</strong><small>LIVE TOURNAMENT OS</small></span>
        </Link>
        <div className="sidebar-caption">TOURNAMENT</div>
        <nav className="nav-list" aria-label="Main navigation">
          {navigation.map((item) => (
            <NavLink key={item.to} end={item.to === "/"} to={item.to}
              className={({ isActive }) => "nav-item" + (isActive ? " active" : "")}
              onClick={() => setMenuOpen(false)}>
              <span className="nav-icon">{item.icon}</span>{item.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="season-card">
            <span>BUILT FOR YOUR LEAGUE</span>
            <strong>Every ball matters.</strong>
            <small>Score · Follow · Compete</small>
          </div>
          {isAdmin ? (
            <div className="admin-session">
              <span className="admin-avatar">{username.slice(0, 1).toUpperCase()}</span>
              <div><strong>{username}</strong><small>Administrator</small></div>
              <button onClick={logout} title="Log out">↗</button>
            </div>
          ) : <Link className="admin-link" to="/login">Admin sign in <span>→</span></Link>}
        </div>
      </aside>
      {menuOpen && <button className="sidebar-scrim" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
      <div className="app-main">
        <header className="topbar">
          <button className="mobile-menu" aria-label="Open navigation" onClick={() => setMenuOpen(true)}>☰</button>
          <div><span className="eyebrow">CRICPULSE / MATCH OPERATIONS</span><h1>Cricket, live as it happens.</h1></div>
          <div className="topbar-right">
            <span className="today-pill">{new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "2-digit", month: "short" }).format(new Date())}</span>
            <span className="system-pill"><i /> System online</span>
          </div>
        </header>
        <main className="page-content"><Outlet /></main>
        <footer className="app-footer"><span>CRICPULSE LIVE SCORING</span><span>Made for the people who play and the people who follow.</span></footer>
      </div>
    </div>
  );
}
