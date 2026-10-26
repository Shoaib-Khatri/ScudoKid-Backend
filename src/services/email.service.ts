import fs from "fs";
import path from "path";
import nodemailer, { Transporter } from "nodemailer";
import { ISendEmailOptions } from "../interfaces/email.interface";
import { OTP_EXPIRY_MINUTES } from "../config/env";

let cachedTransporter: Transporter | null = null;

const getTransporter = (): Transporter => {
  if (cachedTransporter) return cachedTransporter;

  const rawPass = process.env.SMTP_PASS || "";
  const pass = rawPass.replace(/\s+/g, "");

  cachedTransporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port: Number(process.env.SMTP_PORT) || 465,
    secure: process.env.SMTP_SECURE !== "false",
    auth: {
      user: process.env.SMTP_USER,
      pass,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });

  return cachedTransporter;
};

/**
 * Sends a generic email via the configured SMTP transport.
 */
export const sendEmail = async (options: ISendEmailOptions): Promise<void> => {
  const transporter = getTransporter();
  await transporter.sendMail({
    from: process.env.SMTP_FROM || `"ScudoKid" <${process.env.SMTP_USER}>`,
    to: options.to,
    subject: options.subject,
    text: options.text,
    html: options.html,
  });
};

/**
 * Sends an OTP email using the styled otp-verification.html template.
 */
export const sendOtpEmail = async (
  to: string,
  otp: string,
  purpose: "verification" | "password_reset" = "verification",
): Promise<void> => {
  const isVerification = purpose === "verification";
  const purposeTitle = isVerification ? "Verify your email" : "Reset your password";
  const purposeDesc = isVerification
    ? "Use the one-time code below to verify your email address."
    : "Use the one-time code below to reset your account password.";

  const rawName = to.split("@")[0];
  const userName = rawName.charAt(0).toUpperCase() + rawName.slice(1);

  const expiryMinutes = String(OTP_EXPIRY_MINUTES);
  const year = new Date().getFullYear().toString();

  const templatePath = path.join(__dirname, "../templates/otp-verification.html");
  let template = await fs.promises.readFile(templatePath, "utf-8");

  template = template
    .replace(/\{\{USER_NAME\}\}/g, userName)
    .replace(/\{\{PURPOSE_TITLE\}\}/g, purposeTitle)
    .replace(/\{\{PURPOSE_DESC\}\}/g, purposeDesc)
    .replace(/\{\{OTP\}\}/g, otp)
    .replace(/\{\{EXPIRY_MINUTES\}\}/g, expiryMinutes)
    .replace(/\{\{YEAR\}\}/g, year);

  await sendEmail({
    to,
    subject: `${purposeTitle} - ScudoKid`,
    text: `${purposeTitle}: Your OTP code is ${otp}. It will expire in ${expiryMinutes} minutes.`,
    html: template,
  });
};

export default {
  sendEmail,
  sendOtpEmail,
};
