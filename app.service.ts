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
    const url = new URL(req.originalUrl, origin);
    let response: globalThis.Response;
    try {
      response = await fetch(url, {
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
    const bytes = Buffer.from(await response.arrayBuffer());
    if (response.ok && req.method === 'GET' && type?.includes('application/json')) {
      const payload = JSON.parse(bytes.toString('utf8')) as unknown;
      if (backend === 'posts') {
        res.json(await this.withAuthors(payload));
        return;
      }
      if (backend === 'users' && /^\/api\/users\/[0-9a-f-]{36}$/.test(url.pathname)) {
        const user = payload as Record<string, unknown>;
        const postsUrl = new URL('/api/posts/count', process.env.GATEWAY_POSTS_URL ?? 'http://127.0.0.1:3002');
        postsUrl.searchParams.set('authorId', String(user.id));
        try {
          const result = await (await fetch(postsUrl, { signal: AbortSignal.timeout(3000) })).json() as { count: number };
          res.json({ ...user, publicationsCount: result.count });
          return;
        } catch { /* User details remain available when posts is offline. */ }
      }
    }
    res.send(bytes);
  }

  private async withAuthors(payload: unknown): Promise<unknown> {
    const posts = Array.isArray(payload) ? payload : [payload];
    if (!posts.every((post) => post && typeof post === 'object' && 'authorId' in post)) return payload;
    const origin = process.env.GATEWAY_USERS_URL ?? 'http://127.0.0.1:3000';
    const authorIds = [...new Set(posts.map((post) => String(post.authorId)))];
    const authors = new Map(await Promise.all(authorIds.map(async (id) => {
      try {
        const response = await fetch(new URL(`/api/users/${id}`, origin), { signal: AbortSignal.timeout(3000) });
        return [id, response.ok ? await response.json() : null] as const;
      } catch { return [id, null] as const; }
    })));
    const enriched = posts.map((post) => ({ ...post, author: authors.get(String(post.authorId)) }));
    return Array.isArray(payload) ? enriched : enriched[0];
  }
}

