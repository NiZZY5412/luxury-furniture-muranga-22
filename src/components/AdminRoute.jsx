import { useEffect } from "react";
import { useAuth } from "../context/AuthContext";

export default function AdminRoute({ children, permission }) {
  const { user, loading, isAdmin, can } = useAuth();
  const allowed = isAdmin && (!permission || can(permission));

  useEffect(() => {
    if (!loading && (!user || !allowed)) window.location.replace("/admin/login");
  }, [loading, user, allowed]);

  if (loading) return <div className="auth-loading">Verifying administrator access...</div>;
  if (!user || !allowed) return null;
  return children;
}
