import { Injectable, NotFoundException } from '@nestjs/common';
import type { Post as Row } from '@readme/posts-prisma';
import type { Comment, Post, PostContent } from '../../../../libs/shared-types/src';
import { PrismaService } from './prisma.module';

type Counts = { likes: number; comments: number };
const include = { _count: { select: { likes: true, comments: true } } } as const;

function fromRow({ content, createdAt, originalId, _count, ...fields }: Row & { _count: Counts }) {
  return {
    ...content as PostContent, ...fields, createdAt: createdAt.toISOString(),
    originalId: originalId ?? undefined, likesCount: _count.likes, commentsCount: _count.comments,
  };
}

function toRow({ id, authorId, status, tags, createdAt, originalId, ...content }: Post) {
  return { id, authorId, status, tags, createdAt: new Date(createdAt), originalId, content };
}

@Injectable()
export class PostRepository {
  constructor(private readonly db: PrismaService) {}

  async byId(id: string) {
    const post = await this.db.post.findUnique({ where: { id }, include });
    if (!post) throw new NotFoundException('Post not found');
    return fromRow(post);
  }

  async list() {
    return (await this.db.post.findMany({ include })).map(fromRow);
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

  async commentsFor(postId: string, page: number) {
    const rows = await this.db.comment.findMany({
      where: { postId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * 50, take: 50,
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

