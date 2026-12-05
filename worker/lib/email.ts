import type { Env } from '../env';
import { HttpError } from './util';

// Brand colours, kept here because email clients need them inline.
const INK = '#0d0c14', INK2 = '#1d1a2b', PAPER = '#f4f1ea', MUTE = '#6b6780';
const FOIL = ['#ff9ad5', '#ffd59a', '#c9ff9e', '#8fe9ff', '#b9a4ff'];
const SERIF = "'Instrument Serif', Georgia, 'Times New Roman', serif";
const SANS = "'Inter Tight', -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const DISPLAY = "Anton, Impact, 'Arial Narrow Bold', sans-serif";

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** The branded sign-in code email: table layout and inline styles, so Gmail, Apple Mail and Outlook all show it the same.
 *  The foil strip is five table cells, since gradients don't survive every client. */
export function codeEmail(code: string, minutes: number, appUrl: string) {
  const digits = code.split('').map(d =>
    `<td style="width:44px;height:58px;background:${PAPER};border-radius:10px;font:400 34px/58px ${DISPLAY};color:${INK};text-align:center;">${d}</td>`,
  ).join('<td style="width:8px;font-size:0;">&nbsp;</td>');
  const strip = FOIL.map(c => `<td style="height:6px;background:${c};font-size:0;line-height:6px;">&nbsp;</td>`).join('');
  const site = esc(appUrl.replace(/^https?:\/\//, ''));
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<title>Your Listiegram code</title></head>
<body style="margin:0;padding:0;background:${INK};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${code} is your Listiegram code. It expires in ${minutes} minutes.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${INK};">
<tr><td align="center" style="padding:32px 16px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:${INK2};border-radius:22px;overflow:hidden;">
    <tr>${strip}</tr>
    <tr><td colspan="5" style="padding:30px 32px 6px;text-align:center;">
      <div style="font:italic 400 30px/1 ${SERIF};color:${PAPER};letter-spacing:-.5px;">listiegram</div>
      <div style="margin-top:10px;font:400 13px/1 ${DISPLAY};color:#a7a3b5;letter-spacing:2px;text-transform:uppercase;">Consume. Curate. Share.</div>
    </td></tr>
    <tr><td colspan="5" style="padding:22px 32px 4px;text-align:center;">
      <div style="font:400 34px/1 ${DISPLAY};color:${PAPER};text-transform:uppercase;letter-spacing:.5px;">Your code</div>
      <div style="margin-top:12px;font:400 15px/1.55 ${SANS};color:#a7a3b5;">Enter it in Listiegram to sign in.</div>
    </td></tr>
    <tr><td colspan="5" align="center" style="padding:24px 20px 8px;">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>${digits}</tr></table>
    </td></tr>
    <tr><td colspan="5" style="padding:18px 32px 30px;text-align:center;font:400 14px/1.6 ${SANS};color:#a7a3b5;">
      It works once and expires in <strong style="color:${PAPER};">${minutes} minutes</strong>.<br>
      Never share it. We will never ask you for it.
    </td></tr>
    <tr><td colspan="5" style="background:${PAPER};padding:18px 32px;text-align:center;font:400 12px/1.6 ${SANS};color:${MUTE};">
      Didn't ask for this? Ignore this email. No one gets in without the code.<br>
      <a href="${esc(appUrl)}" style="color:${INK};text-decoration:none;font-weight:600;">${site}</a>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
  const text = `listiegram · Consume. Curate. Share.\n\nYour sign-in code: ${code}\n\nIt works once and expires in ${minutes} minutes. Never share it.\n\nDidn't ask for this? You can ignore this email.\n\n${appUrl}`;
  return { subject: `${code} is your Listiegram code`, html, text };
}

export async function sendEmail(env: Env, to: string, mail: { subject: string; html: string; text: string }) {
  if (!env.RESEND_API_KEY) throw new HttpError(503, 'Email is not set up yet', 'email_not_configured');
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: env.EMAIL_FROM, to, ...mail }),
  });
  if (!res.ok) { console.error('resend', res.status, await res.text().catch(() => '')); throw new HttpError(502, 'Could not send the email', 'email_failed'); }
}
