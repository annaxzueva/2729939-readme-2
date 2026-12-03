import {
  ArgumentsHost, BadRequestException, Body, Catch, ConflictException, Controller, Delete,
  ExceptionFilter, Get, HttpCode, HttpException, Module, Param, Patch, Post, Put, Query, Req,
  StreamableFile, UnauthorizedException, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiQuery, DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { call, env, main } from '../../libs/core/runtime';

type Identity = { sub: string; email: string };
type AuthUser = { id: string; email: string };
type Authored = { authorId: string };

let jwt: JwtService;

async function viewer(request: Request, required: true): Promise<string>;
async function viewer(request: Request, required?: false): Promise<string | undefined>;
async function viewer(request: Request, required = false) {
  const header = request.headers.authorization;
  if (!header && !required) return undefined;
  const token = /^Bearer ([^ ]+)$/i.exec(header ?? '')?.[1];
  if (!token) throw new UnauthorizedException('Bearer token required');
  try {
    const identity = await jwt.verifyAsync<Identity>(token, { algorithms: ['HS256'] });
    return identity.sub;
  } catch {
    throw new UnauthorizedException('Invalid or expired token');
  }
}

async function authors<T extends Authored>(items: T[]) {
  if (!items.length) return [];
  const users = await call<AuthUser[]>('users', 'users.authors', [...new Set(items.map(({ authorId }) => authorId))]);
  const byId = new Map(users.map((user) => [user.id, user]));
  return items.map((item) => ({ ...item, author: byId.get(item.authorId) ?? null }));
}

function PostFilters() {
  return (target: object, key: string, descriptor: PropertyDescriptor) => {
    ApiQuery({ name: 'page', required: false, type: Number })(target, key, descriptor);
    ApiQuery({ name: 'authorId', required: false, type: String })(target, key, descriptor);
    ApiQuery({ name: 'type', required: false, enum: ['text', 'video', 'quote', 'photo', 'link'] })(target, key, descriptor);
    ApiQuery({ name: 'tag', required: false, type: String })(target, key, descriptor);
    ApiQuery({ name: 'sort', required: false, enum: ['date', 'likes', 'comments', 'popularity'] })(target, key, descriptor);
  };
}

const string = { type: 'string' as const };
const binary = { ...string, format: 'binary' };
const credentials = { email: { ...string, format: 'email' }, password: { ...string, minLength: 6, maxLength: 12 } };
const postShapes = {
  video: { title: string, url: string },
  text: { title: string, summary: string, text: string },
  quote: { quote: string, quoteAuthor: string },
  photo: { imageId: { ...string, format: 'uuid' } },
  link: { url: string },
};
const postBody = {
  oneOf: Object.entries(postShapes).map(([type, fields]) => ({
    type: 'object' as const,
    required: ['type', ...Object.keys(fields)],
    properties: {
      type: { ...string, enum: [type] }, ...fields,
      ...(type === 'link' ? { description: { ...string, maxLength: 300 } } : {}),
      tags: { type: 'array' as const, items: string, maxItems: 8 },
    },
  })),
};

@Catch()
class HttpErrors implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    if (error instanceof HttpException) {
      response.status(error.getStatus()).json(error.getResponse());
      return;
    }
    const remote = error as { status?: number; message?: string; errors?: unknown; code?: string; name?: string };
    if (remote?.status && Number.isInteger(remote.status) && remote.status >= 400 && remote.status < 500) {
      response.status(remote.status).json({ statusCode: remote.status, message: remote.message, errors: remote.errors });
      return;
    }
    const unavailable = ['ECONNREFUSED', 'ECONNRESET', 'EPIPE'].includes(remote?.code ?? '') || remote?.name === 'TimeoutError';
    console.error(remote?.code ?? remote?.name ?? 'Unexpected service error');
    const statusCode = unavailable ? 503 : 500;
    response.status(statusCode).json({ statusCode, message: unavailable ? 'Service unavailable' : 'Internal error' });
  }
}

