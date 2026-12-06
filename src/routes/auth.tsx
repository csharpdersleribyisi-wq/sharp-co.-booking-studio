import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { z } from "zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GoogleMark } from "@/components/google-mark";
import { Wordmark } from "@/components/site-header";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Owner sign in — Sharp & Co." },
      { name: "description", content: "Sign in to manage upcoming bookings at Sharp & Co." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Owner sign in — Sharp & Co." },
      { property: "og:description", content: "Sign in to manage upcoming bookings at Sharp & Co." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

type Mode = "signin" | "signup" | "forgot";

const emailSchema = z.string().trim().email("Enter a valid email address").max(255);
const passwordSchema = z.string().min(8, "Password must be at least 8 characters").max(72);

const titles: Record<Mode, string> = {
  signin: "Owner sign in",
  signup: "Create the owner account",
  forgot: "Reset your password",
};

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Already signed in (for example after returning from Google): go straight to the bookings.
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void navigate({ to: "/admin", replace: true });
    });
  }, [navigate]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setNotice(null);
    const parsedEmail = emailSchema.safeParse(email);
    if (!parsedEmail.success) {
      toast.error(parsedEmail.error.issues[0]?.message ?? "Enter a valid email address");
      return;
    }
    if (mode !== "forgot") {
      const parsedPassword = passwordSchema.safeParse(password);
      if (!parsedPassword.success) {
        toast.error(parsedPassword.error.issues[0]?.message ?? "Enter a valid password");
        return;
      }
    }

    setBusy(true);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({
          email: parsedEmail.data,
          password,
        });
        if (error) {
          toast.error(
            error.message.toLowerCase().includes("confirm")
              ? "Please confirm your email first — check your inbox for the link."
              : "Wrong email or password.",
          );
          return;
        }
        void navigate({ to: "/admin" });
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: parsedEmail.data,
          password,
          options: { emailRedirectTo: `${window.location.origin}/auth` },
        });
        if (error) {
          toast.error("We couldn't create the account. Please try again.");
          return;
        }
        if (data.session) {
          void navigate({ to: "/admin" });
        } else {
          setNotice("Check your email and click the confirmation link, then sign in here.");
          setMode("signin");
          setPassword("");
        }
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(parsedEmail.data, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) {
          toast.error("We couldn't send the reset email. Please try again.");
          return;
        }
        setNotice("If that email has an account, a reset link is on its way.");
        setMode("signin");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleOAuth(provider: "google" | "lovable") {
    const result = await lovable.auth.signInWithOAuth(provider, {
      redirect_uri: `${window.location.origin}/auth`,
    });
    if (result.error) {
      toast.error("Sign in didn't complete. Please try again.");
      return;
    }
    if (result.redirected) return;
    void navigate({ to: "/admin" });
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12">
      <Wordmark />
      <div className="mt-8 w-full max-w-sm rounded-lg border border-border bg-card p-7">
        <h1 className="text-2xl">{titles[mode]}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {mode === "forgot"
            ? "Enter your email and we'll send you a reset link."
            : "For the shop owner only. Customers don't need an account to book."}
        </p>

        {notice ? (
          <p className="mt-4 rounded-md border border-primary/40 bg-accent px-3 py-2 text-sm text-accent-foreground" role="status">
            {notice}
          </p>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-6 grid gap-4" noValidate>
          <div className="grid gap-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              maxLength={255}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          {mode !== "forgot" && (
            <div className="grid gap-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                {mode === "signin" && (
                  <button
                    type="button"
                    className="text-xs text-muted-foreground hover:text-primary"
                    onClick={() => setMode("forgot")}
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <Input
                id="password"
                type="password"
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                maxLength={72}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
          )}
          <Button type="submit" className="h-10 font-semibold" disabled={busy}>
            {mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Send reset link"}
          </Button>
        </form>

        {mode !== "forgot" && (
          <>
            <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              or
              <span className="h-px flex-1 bg-border" />
            </div>
            <div className="grid gap-2">
              {/* Google's dark theme colors are fixed by its branding guidelines. */}
              <Button
                type="button"
                variant="outline"
                className="h-10 w-full gap-[10px] border-[#8E918F] bg-[#131314] px-3 text-sm font-medium text-[#E3E3E3] hover:bg-[#131314]/80 hover:text-[#E3E3E3]"
                onClick={() => handleOAuth("google")}
              >
                <GoogleMark />
                Continue with Google
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-10 w-full gap-[10px] px-3 text-sm font-medium"
                onClick={() => handleOAuth("lovable")}
              >
                <LovableMark className="!size-[18px]" />
                Continue with Lovable
              </Button>
            </div>
          </>
        )}

        <p className="mt-6 text-center text-sm text-muted-foreground">
          {mode === "signin" ? (
            <>
              First time here?{" "}
              <button type="button" className="text-primary hover:underline" onClick={() => setMode("signup")}>
                Create the owner account
              </button>
            </>
          ) : (
            <button type="button" className="text-primary hover:underline" onClick={() => setMode("signin")}>
              Back to sign in
            </button>
          )}
        </p>
      </div>
      <Link to="/" className="mt-6 text-sm text-muted-foreground hover:text-primary">
        ← Back to the site
      </Link>
    </div>
  );
}
