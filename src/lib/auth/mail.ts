import "server-only";

import { createTransport } from "nodemailer";
import { z } from "zod";

const smtpSchema = z.object({
  SMTP_HOST: z.literal("smtp.gmail.com"),
  SMTP_PORT: z.literal("465"),
  SMTP_SECURE: z.literal("true"),
  SMTP_USER: z.email(),
  SMTP_PASSWORD: z
    .string()
    .transform((value) => value.replace(/\s/g, ""))
    .pipe(z.string().regex(/^[a-zA-Z0-9]{16}$/)),
});

const subjects = {
  en: {
    reset: "Hai Con Mèo password reset code",
    link: "Hai Con Mèo Google linking code",
    unlink: "Hai Con Mèo Google unlinking code",
  },
  vi: {
    reset: "Mã đặt lại mật khẩu Hai Con Mèo",
    link: "Mã liên kết Google Hai Con Mèo",
    unlink: "Mã gỡ liên kết Google Hai Con Mèo",
  },
};

export async function sendAuthCode(
  to: string,
  code: string,
  purpose: keyof (typeof subjects)["en"],
  locale: string,
) {
  const smtp = smtpSchema.safeParse(process.env);
  if (!smtp.success) throw new Error("Gmail SMTP settings are incomplete");

  const config = smtp.data;
  const transport = createTransport({
    host: config.SMTP_HOST,
    port: Number(config.SMTP_PORT),
    secure: true,
    auth: { user: config.SMTP_USER, pass: config.SMTP_PASSWORD },
    connectionTimeout: 7_000,
    greetingTimeout: 7_000,
    socketTimeout: 15_000,
  });

  await transport.sendMail({
    from: { name: "Hai Con Mèo", address: config.SMTP_USER },
    to,
    subject: subjects[locale === "vi" ? "vi" : "en"][purpose],
    text:
      locale === "vi"
        ? `Mã xác thực của bạn là ${code}. Mã dùng một lần trong 5 phút. Nếu bạn không yêu cầu mã, bạn có thể bỏ qua email này.`
        : `Your verification code is ${code}. It can be used once within 5 minutes. If you did not request a code, you can ignore this email.`,
  });
}
