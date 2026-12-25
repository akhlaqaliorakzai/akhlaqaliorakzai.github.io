import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * Catches a descendant render/lifecycle error so it never blanks the whole
 * app — see main.tsx (wraps RouterProvider, the last-resort global net),
 * root-layout.tsx and app-layout.tsx (wrap just their own `<Outlet/>`, so a
 * single page crashing leaves the surrounding nav chrome intact). Deliberately
 * a class component: `getDerivedStateFromError`/`componentDidCatch` have no
 * hook equivalent in React.
 *
 * The primary recovery action is a local remount (flip `hasError` back to
 * false) — it never depends on React Router context, which matters because
 * this same component is used both inside the router tree (where Router
 * context is fine) and wrapping `RouterProvider` itself (where an error
 * there unmounts RouterProvider along with everything inside it, so no
 * Router context exists in that fallback at all). The secondary "go to
 * homepage" action is a plain `<a href>` for the same reason — it has to
 * work correctly in both places, and a real anchor always does.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    // Restrained and developer-facing only — never sent to any third-party
    // service, never persisted (no localStorage/database/analytics), and
    // this boundary never has access to form values or other user-entered
    // state to begin with, only whatever React itself passes to this
    // callback. Verbosity is gated to dev so a production build's browser
    // console stays quiet about internals (component stack, file paths).
    if (import.meta.env.DEV) {
      console.error("ErrorBoundary caught an error:", error, errorInfo.componentStack);
    } else {
      console.error("ErrorBoundary caught an error (details hidden in production).");
    }
  }

  reset = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive/15 text-red-700 dark:text-red-300">
            <AlertTriangle className="h-5 w-5" />
          </span>
          <h1 className="text-xl font-semibold tracking-tight">Something went wrong</h1>
          <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
            This part of the page ran into a problem while rendering. Trying again usually
            clears it — if it keeps happening, heading back to the homepage is the safest next
            step.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button onClick={this.reset}>Try again</Button>
            <Button variant="outline" asChild>
              <a href={import.meta.env.BASE_URL}>Go to homepage</a>
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
