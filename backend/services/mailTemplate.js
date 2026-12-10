'use strict';

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => entities[char]);

module.exports = function renderMail({
  locale,
  title,
  name,
  action,
  topic,
  date,
  url,
  open,
  footer,
  supportEmail,
}) {
  const details =
    topic || date
      ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:separate;table-layout:fixed;margin:24px 0 0">
         <tr><td bgcolor="#f7eddf" style="padding:16px 18px;border-left:4px solid #c67139;border-radius:8px;color:#201e1d;overflow-wrap:anywhere;word-break:break-word">
           ${topic ? `<p style="margin:0;font-size:18px;line-height:26px;font-weight:bold">${escape(topic)}</p>` : ''}
           ${date ? `<p style="margin:${topic ? '6px' : '0'} 0 0;font-size:14px;line-height:21px;color:#645c50">${escape(date)}</p>` : ''}
         </td></tr>
       </table>`
      : '';

  return `<!doctype html>
<html lang="${escape(locale)}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(title)}</title></head>
<body style="margin:0;background:#f5ead8;color:#201e1d;font-family:Arial,sans-serif">
  <div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all">${escape(action || topic || title)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#f5ead8">
    <tr><td align="center" style="padding:32px 12px">
      <!--[if mso]><table role="presentation" width="560" align="center"><tr><td><![endif]-->
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;border-collapse:separate;table-layout:fixed">
        <tr><td bgcolor="#201e1d" style="padding:17px 24px;border-radius:14px 14px 0 0;color:#ffdfc8;font: bold 26px/32px Georgia,serif">Lumio</td></tr>
        <tr><td bgcolor="#fffaf4" style="padding:24px;border:1px solid #e6d7c3;border-top:0;border-radius:0 0 14px 14px;overflow-wrap:anywhere;word-break:break-word">
          ${name ? `<p style="margin:0 0 8px;color:#645c50;font-size:15px;line-height:22px">${escape(name)}</p>` : ''}
          <h1 style="margin:0;color:#201e1d;font:bold 29px/35px Georgia,serif">${escape(title)}</h1>
          ${action ? `<p style="margin:12px 0 0;color:#40382f;font-size:16px;line-height:24px">${escape(action)}</p>` : ''}
          ${details}
          <table role="presentation" cellspacing="0" cellpadding="0" style="margin:24px 0 0">
            <tr><td bgcolor="#934720" style="border-radius:8px;mso-padding-alt:12px 20px">
              <a href="${escape(url)}" style="display:inline-block;padding:12px 20px;color:#ffffff;font-size:15px;line-height:21px;font-weight:bold;text-decoration:none;mso-padding-alt:0">${escape(open)}</a>
            </td></tr>
          </table>
        </td></tr>
        <tr><td style="padding:16px 12px 0;color:#645c50;font-size:13px;line-height:20px;overflow-wrap:anywhere;word-break:break-word">
          ${escape(footer)}<br><a href="mailto:${escape(supportEmail)}" style="color:#713415">${escape(supportEmail)}</a>
        </td></tr>
      </table>
      <!--[if mso]></td></tr></table><![endif]-->
    </td></tr>
  </table>
</body>
</html>`;
};
