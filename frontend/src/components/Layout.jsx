import { source } from "../lib/source";
import React, { useEffect } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { LogOut, UserRound } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import "@fontsource-variable/manrope";
import "@fontsource/barlow-condensed/latin-800-italic.css";
import "./navigation.css";

const pages = [
  ["/", "Overview"],
  ["/fixtures", "Fixtures"],
  ["/teams", "Teams"],
  ["/standings", "Standings"],
  ["/stats", "Stats"],
  ["/cup", "Cup"],
];

export default function Layout() {
  const { isAdmin, username, logout } = useAuth();
  const { pathname } = useLocation();

  useEffect(() => {
    const page = pages.find(([path]) => path === pathname);
    const title =
      page?.[1] ||
      (pathname.startsWith("/matches/")
        ? "Match centre"
        : pathname.startsWith("/scorer/")
          ? "Scorer"
          : "Sign in");
    document.title = title + " · CricPulse";
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname]);

  return (
    <>
      <a
        className="skip-content"
        href="#content"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById("content").focus();
        }}
      >
        Skip to content
      </a>
      <header className="league-bar">
        <div className="league-nav">
          <Link className="league-logo" to="/" aria-label="CricPulse home">
            <img src="/pulse.svg" width="36" height="36" alt="" />
            CricPulse
          </Link>
          <nav aria-label="Tournament">
            {pages.map(([path, name]) => (
              <NavLink end to={path} key={path}>
                {name}
              </NavLink>
            ))}
          </nav>
          {source.practice ? (
            <Link className="league-account" to="/fixtures">
              Score a match
            </Link>
          ) : isAdmin ? (
            <button className="league-account" onClick={logout} title={username}>
              <LogOut size={16} /> Sign out
            </button>
          ) : (
            <Link className="league-account" to="/login">
              <UserRound size={16} /> Admin sign in
            </Link>
          )}
        </div>
      </header>
      <main id="content" className="league-content" tabIndex={-1}>
        {source.practice && (
          <aside className="practice-bar">
            <div>
              <strong>{source.personal ? "My tournament" : "Practice tournament"}</strong>
              <span>
                {source.reason}{" "}
                {source.temporary
                  ? "Changes last until you close this page."
                  : source.personal
                    ? "Saved in this browser only. Add teams, then open Cup to create a draw."
                    : "Sample data and edits stay in this browser."}
              </span>
            </div>
            <div className="practice-actions">
              <Link to="/teams">Manage teams</Link>
              {!source.temporary && (
                <a href={source.personal ? "?practice=1#/" : "?practice=mine#/teams"}>
                  {source.personal ? "Sample matches" : "My tournament"}
                </a>
              )}
              {location.protocol !== "file:" && (
                <a href="/?live=1">{source.reason ? "Retry live" : "Live site"}</a>
              )}
            </div>
          </aside>
        )}
        <Outlet />
      </main>
    </>
  );
}
