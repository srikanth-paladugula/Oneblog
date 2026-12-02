// src/config/email.ts — Resend email client
import { Resend } from "resend";
import { env } from "./env.js";

const resend = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null;

export async function sendVerificationEmail(
  to: string,
  code: string,
  firstName: string
) {
  if (!resend) {
    console.warn(`[email] Resend not configured — verification code for ${to}: ${code}`);
    return;
  }
  await resend.emails.send({
    from: env.RESEND_FROM_EMAIL,
    to,
    subject: "Verify your OneBlog account",
    html: `
      <h2>Welcome, ${escapeHtml(firstName)}!</h2>
      <p>Your verification code is:</p>
      <h1 style="letter-spacing:8px;font-size:32px;text-align:center;
                  background:#f4f4f5;padding:16px;border-radius:8px;">
        ${code}
      </h1>
      <p>This code expires in 15 minutes.</p>
      <p>If you didn't create an account, you can safely ignore this email.</p>
    `,
  });
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
