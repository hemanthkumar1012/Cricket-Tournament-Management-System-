import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function ProtectedRoute({ children }) {
  const { isAdmin } = useAuth();
  const location = useLocation();
  return isAdmin ? children : <Navigate to="/login" replace state={{ from: location.pathname }} />;
}
