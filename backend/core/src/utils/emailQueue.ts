const { Kafka } = require('kafkajs');

let producer;

const getProducer = async () => {
  if (!process.env.KAFKA_BROKERS) return null;
  if (producer) return producer;

  const kafka = new Kafka({
    clientId: process.env.KAFKA_CLIENT_ID || 'shorturl-api',
    brokers: process.env.KAFKA_BROKERS.split(',').map((b) => b.trim()),
  });

  producer = kafka.producer();
  await producer.connect();
  return producer;
};

const enqueueEmail = async (payload) => {
  if (!process.env.KAFKA_BROKERS) {
    console.log('[email] Kafka disabled; skipping send:', payload.subject);
    return { skipped: true };
  }

  const producerInstance = await getProducer();
  await producerInstance.send({
    topic: process.env.KAFKA_EMAIL_TOPIC || 'email.send',
    messages: [
      {
        key: payload.to,
        value: JSON.stringify(payload),
      },
    ],
  });
  return { queued: true };
};

module.exports = { enqueueEmail };
