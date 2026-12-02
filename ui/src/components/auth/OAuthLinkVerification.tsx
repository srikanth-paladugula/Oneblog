// src/components/auth/OAuthLinkVerification.tsx
import { useState, useRef, useCallback, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Loader2, ShieldCheck } from "lucide-react";

interface Props {
  maskedEmail: string;
}

export function OAuthLinkVerification({ maskedEmail }: Props) {
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const [digits, setDigits] = useState(["", "", "", "", "", ""]);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const submit = useCallback(
    async (code: string) => {
      setIsLoading(true);
      setError("");
      try {
        await api.verifyOAuthLink(code);
        sessionStorage.removeItem("silent_auth_tried");
        await refreshUser();
        navigate("/blogs", { replace: true });
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Verification failed");
      } finally {
        setIsLoading(false);
      }
    },
    [navigate, refreshUser]
  );

  const handleChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;
    const next = [...digits];
    next[index] = value.slice(-1);
    setDigits(next);

    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }

    const code = next.join("");
    if (code.length === 6 && next.every((d) => d !== "")) {
      submit(code);
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = e.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, 6);
    if (pasted.length === 6) {
      setDigits(pasted.split(""));
      inputRefs.current[5]?.focus();
      submit(pasted);
    }
  };

  const handleResend = async () => {
    setResendCooldown(60);
    setError("");
    try {
      await api.resendOAuthLinkCode();
    } catch {
      // silently fail
    }
  };

  const handleCancel = () => {
    navigate("/login", { replace: true });
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center px-4 overflow-hidden">
      <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none">
        <div className="bg-orb bg-orb-1" />
        <div className="bg-orb bg-orb-2" />
      </div>

      <Card className="w-full max-w-md animate-fade-in">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-500/10">
            <ShieldCheck className="h-6 w-6 text-amber-600 dark:text-amber-400" />
          </div>
          <CardTitle className="text-xl font-bold tracking-tight">
            Verify account ownership
          </CardTitle>
          <CardDescription>
            An account with this email already exists. To link your sign-in
            method, enter the verification code sent to{" "}
            <strong>{maskedEmail}</strong>.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <div
            className="flex justify-center gap-2"
            onPaste={handlePaste}
          >
            {digits.map((digit, i) => (
              <Input
                key={i}
                ref={(el) => {
                  inputRefs.current[i] = el;
                }}
                type="text"
                inputMode="numeric"
                maxLength={1}
                value={digit}
                onChange={(e) => handleChange(i, e.target.value)}
                onKeyDown={(e) => handleKeyDown(i, e)}
                className="h-12 w-12 text-center text-lg font-mono"
                disabled={isLoading}
                aria-label={`Digit ${i + 1} of 6`}
              />
            ))}
          </div>

          {error && (
            <p
              className="text-center text-sm text-destructive"
              role="alert"
              aria-live="assertive"
            >
              {error}
            </p>
          )}

          {isLoading && (
            <div className="flex justify-center">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          )}

          <div className="flex flex-col items-center gap-2">
            <Button
              variant="link"
              size="sm"
              onClick={handleResend}
              disabled={resendCooldown > 0}
            >
              {resendCooldown > 0
                ? `Resend code in ${resendCooldown}s`
                : "Resend code"}
            </Button>
            <Button variant="ghost" size="sm" onClick={handleCancel}>
              Cancel
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
