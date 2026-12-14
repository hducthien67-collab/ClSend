import nodemailer from 'nodemailer';

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method Not Allowed' });
  }

  try {
    const { email, code, username, durationMinutes = 15 } = req.body || {};
    if (!email || !code) {
      return res.status(400).json({ success: false, error: 'Thiếu địa chỉ email hoặc mã xác nhận.' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      return res.status(400).json({ success: false, error: 'Địa chỉ email không hợp lệ.' });
    }

    const senderName = process.env.SMTP_FROM_NAME || 'ClSend Security';
    const smtpHost = process.env.SMTP_HOST || 'smtp.gmail.com';
    const smtpPort = Number(process.env.SMTP_PORT) || 465;
    const smtpUser = process.env.GMAIL_USER || process.env.SMTP_USER || '';
    const smtpPass = (process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS || '').replace(/\s+/g, '');

    const nowFormatted = new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
    const expireTimeFormatted = new Date(Date.now() + Number(durationMinutes) * 60 * 1000).toLocaleString('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
    });

    const emailHtml = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Mã Xác Thực Bảo Mật ClSend</title>
</head>
<body style="margin:0;padding:0;background-color:#0b132b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f8fafc;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color:#0b132b;padding:30px 15px;">
    <tr>
      <td align="center">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width:580px;background-color:#0f172a;border-radius:16px;border:1px solid #1e293b;overflow:hidden;">
          <tr>
            <td style="padding:28px 28px 18px;background:linear-gradient(135deg,#064e3b 0%,#0f172a 100%);border-bottom:1px solid #1e293b;">
              <h1 style="margin:0;font-size:22px;font-weight:800;color:#34d399;">ClSend Security</h1>
              <p style="margin:4px 0 0;font-size:13px;color:#94a3b8;">Hệ Thống Xác Thực &amp; Bảo Mật ClSend</p>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <p style="margin:0 0 14px;font-size:15px;color:#e2e8f0;">
                Xin chào <strong style="color:#38bdf8;">${String(username || cleanEmail)}</strong>,
              </p>
              <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#cbd5e1;">
                Chúng tôi nhận được yêu cầu liên kết địa chỉ Gmail <strong style="color:#ffffff;">${cleanEmail}</strong> với tài khoản ClSend của bạn:
              </p>
              <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin:18px 0;">
                <tr>
                  <td align="center" style="background-color:#020617;border-radius:12px;border:2px dashed #10b981;padding:22px 15px;">
                    <div style="font-size:11px;text-transform:uppercase;letter-spacing:2px;color:#94a3b8;margin-bottom:8px;font-weight:700;">MÃ XÁC THỰC 6 CHỮ SỐ</div>
                    <div style="font-size:36px;font-weight:900;font-family:Courier,monospace;letter-spacing:8px;color:#34d399;">${String(code)}</div>
                  </td>
                </tr>
              </table>
              <p style="margin:16px 0 0;font-size:12px;color:#94a3b8;">
                Mã có hiệu lực trong ${durationMinutes} phút (tạo lúc ${nowFormatted}, hết hạn lúc ${expireTimeFormatted}). Không chia sẻ mã này cho bất kỳ ai.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

    let emailSentReal = false;
    let emailError: string | null = null;

    if (smtpUser && smtpPass) {
      try {
        const transporter = nodemailer.createTransport({
          service: 'gmail',
          host: smtpHost,
          port: smtpPort,
          secure: smtpPort === 465,
          auth: {
            user: smtpUser,
            pass: smtpPass,
          },
        });

        await transporter.sendMail({
          from: `"${senderName}" <${smtpUser}>`,
          to: cleanEmail,
          subject: `[ClSend Security] Mã xác nhận liên kết tài khoản: ${code}`,
          text: `Mã xác nhận bảo mật 6 chữ số của bạn là: ${code}. Mã có hiệu lực trong vòng ${durationMinutes} phút (hết hạn lúc ${expireTimeFormatted}).`,
          html: emailHtml,
        });

        emailSentReal = true;
      } catch (err: any) {
        emailError = err?.message || 'Gmail SMTP delivery failed';
      }
    }

    return res.status(200).json({
      success: true,
      sentTo: cleanEmail,
      isRealSmtp: emailSentReal,
      sender: smtpUser || null,
      emailError,
      expiresInMinutes: durationMinutes,
      message: emailSentReal
        ? `Mã xác nhận 6 số đã được gửi tới Gmail [${cleanEmail}]. Vui lòng kiểm tra hộp thư đến hoặc Spam!`
        : `Mã xác nhận 6 số đã được tạo cho [${cleanEmail}].`,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Lỗi khi gửi email xác thực.',
    });
  }
}
