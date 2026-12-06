import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Wordmark } from "@/components/site-header";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Set a new password — Sharp & Co." },
      { name: "description", content: "Choose a new password for the Sharp & Co. owner account." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Set a new password — Sharp & Co." },
      { property: "og:description", content: "Choose a new password for the Sharp & Co. owner account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [state, setState] = useState<"checking" | "ready" | "invalid">("checking");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const isRecovery = window.location.hash.includes("type=recovery");
    void supabase.auth.getSession().then(({ data }) => {
      setState(isRecovery || data.session ? "ready" : "invalid");
    });
  }, []);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (password.length < 8 || password.length > 72) {
      toast.error("Password must be at least 8 characters.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      toast.error("We couldn't update the password. Request a new reset link and try again.");
      return;
    }
    toast.success("Password updated.");
    void navigate({ to: "/admin" });
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12">
      <Wordmark />
      <div className="mt-8 w-full max-w-sm rounded-lg border border-border bg-card p-7">
        <h1 className="text-2xl">Set a new password</h1>
        {state === "checking" ? (
          <p className="mt-4 text-sm text-muted-foreground">Checking your link…</p>
        ) : state === "invalid" ? (
          <>
            <p className="mt-4 text-sm text-muted-foreground">
              This reset link is invalid or has expired. Request a new one from the sign-in page.
            </p>
            <Button asChild className="mt-6">
              <Link to="/auth">Go to sign in</Link>
            </Button>
          </>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 grid gap-4" noValidate>
            <div className="grid gap-2">
              <Label htmlFor="new-password">New password</Label>
              <Input
                id="new-password"
                type="password"
                autoComplete="new-password"
                maxLength={72}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <Button type="submit" className="h-10 font-semibold" disabled={busy}>
              Save password
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
