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

  private info(post: Post) {
    return {
      ...post,
      likesCount: this.repository.likes.get(post.id)?.size ?? 0,
      commentsCount: this.repository.commentsFor(post.id).length,
    };
  }

  private published(id: string) {
    const post = this.repository.byId(id);
    if (post.status !== 'published') throw new NotFoundException('Post not found');
    return post;
  }

  private owned(id: string, authorId: string) {
    const post = this.repository.byId(id);
    if (post.authorId !== authorId) throw new ForbiddenException();
    return post;
  }

  detail(id: string) {
    return this.info(this.published(id));
  }

  list(query: PostQuery, draftOwner?: string) {
    const posts = [...this.repository.posts.values()]
      .filter((post) => draftOwner
        ? post.status === 'draft' && post.authorId === draftOwner
        : post.status === 'published')
      .filter((post) => !query.authorId || post.authorId === query.authorId)
      .filter((post) => !query.type || post.type === query.type)
      .filter((post) => !query.tag || post.tags.includes(query.tag))
      .map((post) => this.info(post));
    posts.sort((a, b) => {
      if (query.sort === 'comments') return b.commentsCount - a.commentsCount || b.createdAt.localeCompare(a.createdAt);
      if (query.sort !== 'date') return b.likesCount - a.likesCount || b.createdAt.localeCompare(a.createdAt);
      return b.createdAt.localeCompare(a.createdAt);
    });
    const from = (query.page - 1) * 25;
    return posts.slice(from, from + 25);
  }

  search(search: string) {
    const words = search.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    return [...this.repository.posts.values()]
      .filter((post) => post.status === 'published' && 'title' in post && words.some((word) => {
        return post.title.toLowerCase().split(/[^\p{L}\p{N}]+/u).includes(word);
      }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 20)
      .map((post) => this.info(post));
  }

  create(authorId: string, input: unknown) {
    const body = readContent(input);
    const meta = validate(postMeta, input);
    const post: Post = {
      ...body, id: randomUUID(), authorId, createdAt: new Date().toISOString(),
      status: meta.status ?? 'published', tags: meta.tags ?? [],
    };
    this.repository.posts.set(post.id, post);
    return this.info(post);
  }

  edit(id: string, owner: string, input: unknown) {
    const current = this.owned(id, owner);
    const patch = validate(patchSchema, input);
    const meta = validate(postMeta, patch);
    const body = readContent({ ...current, ...patch });
    const post: Post = {
      ...body, id, authorId: current.authorId, createdAt: current.createdAt, originalId: current.originalId,
      tags: meta.tags ?? current.tags, status: meta.status ?? current.status,
    };
    this.repository.posts.set(id, post);
    return this.info(post);
  }

  delete(id: string, owner: string) {
    this.owned(id, owner);
    this.repository.remove(id);
  }

  repost(id: string, owner: string) {
    const source = this.published(id);
    const originalId = source.originalId ?? source.id;
    if (source.authorId === owner || this.repository.posts.get(originalId)?.authorId === owner) {
      throw new BadRequestException('Cannot repost your own post');
    }
    if ([...this.repository.posts.values()].some((post) => post.authorId === owner && post.originalId === originalId)) {
      throw new ConflictException('Already reposted');
    }
    const post: Post = {
      ...source, id: randomUUID(), authorId: owner, originalId, createdAt: new Date().toISOString(),
    };
    this.repository.posts.set(post.id, post);
    return this.info(post);
  }

  setLike(id: string, owner: string, active: boolean) {
    const post = this.published(id);
    const likes = this.repository.likes.get(id) ?? new Set<string>();
    if (active) likes.add(owner);
    else likes.delete(owner);
    this.repository.likes.set(id, likes);
    return this.info(post);
  }

  comments(id: string, page: number) {
    this.published(id);
    return this.repository.commentsFor(id).reverse().slice((page - 1) * 50, page * 50);
  }

  addComment(id: string, authorId: string, text: string) {
    this.published(id);
    const comment: Comment = { id: randomUUID(), postId: id, authorId, text, createdAt: new Date().toISOString() };
    this.repository.comments.set(comment.id, comment);
    return comment;
  }

  deleteComment(id: string, owner: string) {
    const comment = this.repository.comments.get(id);
    if (!comment) throw new NotFoundException('Comment not found');
    if (comment.authorId !== owner) throw new ForbiddenException();
    this.repository.comments.delete(id);
  }
}

