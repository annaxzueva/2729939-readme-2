import { Controller, Module } from '@nestjs/common';
import { MessagePattern } from '@nestjs/microservices';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { call, database, fail, listen, main, page, parse, uuid } from '../../libs/core/runtime';

const db = database('posts');
const tags = z.array(z.string().regex(/^\p{L}\S{2,9}$/u)
  .transform((value) => value.toLowerCase())).max(8)
  .transform((values) => [...new Set(values)]);
const title = z.string().trim().min(20).max(50);
const webUrl = z.url({ protocol: /^https?$/ });
const types = ['video', 'text', 'quote', 'photo', 'link'] as const;
const content = z.discriminatedUnion('type', [
  z.object({ type: z.literal('video'), title, url: webUrl.refine((value) => {
    const url = new URL(value);
    return (['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname)
      && ((url.pathname === '/watch' && !!url.searchParams.get('v')) || /^\/(shorts|live)\/[^/]+$/.test(url.pathname)))
      || (url.hostname === 'youtu.be' && /^\/[^/]+$/.test(url.pathname));
  }, 'Expected YouTube video URL') }),
  z.object({ type: z.literal('text'), title, summary: z.string().trim().min(50).max(255),
    text: z.string().trim().min(100).max(1024) }),
  z.object({ type: z.literal('quote'), quote: z.string().trim().min(20).max(300),
    quoteAuthor: z.string().trim().min(3).max(50) }),
  z.object({ type: z.literal('photo'), imageId: uuid }),
  z.object({ type: z.literal('link'), url: webUrl, description: z.string().max(300).optional() }),
]);
const metadata = z.object({
  tags: tags.optional(),
  status: z.enum(['published', 'draft']).optional(),
  publishedAt: z.iso.datetime({ offset: true }).optional(),
});
const query = z.object({
  page, authorId: uuid.optional(), type: z.enum(types).optional(),
  tag: z.string().trim().min(1).max(10).transform((value) => value.toLowerCase()).optional(),
  sort: z.enum(['date', 'likes', 'comments', 'popularity']).default('date'),
});
const sortFields = { date: 'p.published_at', likes: '"likeCount"', comments: '"commentCount"',
  popularity: '"likeCount"' };
const fields = `p.id, p.author_id AS "authorId", p.data, p.tags, p.status,
  p.created_at AS "createdAt", p.published_at AS "publishedAt",
  p.original_id AS "originalId", p.original_author_id AS "originalAuthorId",
  (p.original_id IS NOT NULL) AS "isRepost",
  (SELECT count(*)::int FROM likes WHERE post_id = p.id) AS "likeCount",
  (SELECT count(*)::int FROM comments WHERE post_id = p.id) AS "commentCount"`;

type PostRow = { id: string; authorId: string; data: z.infer<typeof content>; tags: string[];
  status: string; publishedAt: Date; originalId: string | null };
function serialize({ data, ...row }: PostRow) {
  return { ...row, ...data };
}

async function checkPhoto(data: z.infer<typeof content>, authorId: string) {
  if (data.type === 'photo') await call('media', 'media.assertPhoto', { id: data.imageId, authorId });
}

@Controller()
class PostsController {
  @MessagePattern('posts.create')
  async create({ authorId, body }: { authorId: string; body: unknown }) {
    const data = parse(content, body);
    const meta = parse(metadata, body);
    await checkPhoto(data, authorId);
    const id = randomUUID();
    await db.query(
      `INSERT INTO posts (id, author_id, data, tags) VALUES ($1, $2, $3, $4)`,
      [id, authorId, data, meta.tags ?? []],
    );
    return this.detail({ id, viewerId: authorId });
  }

  @MessagePattern('posts.detail')
  async detail({ id, viewerId }: { id: string; viewerId?: string }) {
    const { rows: [post] } = await db.query<PostRow>(
      `SELECT ${fields} FROM posts p WHERE p.id = $1 AND (p.status = 'published' OR p.author_id = $2)`,
      [parse(uuid, id), viewerId ?? null],
    );
    return post ? serialize(post) : fail(404, 'Post not found');
  }

  @MessagePattern('posts.edit')
  async edit({ id, authorId, body }: { id: string; authorId: string; body: unknown }) {
    parse(uuid, id);
    const metadataUpdate = parse(metadata, body);
    const input = parse(z.record(z.string(), z.unknown()), body);
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      const { rows: [post] } = await client.query<PostRow>(
        'SELECT data, author_id AS "authorId", original_id AS "originalId" FROM posts WHERE id = $1 FOR UPDATE', [id],
      );
      if (!post) fail(404, 'Post not found');
      if (post.authorId !== authorId) fail(403, 'Only the author can edit this post');
      const data = parse(content, { ...post.data, ...input });
      if (data.type === 'photo' && (post.data.type !== 'photo' || data.imageId !== post.data.imageId)) {
        await checkPhoto(data, authorId);
      }
      await client.query(
        `UPDATE posts SET data = $1, tags = COALESCE($2, tags), status = COALESCE($3, status),
          published_at = COALESCE($4, published_at),
          updated_at = CASE WHEN status = 'draft' AND $3 = 'published' THEN clock_timestamp() ELSE updated_at END
         WHERE id = $5`,
        [data, metadataUpdate.tags, metadataUpdate.status, metadataUpdate.publishedAt, id],
      );
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
    return this.detail({ id, viewerId: authorId });
  }

  @MessagePattern('posts.delete')
  async remove({ id, authorId }: { id: string; authorId: string }) {
    const result = await db.query('DELETE FROM posts WHERE id = $1 AND author_id = $2', [parse(uuid, id), authorId]);
    if (!result.rowCount) fail(404, 'Own post not found');
    return { deleted: true };
  }

  @MessagePattern('posts.repost')
  async repost({ id, authorId }: { id: string; authorId: string }) {
    const repostId = randomUUID();
    const result = await db.query(
      `WITH source AS (
        SELECT * FROM posts WHERE id = $2 AND status = 'published'
           AND author_id <> $3 AND COALESCE(original_author_id, author_id) <> $3
      ), inserted AS (
        INSERT INTO posts (id, author_id, data, tags, original_id, original_author_id)
          SELECT $1, $3, data, tags, COALESCE(original_id, id), COALESCE(original_author_id, author_id) FROM source
        ON CONFLICT (author_id, original_id) DO NOTHING RETURNING id
      )
      SELECT EXISTS (SELECT 1 FROM source) AS found, EXISTS (SELECT 1 FROM inserted) AS created`,
      [repostId, parse(uuid, id), authorId],
    );
    if (!result.rows[0].found) fail(404, 'Repost source not found');
    if (!result.rows[0].created) fail(409, 'Post already reposted');
    return this.detail({ id: repostId, viewerId: authorId });
  }

  @MessagePattern('posts.list')
  async list(input: { query: unknown; draftAuthor?: string; feedAuthors?: string[] }) {
    const filters = parse(query, input.query);
    const { rows } = await db.query<PostRow>(
      `SELECT ${fields} FROM posts p
       WHERE p.status = $1 AND ($2::uuid IS NULL OR p.author_id = $2)
         AND ($3::text IS NULL OR p.data->>'type' = $3)
         AND ($4::text IS NULL OR p.tags @> ARRAY[$4])
         AND ($5::uuid[] IS NULL OR p.author_id = ANY($5))
       ORDER BY ${sortFields[filters.sort]} DESC, p.published_at DESC, p.id DESC LIMIT 25 OFFSET $6`,
      [input.draftAuthor ? 'draft' : 'published', input.draftAuthor ?? filters.authorId,
        filters.type, filters.tag, input.feedAuthors, (filters.page - 1) * 25],
    );
    return rows.map(serialize);
  }

  @MessagePattern('posts.search')
  async search(input: unknown) {
    const term = parse(z.string().trim().min(1).max(200), input);
    const words = term.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    if (!words.length) return [];
    const { rows } = await db.query<PostRow>(
      `SELECT ${fields} FROM posts p WHERE status = 'published' AND EXISTS (
        SELECT 1 FROM regexp_split_to_table(lower(p.data->>'title'), '[^[:alnum:]]+') AS word
          WHERE word = ANY($1::text[])
       ) ORDER BY p.published_at DESC, p.id DESC LIMIT 20`, [words],
    );
    return rows.map(serialize);
  }

  @MessagePattern('posts.count')
  async count(authorId: string) {
    const { rows } = await db.query(
      "SELECT count(*)::int AS count FROM posts WHERE author_id = $1 AND status = 'published'", [authorId],
    );
    return rows[0].count as number;
  }

  @MessagePattern('posts.digest')
  async digest({ since }: { since: string }) {
    const { rows: [digest] } = await db.query(
      `WITH eligible AS (
        SELECT id, data->>'title' AS title, data->>'type' AS type, updated_at
        FROM posts WHERE status = 'published' AND updated_at > $1
       )
       SELECT COALESCE(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'type', type)
              ORDER BY updated_at, id), '[]'::jsonb) AS posts,
              COALESCE(max(updated_at), $1::timestamptz)::text AS until
       FROM eligible`, [since],
    );
    return digest;
  }

  @MessagePattern('posts.like')
  async like({ id, userId, active }: { id: string; userId: string; active: boolean }) {
    await this.assertPublished(id);
    if (active) {
      await db.query(
        `INSERT INTO likes SELECT id, $2 FROM posts WHERE id = $1 AND status = 'published' ON CONFLICT DO NOTHING`,
        [id, userId],
      );
    } else {
      await db.query('DELETE FROM likes WHERE post_id = $1 AND user_id = $2', [id, userId]);
    }
    const { rows } = await db.query('SELECT count(*)::int AS count FROM likes WHERE post_id = $1', [id]);
    return { liked: active, likeCount: rows[0].count };
  }

  @MessagePattern('posts.comments')
  async comments({ id, requestedPage }: { id: string; requestedPage?: string }) {
    await this.assertPublished(id);
    const offset = (parse(page, requestedPage) - 1) * 50;
    const { rows } = await db.query(
      `SELECT id, post_id AS "postId", author_id AS "authorId", text, created_at AS "createdAt"
       FROM comments WHERE post_id = $1 ORDER BY created_at DESC, id DESC LIMIT 50 OFFSET $2`, [id, offset],
    );
    return rows;
  }

  @MessagePattern('posts.comment')
  async comment({ id, authorId, text }: { id: string; authorId: string; text: unknown }) {
    const { rows: [comment] } = await db.query(
      `INSERT INTO comments (id, post_id, author_id, text)
       SELECT $1, id, $3, $4 FROM posts WHERE id = $2 AND status = 'published'
       RETURNING id, post_id AS "postId", author_id AS "authorId", text, created_at AS "createdAt"`,
      [randomUUID(), parse(uuid, id), authorId, parse(z.string().trim().min(10).max(300), text)],
    );
    return comment ?? fail(404, 'Published post not found');
  }

  @MessagePattern('posts.deleteComment')
  async deleteComment({ id, authorId }: { id: string; authorId: string }) {
    const result = await db.query('DELETE FROM comments WHERE id = $1 AND author_id = $2', [parse(uuid, id), authorId]);
    if (!result.rowCount) fail(404, 'Own comment not found');
    return { deleted: true };
  }

  private async assertPublished(id: string) {
    const result = await db.query("SELECT id FROM posts WHERE id = $1 AND status = 'published'", [parse(uuid, id)]);
    if (!result.rowCount) fail(404, 'Published post not found');
  }
}

@Module({ controllers: [PostsController] })
class PostsModule {}

main(async () => {
  await db.query(`
    CREATE TABLE IF NOT EXISTS posts (
      id uuid PRIMARY KEY, author_id uuid NOT NULL, data jsonb NOT NULL,
      tags text[] NOT NULL DEFAULT '{}', status text NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'draft')),
      original_id uuid, original_author_id uuid,
      created_at timestamptz NOT NULL DEFAULT now(), published_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE (author_id, original_id)
    );
    CREATE INDEX IF NOT EXISTS posts_status_date_idx ON posts (status, published_at DESC, id DESC);
    CREATE INDEX IF NOT EXISTS posts_author_idx ON posts (author_id);
    CREATE TABLE IF NOT EXISTS likes (
      post_id uuid REFERENCES posts ON DELETE CASCADE, user_id uuid NOT NULL, PRIMARY KEY (post_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS comments (
      id uuid PRIMARY KEY, post_id uuid NOT NULL REFERENCES posts ON DELETE CASCADE,
      author_id uuid NOT NULL, text text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS comments_post_date_idx ON comments (post_id, created_at DESC, id DESC);
  `);
  await listen('posts', PostsModule);
});

