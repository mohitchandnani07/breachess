// @ts-nocheck
import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

export interface EmailSendResult {
  sent: boolean;
  reason?: string;
}

export async function sendEmail(opts: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<EmailSendResult> {
  if (!env.smtpHost || !env.smtpUser || !env.smtpPass) {
    console.warn(`[CYBERSHIELD EMAIL] SMTP not configured. Skipping email to ${opts.to} (${opts.subject}).`);
    return { sent: false, reason: 'SMTP_NOT_CONFIGURED' };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpSecure,
      auth: {
        user: env.smtpUser,
        pass: env.smtpPass,
      },
    });
    await transporter.sendMail({
      from: env.smtpFrom,
      to: opts.to,
      subject: opts.subject,
      text: opts.text,
      html: opts.html,
    });
    return { sent: true };
  } catch (err) {
    console.error('[CYBERSHIELD EMAIL] Failed to deliver email:', (err as Error).message);
    return { sent: false, reason: 'SMTP_DELIVERY_FAILED' };
  }
}
