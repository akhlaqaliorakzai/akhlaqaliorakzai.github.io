import { Outlet } from "react-router-dom";
import { Toaster } from "sonner";
import { Navbar } from "@/components/navigation/navbar";
import { Footer } from "@/components/shared/footer";
import { ScrollManager } from "@/app/layouts/scroll-manager";

export function RootLayout() {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <ScrollManager />
      <Navbar />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <Toaster
        theme="dark"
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
