// src/components/auth/PasswordRequirements.tsx
import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";

const requirements = [
  { label: "At least 8 characters", test: (p: string) => p.length >= 8 },
  { label: "Uppercase letter", test: (p: string) => /[A-Z]/.test(p) },
  { label: "Lowercase letter", test: (p: string) => /[a-z]/.test(p) },
  { label: "Number", test: (p: string) => /\d/.test(p) },
  { label: "Special character", test: (p: string) => /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(p) },
];

export function PasswordRequirements({ password }: { password: string }) {
  if (!password) return null;

  return (
    <ul className="mt-2 space-y-1 text-xs" aria-label="Password requirements">
      {requirements.map((req) => {
        const met = req.test(password);
        return (
          <li
            key={req.label}
            className={cn(
              "flex items-center gap-1.5 transition-colors",
              met ? "text-green-600 dark:text-green-400" : "text-muted-foreground"
            )}
          >
            {met ? <Check className="h-3 w-3" aria-hidden="true" /> : <X className="h-3 w-3" aria-hidden="true" />}
            <span>{req.label}</span>
            <span className="sr-only">{met ? "— met" : "— not met"}</span>
          </li>
        );
      })}
    </ul>
  );
}
