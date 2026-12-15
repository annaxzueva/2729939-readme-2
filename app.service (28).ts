import {
  BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Comment, Post } from '../../../../libs/shared-types/src';
import type { PostQuery } from './post.dto';
import { patchSchema, postMeta, readContent, validate } from './post.dto';
import { PostRepository } from './post.repository';

@Injectable()
export class AppService {
  constructor(private readonly repository: PostRepository) {}

  countByAuthor(authorId: string) {
    return this.repository.countByAuthor(authorId);
  }

  private async published(id: string) {
    const post = await this.repository.byId(id);
    if (post.status !== 'published') throw new NotFoundException('Post not found');
    return post;
  }

  private async owned(id: string, authorId: string) {
    const post = await this.repository.byId(id);
    if (post.authorId !== authorId) throw new ForbiddenException();
    return post;
  }

  detail(id: string) {
    return this.published(id);
  }

  list(query: PostQuery, draftOwner?: string) {
    return this.repository.list(query, draftOwner);
  }

  search(search: string) {
    const words = search.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    return this.repository.search(words);
  }

  create(authorId: string, input: unknown) {
    const body = readContent(input);
    const meta = validate(postMeta, input);
    const post: Post = {
      ...body, id: randomUUID(), authorId, createdAt: new Date().toISOString(),
      status: meta.status ?? 'published', tags: meta.tags ?? [],
    };
    return this.repository.create(post);
  }

  async edit(id: string, owner: string, input: unknown) {
    const current = await this.owned(id, owner);
    const patch = validate(patchSchema, input);
    const meta = validate(postMeta, patch);
    const body = readContent({ ...current, ...patch });
    const post: Post = {
      ...body, id, authorId: current.authorId, createdAt: current.createdAt, originalId: current.originalId,
      tags: meta.tags ?? current.tags, status: meta.status ?? current.status, publishedAt: meta.publishedAt ?? current.publishedAt,
    };
    return this.repository.update(post);
  }

  async delete(id: string, owner: string) {
    await this.owned(id, owner);
    await this.repository.remove(id);
  }

  async repost(id: string, owner: string) {
    const source = await this.published(id);
    const originalId = source.originalId ?? source.id;
    const originalAuthor = await this.repository.authorOf(originalId);
    if (source.authorId === owner || originalAuthor === owner) {
      throw new BadRequestException('Cannot repost your own post');
    }
    if (await this.repository.hasRepost(owner, originalId)) {
      throw new ConflictException('Already reposted');
    }
    const post: Post = {
      ...readContent(source), status: source.status, tags: source.tags, id: randomUUID(), authorId: owner, originalId, createdAt: new Date().toISOString(),
    };
    try {
      return await this.repository.create(post);
    } catch (error) {
      if (typeof error === 'object' && error && 'code' in error && error.code === 'P2002') {
        throw new ConflictException('Already reposted');
      }
      throw error;
    }
  }

  async setLike(id: string, owner: string, active: boolean) {
    await this.published(id);
    return this.repository.setLike(id, owner, active);
  }

  async comments(id: string, page: number, limit: number) {
    await this.published(id);
    return this.repository.commentsFor(id, page, limit);
  }

  async addComment(id: string, authorId: string, text: string) {
    await this.published(id);
    const comment: Comment = { id: randomUUID(), postId: id, authorId, text, createdAt: new Date().toISOString() };
    return this.repository.addComment(comment);
  }

  async deleteComment(id: string, owner: string) {
    const comment = await this.repository.findComment(id);
    if (!comment) throw new NotFoundException('Comment not found');
    if (comment.authorId !== owner) throw new ForbiddenException();
    await this.repository.removeComment(id);
  }
}

