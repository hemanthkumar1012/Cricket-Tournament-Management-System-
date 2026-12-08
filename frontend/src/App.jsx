import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import Layout from "./components/Layout";
import ProtectedRoute from "./components/ProtectedRoute";
import Dashboard from "./pages/Dashboard";
import Teams from "./pages/Teams";
import Fixtures from "./pages/Fixtures";
import MatchCentre from "./pages/MatchCentre";
import ScorerConsole from "./pages/ScorerConsole";
import PointsTable from "./pages/PointsTable";
import Login from "./pages/Login";

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="teams" element={<Teams />} />
            <Route path="fixtures" element={<Fixtures />} />
            <Route path="matches/:id" element={<MatchCentre />} />
            <Route path="standings" element={<PointsTable />} />
            <Route path="login" element={<Login />} />
            <Route path="scorer/:id" element={<ProtectedRoute><ScorerConsole /></ProtectedRoute>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
