import 'reflect-metadata';
import 'dotenv/config';
import { Type } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ClientProxyFactory, MicroserviceOptions, RpcException, Transport } from '@nestjs/microservices';
import { firstValueFrom, timeout } from 'rxjs';
import { Pool } from 'pg';
import { z } from 'zod';

const ports = { users: 4101, posts: 4102, media: 4103, mail: 4104 };
type Service = keyof typeof ports;

function endpoint(service: Service) {
  return {
    host: process.env[`${service.toUpperCase()}_HOST`] ?? '127.0.0.1',
    port: ports[service],
    maxBufferSize: 8 * 1024 * 1024,
  };
}

export function env(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Required environment variable: ${name}`);
  return value;
}

export function database(service: Service) {
  return new Pool({ connectionString: env(`${service.toUpperCase()}_DATABASE_URL`) });
}

export function fail(status: number, message: string): never {
  throw new RpcException({ status, message });
}

export function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new RpcException({
      status: 400,
      message: 'Validation failed',
      errors: result.error.issues.map(({ path, message }) => ({ field: path.join('.'), message })),
    });
  }
  return result.data;
}

export const uuid = z.uuid();
export const page = z.coerce.number().int().min(1).max(100000).default(1);

const clients = new Map<Service, ReturnType<typeof ClientProxyFactory.create>>();

export async function call<T>(service: Service, command: string, input: unknown): Promise<T> {
  let client = clients.get(service);
  if (!client) {
    client = ClientProxyFactory.create({ transport: Transport.TCP, options: endpoint(service) });
    clients.set(service, client);
  }
  return firstValueFrom(client.send<T>(command, input).pipe(timeout(command === 'mail.send' ? 120000 : 10000)));
}

export async function listen(service: Service, module: Type) {
  const app = await NestFactory.createMicroservice<MicroserviceOptions>(module, {
    transport: Transport.TCP,
    options: endpoint(service),
  });
  app.enableShutdownHooks();
  await app.listen();
}

export function main(start: () => Promise<unknown>) {
  start().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'Startup failed');
    process.exitCode = 1;
  });
}

