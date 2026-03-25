require('dotenv').config();
const { Kafka } = require('kafkajs');
const nodemailer = require('nodemailer');

const brokers = (process.env.KAFKA_BROKERS || 'kafka:9092').split(',').map((b) => b.trim());
const topic = process.env.KAFKA_EMAIL_TOPIC || 'email.send';

const kafka = new Kafka({
  clientId: process.env.KAFKA_CLIENT_ID || 'send-email',
  brokers,
});

const consumer = kafka.consumer({
  groupId: process.env.KAFKA_GROUP_ID || 'send-email',
});

const smtpEnabled = Boolean(process.env.SMTP_HOST);
const transporter = smtpEnabled
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: String(process.env.SMTP_SECURE || 'false') === 'true',
      auth: process.env.SMTP_USER
        ? {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
          }
        : undefined,
    })
  : null;

const sendEmail = async (payload) => {
  if (!smtpEnabled) {
    console.log('[send-email] SMTP not configured. Payload:', payload.subject, payload.to);
    return;
  }

  await transporter.sendMail({
    from: process.env.EMAIL_FROM || 'ShortUrl <no-reply@shorturl.local>',
    to: payload.to,
    subject: payload.subject,
    text: payload.text,
    html: payload.html,
  });
};

const start = async () => {
  await consumer.connect();
  await consumer.subscribe({ topic, fromBeginning: false });

  await consumer.run({
    eachMessage: async ({ message }) => {
      const value = message.value?.toString();
      if (!value) return;

      let payload;
      try {
        payload = JSON.parse(value);
      } catch (err) {
        console.error('[send-email] Invalid JSON payload', err);
        return;
      }

      try {
        await sendEmail(payload);
        console.log('[send-email] Delivered:', payload.subject, '->', payload.to);
      } catch (err) {
        console.error('[send-email] Failed:', err.message || err);
        throw err;
      }
    },
  });

  console.log(`[send-email] Listening on topic ${topic}`);
};

start().catch((err) => {
  console.error('[send-email] Fatal error', err);
  process.exit(1);
});
