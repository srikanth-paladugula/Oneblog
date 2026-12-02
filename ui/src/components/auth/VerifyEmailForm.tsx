// src/components/auth/VerifyEmailForm.tsx
import { useState, useRef, useCallback, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2 } from "lucide-react";

interface Props {
  email: string;
}

export function VerifyEmailForm({ email }: Props) {
  const navigate = useNavigate();
  const [digits, setDigits] = useState(["", "", "", "", "", ""]);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Cooldown timer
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
        await api.verifyEmail({ email, code });
        navigate("/login", { state: { verified: true } });
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Verification failed");
      } finally {
        setIsLoading(false);
      }
    },
    [email, navigate]
  );

  const handleChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return; // digits only
    const next = [...digits];
    next[index] = value.slice(-1); // take only last char
    setDigits(next);

    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }

    // Auto-submit when all 6 digits entered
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
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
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
      await api.resendCode(email);
    } catch {
      // silently fail — server always returns success message
    }
  };

  return (
    <div className="space-y-4 text-center">
      <p className="text-sm text-muted-foreground">
        We sent a 6-digit code to <strong>{email}</strong>
      </p>

      <div className="flex justify-center gap-2" onPaste={handlePaste}>
        {digits.map((digit, i) => (
          <Input
            key={i}
            ref={(el) => { inputRefs.current[i] = el; }}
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

      {error && <p className="text-sm text-destructive" role="alert" aria-live="assertive">{error}</p>}

      {isLoading && (
        <div className="flex justify-center">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      )}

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
    </div>
  );
}
