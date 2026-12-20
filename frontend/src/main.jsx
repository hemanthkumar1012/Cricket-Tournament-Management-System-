import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import "./theme.css";
import App from "./App.jsx";
import { connect } from "./lib/api";

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <div role="status" className="connecting">
    Opening CricPulse… <a href="/?practice=1">Open practice tournament</a>
  </div>,
);
connect().then(() =>
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  ),
);
