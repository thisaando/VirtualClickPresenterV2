require('dotenv').config();
const nodemailer = require('nodemailer');

/**
 * VirtualClicker Email Service
 * Handles sending password reset codes and account notifications.
 * Supports SMTP (e.g. Gmail, Mailtrap, Brevo) with an automatic development fallback.
 */

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;

  const host = process.env.SMTP_HOST || '';
  const user = process.env.SMTP_USER || '';
  const pass = process.env.SMTP_PASS || '';
  const port = parseInt(process.env.SMTP_PORT, 10) || 587;
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;

  if (host && user && pass) {
    transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass }
    });
    return transporter;
  }

  // Jika SMTP_SERVICE=gmail
  if (process.env.SMTP_SERVICE && user && pass) {
    transporter = nodemailer.createTransport({
      service: process.env.SMTP_SERVICE,
      auth: { user, pass }
    });
    return transporter;
  }

  return null;
}

/**
 * Kirim email berisi kode verifikasi 6 digit untuk reset kata sandi
 * @param {string} toEmail - Alamat email tujuan
 * @param {string} username - Nama pengguna
 * @param {string} resetCode - Kode verifikasi 6 digit
 */
async function sendPasswordResetCode(toEmail, username, resetCode) {
  const mailTransporter = getTransporter();
  const fromAddress = process.env.SMTP_FROM || `"VirtualClicker Security" <${process.env.SMTP_USER || 'no-reply@virtualclicker.local'}>`;

  const htmlContent = `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8">
    <style>
      body {
        margin: 0;
        padding: 0;
        background-color: #FBF9F5;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
        color: #4A5240;
      }
      .email-wrapper {
        max-width: 580px;
        margin: 30px auto;
        background: #FFFFFF;
        border: 1px solid #D8CFC4;
        border-radius: 16px;
        overflow: hidden;
        box-shadow: 0 4px 20px rgba(74, 82, 64, 0.08);
      }
      .email-header {
        background: #F4F0E8;
        padding: 24px 32px;
        border-bottom: 1px solid #D8CFC4;
        text-align: center;
      }
      .brand-title {
        font-size: 20px;
        font-weight: 800;
        color: #4A5240;
        letter-spacing: -0.02em;
      }
      .email-body {
        padding: 36px 32px;
      }
      .greeting {
        font-size: 18px;
        font-weight: 700;
        color: #272C21;
        margin-bottom: 12px;
      }
      .desc {
        font-size: 14px;
        line-height: 1.6;
        color: #6B7462;
        margin-bottom: 24px;
      }
      .code-container {
        text-align: center;
        background: #F4F0E8;
        border: 1px solid #D8CFC4;
        border-radius: 12px;
        padding: 20px;
        margin: 24px 0;
      }
      .code-label {
        font-size: 11px;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.1em;
        color: #8E9785;
        margin-bottom: 6px;
      }
      .code-value {
        font-size: 36px;
        font-weight: 800;
        font-family: 'Courier New', Courier, monospace;
        letter-spacing: 8px;
        color: #4A5240;
      }
      .warning-box {
        background: #FCF6EA;
        border-left: 4px solid #B27B22;
        padding: 12px 16px;
        border-radius: 6px;
        font-size: 12px;
        color: #7A5314;
        line-height: 1.5;
        margin-top: 24px;
      }
      .email-footer {
        background: #FAF8F5;
        border-top: 1px solid #EBE5DC;
        padding: 18px 32px;
        text-align: center;
        font-size: 11px;
        color: #8E9785;
      }
    </style>
  </head>
  <body>
    <div class="email-wrapper">
      <div class="email-header">
        <div class="brand-title">VirtualClicker Security</div>
      </div>
      <div class="email-body">
        <div class="greeting">Halo, ${username}!</div>
        <p class="desc">
          Kami menerima permintaan untuk mereset kata sandi akun VirtualClicker Anda. 
          Gunakan kode verifikasi berikut sebagai kartu akses pemulihan kata sandi Anda:
        </p>
        <div class="code-container">
          <div class="code-label">KODE VERIFIKASI RESET PASSWORD</div>
          <div class="code-value">${resetCode}</div>
        </div>
        <div class="warning-box">
          <strong>⚠️ Perhatian Keamanan:</strong><br>
          • Kode akses ini hanya berlaku selama <strong>15 menit</strong>.<br>
          • Jangan bagikan kode ini kepada siapa pun demi keamanan akun Anda.<br>
          • Jika Anda tidak pernah meminta penggantian sandi, abaikan email ini.
        </div>
      </div>
      <div class="email-footer">
        © 2026 VirtualClicker • Sistem Pengendali Presentasi Cerdas Terenkripsi
      </div>
    </div>
  </body>
  </html>
  `;

  if (mailTransporter) {
    try {
      const info = await mailTransporter.sendMail({
        from: fromAddress,
        to: toEmail,
        subject: `[VirtualClicker] Kode Akses Reset Kata Sandi Anda: ${resetCode}`,
        text: `Halo ${username},\n\nKode verifikasi reset kata sandi akun VirtualClicker Anda adalah: ${resetCode}\n\nKode ini berlaku selama 15 menit. Jangan berikan kode ini kepada siapa pun.`,
        html: htmlContent
      });

      console.log(`[EMAIL] ✉️ Email reset sandi terkirim ke: ${toEmail} (MessageId: ${info.messageId})`);
      return { success: true, mode: 'smtp', messageId: info.messageId };
    } catch (err) {
      console.warn(`[EMAIL] ⚠️ Gagal mengirim email via SMTP (${err.message}). Beralih ke fallback terminal.`);
    }
  }

  // Fallback Development Mode (Saat SMTP belum dikonfigurasi di .env)
  console.log('\n=======================================================');
  console.log('✉️  [SIMULASI EMAIL TERKIRIM - MODE PENGEMBANGAN]');
  console.log(`👤 Penerima  : ${username} (${toEmail})`);
  console.log(`🔑 Kode Reset: ${resetCode} (Berlaku 15 Menit)`);
  console.log('💡 Tip: Tambahkan SMTP_USER & SMTP_PASS di .env untuk kirim nyata ke inbox');
  console.log('=======================================================\n');

  return { 
    success: true, 
    mode: 'simulation',
    previewCode: resetCode,
    note: 'SMTP belum dikonfigurasi di .env. Kode reset ditampilkan di server terminal untuk testing.' 
  };
}

module.exports = {
  sendPasswordResetCode,
  getTransporter
};
