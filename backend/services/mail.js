'use strict';

const nodemailer = require('nodemailer');
const { Op } = require('sequelize');
const { EmailOutbox, User, sequelize } = require('../models');
const notifications = require('./notifications');
const renderMail = require('./mailTemplate');
const verification = require('./emailVerification');
const supportEmail = 'max.kozlovsky.it@gmail.com';
const labels = {
  ru: {
    email_verification: 'Подтвердите адрес электронной почты',
    verification_prompt:
      'Откройте Lumio и введите пароль, указанный при регистрации. Ссылка действует 24 часа.',
    confirmEmail: 'Подтвердить почту',
    booking_requested: 'Новая заявка на занятие',
    booking_resolved: 'Решение по заявке',
    lesson_changed: 'Изменение занятия',
    material_added: 'Новые материалы занятия',
    chat_unread: 'Непрочитанные сообщения занятия',
    account_changed: 'Изменение вашего аккаунта',
    accepted: 'Заявка одобрена.',
    rejected: 'Заявка отклонена.',
    created: 'Занятие запланировано.',
    updated: 'Данные занятия изменены.',
    cancelled: 'Занятие отменено.',
    done: 'Занятие завершено.',
    registered: 'Добро пожаловать в Lumio.',
    mfa_enabled: 'Включена защита Authenticator.',
    recovery_updated: 'Обновлены резервные коды Authenticator.',
    role_updated: 'Администратор изменил роль или доступ вашего аккаунта.',
    open: 'Открыть в Lumio',
    footer:
      'Это служебное уведомление Lumio. Если действие вам неизвестно, свяжитесь с владельцем проекта.',
  },
  en: {
    email_verification: 'Confirm your email address',
    verification_prompt:
      'Open Lumio and enter the password you chose during registration. The link expires in 24 hours.',
    confirmEmail: 'Confirm email',
    booking_requested: 'New lesson request',
    booking_resolved: 'Lesson request decision',
    lesson_changed: 'Lesson update',
    material_added: 'New lesson materials',
    chat_unread: 'Unread lesson messages',
    account_changed: 'Account update',
    accepted: 'Your request was accepted.',
    rejected: 'Your request was declined.',
    created: 'A lesson has been scheduled.',
    updated: 'Lesson details have changed.',
    cancelled: 'The lesson was cancelled.',
    done: 'The lesson is complete.',
    registered: 'Welcome to Lumio.',
    mfa_enabled: 'Authenticator protection has been enabled.',
    recovery_updated: 'Authenticator recovery codes have been replaced.',
    role_updated: 'An administrator changed your account role or access.',
    open: 'Open in Lumio',
    footer:
      'This is a Lumio service notification. If you did not expect this change, contact the project owner.',
  },
  be: {
    email_verification: 'Пацвердзіце адрас электроннай пошты',
    verification_prompt:
      'Адкрыйце Lumio і ўвядзіце пароль, пазначаны пры рэгістрацыі. Спасылка дзейнічае 24 гадзіны.',
    confirmEmail: 'Пацвердзіць пошту',
    booking_requested: 'Новая заяўка на занятак',
    booking_resolved: 'Рашэнне па заяўцы',
    lesson_changed: 'Змяненне занятку',
    material_added: 'Новыя матэрыялы занятку',
    chat_unread: 'Непрачытаныя паведамленні занятку',
    account_changed: 'Змяненне вашага акаўнта',
    accepted: 'Заяўка ўхвалена.',
    rejected: 'Заяўка адхілена.',
    created: 'Занятак запланаваны.',
    updated: 'Даныя занятку зменены.',
    cancelled: 'Занятак скасаваны.',
    done: 'Занятак завершаны.',
    registered: 'Вітаем у Lumio.',
    mfa_enabled: 'Уключана абарона Authenticator.',
    recovery_updated: 'Абноўлены рэзервовыя коды Authenticator.',
    role_updated: 'Адміністратар змяніў ролю або доступ вашага акаўнта.',
    open: 'Адкрыць у Lumio',
    footer:
      'Гэта службовае апавяшчэнне Lumio. Калі дзеянне вам невядома, звяжыцеся з уладальнікам праекта.',
  },
};

function configuration() {
  const { SMTP_HOST: host, SMTP_USER: user, SMTP_PASSWORD: pass } = process.env;
  if (!host || !user || !pass) return null;
  const port = Number(process.env.SMTP_PORT || 465);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid SMTP_PORT');
  const secure =
    process.env.SMTP_SECURE === undefined ? port === 465 : process.env.SMTP_SECURE === 'true';
  return {
    host,
    port,
    secure,
    requireTLS: true,
    auth: { user, pass },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    tls: { rejectUnauthorized: true },
  };
}

