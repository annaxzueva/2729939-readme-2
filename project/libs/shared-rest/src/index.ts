import {
  createParamDecorator, ExecutionContext, Injectable, Type, UnauthorizedException, ValidationPipe,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { Request } from 'express';

function jwt() {
  const secret = process.env.README_JWT_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error('Set README_JWT_SECRET to at least 32 bytes');
  }
  return new JwtService({ secret });
}

export function issueToken(userId: string) {
  return jwt().signAsync({ sub: userId }, { algorithm: 'HS256', expiresIn: '1h' });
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
    const verifier = jwt();
    try {
      const payload = await verifier.verifyAsync<{ sub: string }>(token, { algorithms: ['HS256'] });
      request.userId = payload.sub;
      return true;
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
  }
}

export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext) =>
  ctx.switchToHttp().getRequest<AuthenticatedRequest>().userId,
);

export async function serve(module: Type, title: string, defaultPort: number) {
  const app = await NestFactory.create(module);
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  const config = new DocumentBuilder().setTitle(title).setVersion('0.1').addBearerAuth().build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, config));
  await app.listen(Number(process.env.PORT ?? defaultPort), '127.0.0.1');
}

