import { Injectable, NotFoundException } from '@nestjs/common';
import type { Comment, Post } from '../../../../libs/shared-types/src';

@Injectable()
export class PostRepository {
  readonly posts = new Map<string, Post>();
  readonly likes = new Map<string, Set<string>>();
  readonly comments = new Map<string, Comment>();

  byId(id: string) {
    const post = this.posts.get(id);
    if (!post) throw new NotFoundException('Post not found');
    return post;
  }

  commentsFor(id: string) {
    return [...this.comments.values()].filter((comment) => comment.postId === id);
  }

  remove(id: string) {
    this.posts.delete(id);
    this.likes.delete(id);
    for (const comment of this.commentsFor(id)) this.comments.delete(comment.id);
  }
}

