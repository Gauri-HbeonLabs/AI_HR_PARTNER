import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { ApiError, essApi, isAuthenticated, setToken } from "@/lib/essApi";
import { Loader2, LogIn, ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/login")({
  validateSearch: (s: Record<string, unknown>) => ({
    redirect: typeof s.redirect === "string" ? s.redirect : "/ess",
  }),
  head: () => ({
    meta: [
      { title: "Sign in · OnCloud HCM" },
      { name: "description", content: "Sign in to your OnCloud employee portal." },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const router = useRouter();
  const { redirect } = Route.useSearch();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isAuthenticated()) navigate({ to: redirect });
  }, [navigate, redirect]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { token } = await essApi.login(email, password);
      if (!token) throw new Error("No token returned by server");
      setToken(token);
      router.invalidate();
      navigate({ to: redirect });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : err instanceof Error ? err.message : "Sign in failed";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-md items-center">
      <div className="w-full rounded-2xl border border-border bg-card p-7 shadow-card">
        <div className="mb-5 flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-ai">
          <ShieldCheck className="h-4 w-4" /> Employee sign-in
        </div>
        <h1 className="font-display text-2xl font-semibold">Welcome back</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Sign in with your work email to access your portal.
        </p>

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted-foreground">Work email</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-ring"
              placeholder="you@company.com"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted-foreground">Password</span>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-ring"
              placeholder="••••••••"
            />
          </label>

          {error && (
            <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive-foreground">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-gradient-ai text-sm font-medium text-white shadow-glow disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <p className="mt-5 text-[11px] text-muted-foreground">
          Demo logins: <code>priya.nair@oncloud.in</code> · <code>vikram.singh@oncloud.in</code> ·
          <code className="ml-1">anjali.reddy@oncloud.in</code> — password <code>oncloud123</code>.
          HR can provision more from <a href="/ess-credentials" className="underline">ESS Credentials</a>.
        </p>
      </div>
    </div>
  );
}
