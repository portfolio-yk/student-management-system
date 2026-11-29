require('dotenv').config();
const { Kafka } = require('kafkajs');

const kafka = new Kafka({
  clientId: 'student-management',
  brokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(','),
  retry: { retries: 3 },
});

const producer = kafka.producer();
let connected = false;

async function connectProducer() {
  await producer.connect();
  connected = true;
  console.log('✅ Kafka 프로듀서 연결 성공');
}

async function publish(topic, payload) {
  if (!connected) return;
  await producer.send({
    topic,
    messages: [{ value: JSON.stringify(payload) }],
  }).catch(e => console.error(`Kafka publish 오류 [${topic}]:`, e.message));
}

module.exports = { kafka, connectProducer, publish };
