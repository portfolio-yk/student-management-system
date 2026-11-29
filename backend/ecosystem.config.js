module.exports = {
  apps: [
    {
      name:      'backend',
      script:    'server.js',
      instances: 'max',
      exec_mode: 'cluster',
      env: { NODE_ENV: 'production' },
    },
    {
      name:      'kafka-consumer',
      script:    'kafkaConsumer.js',
      instances: 1,
      exec_mode: 'fork',
      env: { NODE_ENV: 'production' },
    },
  ],
};
