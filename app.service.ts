import { BadGatewayException, Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';

@Injectable()
export class AppService {
  async forward(backend: 'users' | 'posts' | 'media', req: Request, res: Response): Promise<void> {
    const origin = {
      users: process.env.GATEWAY_USERS_URL ?? 'http://127.0.0.1:3000',
      posts: process.env.GATEWAY_POSTS_URL ?? 'http://127.0.0.1:3002',
      media: process.env.GATEWAY_MEDIA_URL ?? 'http://127.0.0.1:3003',
    }[backend];
    const headers: Record<string, string> = {};
    if (req.headers.authorization) headers.authorization = req.headers.authorization;
    if (req.headers['content-type']) headers['content-type'] = req.headers['content-type'];
    const multipart = req.headers['content-type']?.startsWith('multipart/form-data');
    const hasBody = !['GET', 'HEAD'].includes(req.method);
    let response: globalThis.Response;
    try {
      response = await fetch(new URL(req.originalUrl, origin), {
        method: req.method, headers,
        body: !hasBody ? undefined : multipart ? req : JSON.stringify(req.body ?? {}),
        ...(multipart ? { duplex: 'half' } : {}),
        signal: AbortSignal.timeout(10000),
      } as RequestInit);
    } catch {
      throw new BadGatewayException(`${backend} service unavailable`);
    }
    res.status(response.status);
    const type = response.headers.get('content-type');
    if (type) res.setHeader('content-type', type);
    if (response.status === 204 || response.status === 304) { res.end(); return; }
    res.send(Buffer.from(await response.arrayBuffer()));
  }
}

