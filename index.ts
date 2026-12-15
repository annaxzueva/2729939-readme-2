import {
  createParamDecorator, ExecutionContext, Injectable, Type, UnauthorizedException, ValidationPipe,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { Request } from 'express';
import { attachRabbit } from './rmq';

function jwt() {
  const secret = process.env.README_JWT_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error('Set README_JWT_SECRET to at least 32 bytes');
  }
  return new JwtService({ secret });
}

type TokenUse = 'access' | 'refresh';

export async function issueTokens(userId: string) {
  const signer = jwt();
  const [accessToken, refreshToken] = await Promise.all([
    signer.signAsync({ sub: userId, tokenUse: 'access' }, { algorithm: 'HS256', expiresIn: '1h' }),
    signer.signAsync({ sub: userId, tokenUse: 'refresh' }, { algorithm: 'HS256', expiresIn: '7d' }),
  ]);
  return { accessToken, refreshToken };
}

export async function verifyToken(token: string, use: TokenUse) {
  const verifier = jwt();
  try {
    const payload = await verifier.verifyAsync<{ sub: string; tokenUse: TokenUse }>(token, { algorithms: ['HS256'] });
    if (payload.tokenUse !== use || typeof payload.sub !== 'string') throw new UnauthorizedException();
    return payload.sub;
  } catch {
    throw new UnauthorizedException('Invalid or expired token');
  }
}

interface AuthenticatedRequest extends Request {
  userId?: string;
}

@Injectable()
export class AuthGuard {
  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = /^Bearer (\S+)$/i.exec(request.headers.authorization ?? '')?.[1];
    if (!token) throw new UnauthorizedException('Bearer token required');
    request.userId = await verifyToken(token, 'access');
    return true;
  }
}

export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext) =>
  ctx.switchToHttp().getRequest<AuthenticatedRequest>().userId,
);

export async function serve(module: Type, title: string, defaultPort: number, queue?: string) {
  const app = await NestFactory.create(module);
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  const config = new DocumentBuilder().setTitle(title).setVersion('0.1').addBearerAuth().build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, config));
  const rabbit = process.env.README_RMQ_URL;
  if (queue && rabbit) {
    attachRabbit(app, queue, rabbit);
    await app.init();
    await app.startAllMicroservices();
  }
  app.enableShutdownHooks();
  await app.listen(Number(process.env.PORT ?? defaultPort), '127.0.0.1');
}

