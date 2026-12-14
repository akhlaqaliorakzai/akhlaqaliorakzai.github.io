import { Navigate } from "react-router-dom";
import { useAuth } from "@/app/providers/auth-provider";
import { PORTAL_ROOT } from "@/constants/app-navigation";
import { ROUTES } from "@/constants/routes";

/** `/app` has no page of its own — it only resolves to the right portal root. */
export function AppIndexRedirect() {
  const { session } = useAuth();
  return <Navigate to={session ? PORTAL_ROOT[session.role] : ROUTES.login} replace />;
}
