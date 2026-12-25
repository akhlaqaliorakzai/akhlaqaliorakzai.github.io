import { Outlet } from "react-router-dom";
import { Toaster } from "sonner";
import { Navbar } from "@/components/navigation/navbar";
import { Footer } from "@/components/shared/footer";
import { ScrollManager } from "@/app/layouts/scroll-manager";
import { ErrorBoundary } from "@/components/shared/error-boundary";
import { useTheme } from "@/app/providers/theme-provider";

export function RootLayout() {
  const { theme } = useTheme();

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <ScrollManager />
      <Navbar />
      <main className="flex-1">
        <ErrorBoundary>
          <Outlet />
        </ErrorBoundary>
      </main>
      <Footer />
      <Toaster
        theme={theme}
        position="bottom-right"
        toastOptions={{
          classNames: {
            toast: "!bg-surface-elevated !border !border-border !text-foreground",
          },
        }}
      />
    </div>
  );
}
