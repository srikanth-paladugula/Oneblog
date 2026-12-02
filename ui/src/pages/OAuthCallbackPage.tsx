// src/pages/OAuthCallbackPage.tsx
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/use-auth";
import { OAuthLinkVerification } from "@/components/auth/OAuthLinkVerification";
import { Loader2 } from "lucide-react";

export function OAuthCallbackPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { refreshUser } = useAuth();
  const [linkEmail, setLinkEmail] = useState<string | null>(null);

  useEffect(() => {
    const success = searchParams.get("success");
    const error = searchParams.get("error");

    if (error) {
      if (error === "account_link_required") {
        setLinkEmail(searchParams.get("email") ?? "your email");
        return;
      }
      navigate(`/login?error=${encodeURIComponent(error)}`, {
        replace: true,
      });
      return;
    }

    if (success === "true") {
      localStorage.setItem("logged_in", "1");
      refreshUser().then(() => {
        navigate("/blogs", { replace: true });
      });
    }
  }, [searchParams, navigate, refreshUser]);

  if (linkEmail) {
    return <OAuthLinkVerification maskedEmail={linkEmail} />;
  }

  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        <p className="text-sm text-muted-foreground">Completing sign in…</p>
      </div>
    </div>
  );
}
