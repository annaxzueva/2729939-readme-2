import {
  applyDecorators, Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AuthGuard, CurrentUser } from '../../../../libs/shared-rest/src';
import { AppService } from './app.service';
import { commentQuery, commentSchema, createSchema, patchSchema, PostQuery, querySchema, SchemaPipe, searchSchema } from './post.dto';

const Authorized = () => applyDecorators(UseGuards(AuthGuard), ApiBearerAuth());
const string = { type: 'string' as const };
const variants = {
  video: ['title', 'url'], text: ['title', 'summary', 'text'], quote: ['quote', 'author'],
  photo: ['imageId'], link: ['url'],
};
const postBody = {
  oneOf: Object.entries(variants).map(([type, fields]) => ({
    type: 'object' as const,
    required: ['type', ...fields],
    properties: {
      type: { ...string, enum: [type] },
      ...Object.fromEntries(fields.map((field) => [field, string])),
      ...(type === 'link' ? { description: string } : {}),
      status: { ...string, enum: ['published', 'draft'] },
      tags: { type: 'array' as const, items: string, maxItems: 8 },
    },
  })),
};

function Filters() {
  return applyDecorators(
    ApiQuery({ name: 'authorId', required: false, type: String }),
    ApiQuery({ name: 'type', required: false, enum: Object.keys(variants) }),
    ApiQuery({ name: 'tag', required: false, type: String }),
    ApiQuery({ name: 'sort', required: false, enum: ['date', 'likes', 'comments', 'popularity'] }),
    ApiQuery({ name: 'page', required: false, type: Number, schema: { minimum: 1, default: 1 } }),
    ApiQuery({ name: 'limit', required: false, schema: { type: 'integer', minimum: 1, maximum: 25, default: 25 } }),
  );
}

@ApiTags('Posts')
@Controller('posts')
export class AppController {
  constructor(private readonly posts: AppService) {}

  @Get('count')
  @ApiQuery({ name: 'authorId', required: true, type: String })
  count(@Query('authorId', ParseUUIDPipe) authorId: string) {
    return { count: this.posts.countByAuthor(authorId) };
  }

  @Get()
  @Filters()
  list(@Query(new SchemaPipe(querySchema)) query: PostQuery) {
    return this.posts.list(query);
  }

  @Get('drafts')
  @Filters()
  @Authorized()
  drafts(@CurrentUser() userId: string, @Query(new SchemaPipe(querySchema)) query: PostQuery) {
    return this.posts.list(query, userId);
  }

  @Get('search')
  @ApiQuery({ name: 'q', type: String })
  search(@Query('q', new SchemaPipe(searchSchema)) query: string) {
    return this.posts.search(query);
  }

  @Post()
  @Authorized()
  @ApiBody({ schema: postBody })
  create(@CurrentUser() userId: string, @Body(new SchemaPipe(createSchema)) body: unknown) {
    return this.posts.create(userId, body);
  }

  @Get(':id')
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.posts.detail(id);
  }

  @Patch(':id')
  @Authorized()
  @ApiBody({ schema: { type: 'object', additionalProperties: true,
    example: { status: 'draft', tags: ['nestjs'], publishedAt: '2026-01-02T10:00:00Z' } } })
  edit(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() userId: string, @Body(new SchemaPipe(patchSchema)) body: unknown) {
    return this.posts.edit(id, userId, body);
  }

  @Delete(':id')
  @Authorized()
  @HttpCode(204)
  delete(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() userId: string) {
    return this.posts.delete(id, userId);
  }

  @Post(':id/repost')
  @Authorized()
  repost(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() userId: string) {
    return this.posts.repost(id, userId);
  }

  @Put(':id/like')
  @Authorized()
  like(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() userId: string) {
    return this.posts.setLike(id, userId, true);
  }

  @Delete(':id/like')
  @Authorized()
  unlike(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() userId: string) {
    return this.posts.setLike(id, userId, false);
  }

  @Get(':id/comments')
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, schema: { type: 'integer', minimum: 1, maximum: 50, default: 50 } })
  comments(@Param('id', ParseUUIDPipe) id: string, @Query(new SchemaPipe(commentQuery)) query: { page: number; limit: number }) {
    return this.posts.comments(id, query.page, query.limit);
  }

  @Post(':id/comments')
  @Authorized()
  @ApiBody({ schema: { type: 'object', required: ['text'], properties: { text: { ...string, minLength: 10, maxLength: 300 } } } })
  comment(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() userId: string, @Body(new SchemaPipe(commentSchema)) body: { text: string }) {
    return this.posts.addComment(id, userId, body.text);
  }

  @Delete('comments/:id')
  @Authorized()
  @HttpCode(204)
  deleteComment(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() userId: string) {
    return this.posts.deleteComment(id, userId);
  }
}

