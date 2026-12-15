import type { INestApplication } from '@nestjs/common';
import { ClientProxyFactory, RmqOptions, Transport } from '@nestjs/microservices';

export const queues = { users: 'readme.users', posts: 'readme.posts', mail: 'readme.mail' } as const;

export function rabbitUrl() {
  const url = process.env.README_RMQ_URL;
  if (!url) throw new Error('Set README_RMQ_URL');
  return url;
}

function config(url: string, queue: string): RmqOptions {
  return {
    transport: Transport.RMQ,
    options: {
      urls: [url], queue, persistent: true,
      queueOptions: { durable: true, ...(queue === queues.mail && { arguments: { 'x-single-active-consumer': true } }) },
    },
  };
}

export function client(queue: string) {
  return ClientProxyFactory.create(config(rabbitUrl(), queue));
}

export function attachRabbit(app: INestApplication, queue: string, url: string) {
  const connection = config(url, queue);
  app.connectMicroservice<RmqOptions>({
    ...connection, options: { ...connection.options, noAck: queue !== queues.mail, prefetchCount: 1 },
  });
}