function message(job, user, context) {
  const locale = labels[user.locale] ? user.locale : 'ru';
  const text = labels[locale];
  const url = new URL(context.path, process.env.CLIENT_URL || 'http://localhost:5173');
  const zone = process.env.MAIL_TIME_ZONE || 'Europe/Minsk';
  const date = context.date
    ? new Intl.DateTimeFormat({ ru: 'ru-RU', en: 'en-GB', be: 'be-BY' }[locale], {
        dateStyle: 'long',
        timeStyle: 'short',
        timeZone: zone,
      }).format(new Date(context.date)) + ` (${zone})`
    : '';
  const title = text[job.kind] || text.account_changed;
  const action = text[context.action];
  const open = job.kind === verification.mode ? text.confirmEmail : text.open;
  return {
    from: process.env.SMTP_FROM || `Lumio <${process.env.SMTP_USER}>`,
    to: user.email,
    subject: `Lumio — ${title}`,
    text: [
      user.name,
      text[job.kind],
      action,
      context.topic,
      date,
      `${open}: ${url.href}`,
      text.footer,
      supportEmail,
    ]
      .filter(Boolean)
      .join('\n\n'),
    html: renderMail({
      locale,
      title,
      name: user.name,
      action,
      topic: context.topic,
      date,
      url: url.href,
      open,
      footer: text.footer,
      supportEmail,
    }),
    messageId: `<lumio-notification-${job.id}@${(process.env.SMTP_USER || '').split('@')[1] || 'lumio.local'}>`,
    headers: { 'Auto-Submitted': 'auto-generated' },
  };
}

async function deliverOne(transport) {
  const job = await sequelize.transaction(async (transaction) => {
    const row = await EmailOutbox.findOne({
      where: {
        status: { [Op.in]: ['pending', 'sending'] },
        nextAttemptAt: { [Op.lte]: new Date() },
      },
      order: [
        ['nextAttemptAt', 'ASC'],
        ['id', 'ASC'],
      ],
      transaction,
      lock: transaction.LOCK.UPDATE,
      skipLocked: true,
    });
    if (!row) return null;
    await row.update(
      {
        status: 'sending',
        attempts: row.attempts + 1,
        nextAttemptAt: new Date(Date.now() + 300000),
      },
      { transaction }
    );
    return row;
  });
  if (!job) return false;
  try {
    let delivery;
    if (job.kind === verification.mode) delivery = await verification.delivery(job);
    else {
      const user = await User.findByPk(job.recipientId);
      const context = await notifications.deliveryContext(job, user);
      if (context) delivery = { user, context };
    }
    if (!delivery) {
      await job.update({ status: 'skipped', lastError: null });
      return true;
    }
    const receipt = await transport.sendMail(message(job, delivery.user, delivery.context));
    if (!receipt.accepted?.length)
      throw Object.assign(new Error('Recipient rejected'), { code: 'EENVELOPE' });
    await job.update({ status: 'sent', sentAt: new Date(), lastError: null });
  } catch (error) {
    const category = /^[A-Z0-9_]{1,40}$/.test(error.code || '') ? error.code : 'DELIVERY_FAILED';
    await job.update({
      status: job.attempts >= 8 ? 'failed' : 'pending',
      lastError: category,
      nextAttemptAt: new Date(Date.now() + Math.min(3600000, 30000 * 2 ** (job.attempts - 1))),
    });
  }
  return true;
}

function start() {
  const config = configuration();
  if (!config) return async () => {};
  const transport = nodemailer.createTransport(config);
  let stopping = false;
  let pending;
  const tick = () => {
    if (pending || stopping) return;
    pending = (async () => {
      await prune();
      for (let count = 0; count < 5 && !stopping; count++)
        if (!(await deliverOne(transport))) break;
    })()
      .catch(() => console.error('Email queue processing failed'))
      .finally(() => {
        pending = undefined;
      });
  };
  const timer = setInterval(tick, 15000);
  timer.unref();
  tick();
  return async () => {
    stopping = true;
    clearInterval(timer);
    await pending;
    transport.close();
  };
}

async function prune() {
  await verification.prune();
  await EmailOutbox.destroy({
    where: {
      status: { [Op.in]: ['sent', 'skipped'] },
      updatedAt: { [Op.lt]: new Date(Date.now() - 90 * 86400000) },
    },
  });
}

module.exports = { configuration, message, deliverOne, start, prune };
