import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import "./theme.css";
import App from "./App.jsx";
import { connect } from "./lib/api";

const root = ReactDOM.createRoot(document.getElementById("root"));

function opening(message) {
  root.render(
    <div role="status" className="connecting">
      {message}
      <a href="/?practice=1">Open practice tournament</a>
    </div>,
  );
}

async function start() {
  opening("Opening CricPulse…");
  try {
    await connect(attempt => opening("Waiting for the live server… Retry " + attempt + " of 3"));
    root.render(<React.StrictMode><App /></React.StrictMode>);
  } catch {
    root.render(
      <div className="connecting" role="alert">
        Live scores are unavailable at the moment.
        <button className="button button-soft" onClick={start}>Retry</button>
        <a href="/?practice=1">Open a separate practice tournament</a>
      </div>,
    );
  }
}

start();
