import { useState } from "react";
import { toast } from "sonner";
import { Eye, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/services/api-client";

interface EvidenceViewButtonProps {
  fetchEvidence: () => Promise<Blob>;
  label?: string;
}

/**
 * Fetches the evidence file as an authenticated blob (never a raw `<a href>`
 * to the API route — that route requires the session cookie + role/ownership
 * checks the browser's plain navigation wouldn't carry correctly for a
 * cross-origin dev setup) and opens it as a local object URL. The backend
 * always sends `Content-Disposition: attachment`; opening the object URL in
 * a new tab here is this app's own choice about how to present it, not
 * something the browser's native download prompt controls.
 */
export function EvidenceViewButton({ fetchEvidence, label = "View evidence" }: EvidenceViewButtonProps) {
  const [isLoading, setIsLoading] = useState(false);

  async function handleView() {
    setIsLoading(true);
    try {
      const blob = await fetchEvidence();
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
      // Revoke after a delay long enough for the new tab to load the resource.
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Something went wrong.";
      toast.error("Couldn't load evidence", { description: message });
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <Button type="button" variant="secondary" size="sm" disabled={isLoading} onClick={() => void handleView()}>
      {isLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Eye className="h-3.5 w-3.5" />}
      {label}
    </Button>
  );
}
