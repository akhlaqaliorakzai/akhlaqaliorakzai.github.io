import { Card } from "@/components/ui/card";
import { ChangePasswordForm } from "@/features/auth/components/change-password-form";
import { useAuth } from "@/app/providers/auth-provider";

export default function AdminAccountPage() {
  const { session } = useAuth();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Account</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {session?.email}
        </p>
      </div>

      <Card className="max-w-xl p-5 sm:p-6">
        <ChangePasswordForm />
      </Card>
    </div>
  );
}