@Controller()
class GatewayController {
  @Post('auth/register')
  @UseInterceptors(FileInterceptor('avatar', { limits: { fileSize: 500 * 1024, files: 1 } }))
  @ApiConsumes('application/json', 'multipart/form-data')
  @ApiBody({ schema: { type: 'object', required: ['email', 'name', 'password'],
    properties: { ...credentials, name: string, avatar: binary } } })
  async register(@Req() request: Request, @Body() body: Record<string, unknown>, @UploadedFile() file?: { buffer: Buffer }) {
    if (await viewer(request)) throw new ConflictException('Already authenticated');
    const payload = { email: body?.email, password: body?.password, name: body?.name };
    const avatar = file
      ? await call<{ id: string }>('media', 'media.upload', { encoded: file.buffer.toString('base64'), kind: 'avatar' })
      : undefined;
    try {
      return await call('users', 'users.register', { ...payload, avatarId: avatar?.id });
    } catch (error) {
      if (avatar && [400, 409].includes((error as { status?: number }).status ?? 0)) {
        await call('media', 'media.deleteAvatar', avatar.id).catch(() => undefined);
      }
      throw error;
    }
  }

  @Post('auth/login')
  @HttpCode(200)
  @ApiBody({ schema: { type: 'object', required: ['email', 'password'], properties: credentials } })
  async login(@Body() body: unknown) {
    const user = await call<AuthUser>('users', 'users.login', body ?? {});
    return { accessToken: await jwt.signAsync({ sub: user.id, email: user.email }) };
  }

  @Patch('auth/password')
  @ApiBearerAuth()
  @ApiBody({ schema: { type: 'object', required: ['currentPassword', 'newPassword'],
    properties: { currentPassword: credentials.password, newPassword: credentials.password } } })
  async changePassword(@Req() request: Request, @Body() body: Record<string, unknown>) {
    return call('users', 'users.password', { ...body, userId: await viewer(request, true) });
  }

  @Get('users/:id')
  async profile(@Param('id') id: string) {
    const user = await call<AuthUser>('users', 'users.profile', id);
    return { ...user, postCount: await call<number>('posts', 'posts.count', id) };
  }

  @Put('users/:id/follow')
  @ApiBearerAuth()
  async follow(@Param('id') authorId: string, @Req() request: Request) {
    return call('users', 'users.follow', { authorId, userId: await viewer(request, true), active: true });
  }

  @Delete('users/:id/follow')
  @ApiBearerAuth()
  async unfollow(@Param('id') authorId: string, @Req() request: Request) {
    return call('users', 'users.follow', { authorId, userId: await viewer(request, true), active: false });
  }

  @Post('media/photos')
  @ApiBearerAuth()
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: 1024 * 1024, files: 1 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', required: ['photo'], properties: { photo: binary } } })
  async upload(@Req() request: Request, @UploadedFile() file?: { buffer: Buffer }) {
    const ownerId = await viewer(request, true);
    if (!file) throw new BadRequestException('photo file required');
    return call('media', 'media.upload', { encoded: file.buffer.toString('base64'), kind: 'photo', ownerId });
  }

  @Get('media/:id')
  async media(@Param('id') id: string) {
    const image = await call<{ mime: string; encoded: string }>('media', 'media.get', id);
    return new StreamableFile(Buffer.from(image.encoded, 'base64'), { type: image.mime });
  }

  @Post('posts')
  @ApiBearerAuth()
  @ApiBody({ schema: postBody })
  async create(@Req() request: Request, @Body() body: unknown) {
    return call('posts', 'posts.create', { authorId: await viewer(request, true), body: body ?? {} });
  }

  @Get('posts')
  @PostFilters()
  async list(@Query() query: unknown) {
    return authors(await call<Authored[]>('posts', 'posts.list', { query }));
  }

  @Get('posts/search')
  @ApiQuery({ name: 'q', required: true, type: String })
  async search(@Query('q') term?: string) {
    return authors(await call<Authored[]>('posts', 'posts.search', term ?? ''));
  }

  @Get('posts/drafts')
  @ApiBearerAuth()
  @PostFilters()
  async drafts(@Req() request: Request, @Query() query: unknown) {
    return authors(await call<Authored[]>('posts', 'posts.list', { query, draftAuthor: await viewer(request, true) }));
  }

