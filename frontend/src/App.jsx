import React from "react";
import { source } from "./lib/source";
import { BrowserRouter, HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import Layout from "./components/Layout";
import ProtectedRoute from "./components/ProtectedRoute";
import Dashboard from "./pages/Dashboard";
import Cup from "./cup/Cup";
import Stats from "./pages/Stats";
import Teams from "./pages/Teams";
import Fixtures from "./pages/Fixtures";
import MatchCentre from "./pages/MatchCentre";
import ScorerConsole from "./pages/ScorerConsole";
import PointsTable from "./pages/PointsTable";
import Login from "./pages/Login";

export default function App() {
  const Router = source.practice ? HashRouter : BrowserRouter;
  return (
    <AuthProvider>
      <Router>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="cup" element={<Cup />} />
            <Route path="stats" element={<Stats />} />
            <Route path="teams" element={<Teams />} />
            <Route path="fixtures" element={<Fixtures />} />
            <Route path="matches/:id" element={<MatchCentre />} />
            <Route path="standings" element={<PointsTable />} />
            <Route
              path="login"
              element={source.practice ? <Navigate to="/" replace /> : <Login />}
            />
            <Route
              path="scorer/:id"
              element={
                <ProtectedRoute>
                  <ScorerConsole />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </Router>
    </AuthProvider>
  );
}
