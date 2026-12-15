import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type Post as Row } from '@readme/posts-prisma';
import type { Comment, Post, PostContent } from '../../../../libs/shared-types/src';
import type { PostQuery } from './post.dto';
import { PrismaService } from './prisma.module';

type Counts = { likes: number; comments: number };
const include = { _count: { select: { likes: true, comments: true } } } as const;

function fromRow({ content, createdAt, publishedAt, originalId, _count, ...fields }: Row & { _count: Counts }) {
  return {
    ...content as PostContent, ...fields, createdAt: createdAt.toISOString(),
    publishedAt: (publishedAt ?? createdAt).toISOString(), originalId: originalId ?? undefined, likesCount: _count.likes, commentsCount: _count.comments,
  };
}

function toRow({ id, authorId, status, tags, createdAt, publishedAt, originalId, ...content }: Post) {
  return { id, authorId, status, tags, createdAt: new Date(createdAt), publishedAt: new Date(publishedAt ?? createdAt), originalId, content };
}

@Injectable()
export class PostRepository {
  constructor(private readonly db: PrismaService) {}

  countByAuthor(authorId: string) {
    return this.db.post.count({ where: { authorId, status: 'published' } });
  }

  async byId(id: string) {
    const post = await this.db.post.findUnique({ where: { id }, include });
    if (!post) throw new NotFoundException('Post not found');
    return fromRow(post);
  }

  async list(query: PostQuery, draftOwner?: string) {
    const orderBy: Prisma.PostOrderByWithRelationInput[] = [];
    if (query.sort === 'comments') orderBy.push({ comments: { _count: 'desc' } });
    if (query.sort === 'likes' || query.sort === 'popularity') orderBy.push({ likes: { _count: 'desc' } });
    orderBy.push({ publishedAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }, { id: 'desc' });
    if (draftOwner && query.authorId && query.authorId !== draftOwner) return [];
    const rows = await this.db.post.findMany({
      where: {
        status: draftOwner ? 'draft' : 'published', authorId: draftOwner ?? query.authorId,
        tags: query.tag ? { has: query.tag } : undefined,
        content: query.type ? { path: ['type'], equals: query.type } : undefined,
      },
      orderBy, include, skip: (query.page - 1) * query.limit, take: query.limit,
    });
    return rows.map(fromRow);
  }

  async search(words: string[]) {
    if (!words.length) return [];
    const matches = await this.db.$queryRaw<{ id: string }[]>(Prisma.sql`
      SELECT "id" FROM "Post"
      WHERE "status" = 'published'
        AND EXISTS (
          SELECT 1 FROM regexp_split_to_table(lower("content"->>'title'), '[^[:alnum:]]+') AS token
          WHERE token IN (${Prisma.join(words)})
        )
      ORDER BY "publishedAt" DESC NULLS LAST, "createdAt" DESC, "id" DESC LIMIT 20
    `);
    const rows = await this.db.post.findMany({
      where: { id: { in: matches.map(({ id }) => id) }, status: 'published' },
      orderBy: [{ publishedAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }, { id: 'desc' }], include,
    });
    return rows.map(fromRow);
  }

  async forDigest(since: Date, until: Date) {
    const rows = await this.db.post.findMany({
      where: { status: 'published', publishedAt: { gt: since, lte: until } },
      select: { id: true, content: true }, orderBy: [{ publishedAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map(({ id, content }) => {
      const post = content as PostContent;
      return { id, type: post.type, title: 'title' in post ? post.title : undefined };
    });
  }

  async authorOf(id: string) {
    return (await this.db.post.findUnique({ where: { id }, select: { authorId: true } }))?.authorId;
  }

  async hasRepost(authorId: string, originalId: string) {
    return Boolean(await this.db.post.findUnique({
      where: { authorId_originalId: { authorId, originalId } }, select: { id: true },
    }));
  }

  async create(post: Post) {
    return fromRow(await this.db.post.create({ data: toRow(post), include }));
  }

  async update(post: Post) {
    const { id, ...data } = toRow(post);
    return fromRow(await this.db.post.update({ where: { id }, data, include }));
  }

  async remove(id: string) {
    await this.db.post.delete({ where: { id } });
  }

  async setLike(postId: string, authorId: string, active: boolean) {
    if (active) await this.db.like.createMany({ data: [{ postId, authorId }], skipDuplicates: true });
    else await this.db.like.deleteMany({ where: { postId, authorId } });
    return this.byId(postId);
  }

  async commentsFor(postId: string, page: number, limit: number) {
    const rows = await this.db.comment.findMany({
      where: { postId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * limit, take: limit,
    });
    return rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }));
  }

  async addComment(comment: Comment) {
    const row = await this.db.comment.create({ data: { ...comment, createdAt: new Date(comment.createdAt) } });
    return { ...row, createdAt: row.createdAt.toISOString() };
  }

  findComment(id: string) {
    return this.db.comment.findUnique({ where: { id } });
  }

  async removeComment(id: string) {
    await this.db.comment.delete({ where: { id } });
  }
}