  @Get('posts/feed')
  @ApiBearerAuth()
  @PostFilters()
  async feed(@Req() request: Request, @Query() query: unknown) {
    const id = await viewer(request, true);
    const follows = await call<string[]>('users', 'users.following', id);
    return authors(await call<Authored[]>('posts', 'posts.list', { query, feedAuthors: [id, ...follows] }));
  }

  @Get('posts/:id')
  async detail(@Param('id') id: string, @Req() request: Request) {
    const post = await call<Authored>('posts', 'posts.detail', { id, viewerId: await viewer(request) });
    return (await authors([post]))[0];
  }

  @Patch('posts/:id')
  @ApiBearerAuth()
  @ApiBody({ schema: { type: 'object', properties: {
    status: { ...string, enum: ['published', 'draft'] }, publishedAt: { ...string, format: 'date-time' },
    tags: { type: 'array', items: string }, type: { ...string, enum: Object.keys(postShapes) },
    title: string, url: string, summary: string, text: string, quote: string, quoteAuthor: string,
    imageId: string, description: string,
  } } })
  async edit(@Param('id') id: string, @Req() request: Request, @Body() body: unknown) {
    return call('posts', 'posts.edit', { id, authorId: await viewer(request, true), body: body ?? {} });
  }

  @Delete('posts/:id')
  @ApiBearerAuth()
  async remove(@Param('id') id: string, @Req() request: Request) {
    return call('posts', 'posts.delete', { id, authorId: await viewer(request, true) });
  }

  @Post('posts/:id/repost')
  @ApiBearerAuth()
  async repost(@Param('id') id: string, @Req() request: Request) {
    return call('posts', 'posts.repost', { id, authorId: await viewer(request, true) });
  }

  @Put('posts/:id/like')
  @ApiBearerAuth()
  async like(@Param('id') id: string, @Req() request: Request) {
    return call('posts', 'posts.like', { id, userId: await viewer(request, true), active: true });
  }

  @Delete('posts/:id/like')
  @ApiBearerAuth()
  async unlike(@Param('id') id: string, @Req() request: Request) {
    return call('posts', 'posts.like', { id, userId: await viewer(request, true), active: false });
  }

  @Get('posts/:id/comments')
  @ApiQuery({ name: 'page', required: false, type: Number })
  async comments(@Param('id') id: string, @Query('page') requestedPage?: string) {
    return authors(await call<Authored[]>('posts', 'posts.comments', { id, requestedPage }));
  }

  @Post('posts/:id/comments')
  @ApiBearerAuth()
  @ApiBody({ schema: { type: 'object', required: ['text'], properties: {
    text: { ...string, minLength: 10, maxLength: 300 },
  } } })
  async comment(@Param('id') id: string, @Req() request: Request, @Body('text') text: unknown) {
    return call('posts', 'posts.comment', { id, authorId: await viewer(request, true), text });
  }

  @Delete('comments/:id')
  @ApiBearerAuth()
  async deleteComment(@Param('id') id: string, @Req() request: Request) {
    return call('posts', 'posts.deleteComment', { id, authorId: await viewer(request, true) });
  }

  @Post('notifications/digest')
  @HttpCode(200)
  @ApiBearerAuth()
  async digest(@Req() request: Request) {
    await viewer(request, true);
    return call('mail', 'mail.send', {});
  }
}

@Module({ controllers: [GatewayController] })
class GatewayModule {}

main(async () => {
  const secret = env('JWT_SECRET');
  if (Buffer.byteLength(secret) < 32) throw new Error('JWT_SECRET must be at least 32 bytes');
  jwt = new JwtService({ secret, signOptions: { expiresIn: '1h', algorithm: 'HS256' } });
  const app = await NestFactory.create(GatewayModule);
  app.useGlobalFilters(new HttpErrors());
  app.enableShutdownHooks();
  const options = new DocumentBuilder().setTitle('Readme API').setVersion('1.0').addBearerAuth().build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, options));
  await app.listen(Number(process.env.PORT ?? 3000), process.env.GATEWAY_HOST ?? '127.0.0.1');
});

