import { BadRequestException, PipeTransform } from '@nestjs/common';
import { z } from 'zod';
import type { PostContent } from '../../../../libs/shared-types/src';

const text = (min: number, max: number) => z.string().trim().min(min).max(max);
const url = z.url({ protocol: /^https?$/ });
const youtube = url.refine((value) => {
  if (!URL.canParse(value)) return false;
  const { hostname, pathname, searchParams } = new URL(value);
  return (['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(hostname)
    && ((pathname === '/watch' && Boolean(searchParams.get('v'))) || /^\/(shorts|live)\/[^/]+$/.test(pathname)))
    || (hostname === 'youtu.be' && /^\/[^/]+$/.test(pathname));
}, 'Expected a YouTube video URL');
const title = text(20, 50);
const postContent = z.discriminatedUnion('type', [
  z.object({ type: z.literal('video'), title, url: youtube }),
  z.object({ type: z.literal('text'), title, summary: text(50, 255), text: text(100, 1024) }),
  z.object({ type: z.literal('quote'), quote: text(20, 300), author: text(3, 50) }),
  z.object({ type: z.literal('photo'), imageId: z.uuid() }),
  z.object({ type: z.literal('link'), url, description: text(0, 300).optional() }),
]);
export const postMeta = z.object({
  status: z.enum(['published', 'draft']).optional(),
  publishedAt: z.iso.datetime({ offset: true }).optional(),
  tags: z.array(z.string().regex(/^\p{L}\S{2,9}$/u).transform((tag) => tag.toLowerCase()))
    .max(8).transform((tags) => [...new Set(tags)]).optional(),
});
export const querySchema = z.object({
  authorId: z.uuid().optional(),
  type: z.enum(['video', 'text', 'quote', 'photo', 'link']).optional(),
  tag: z.string().toLowerCase().optional(),
  sort: z.enum(['date', 'likes', 'comments', 'popularity']).default('date'),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(25).default(25),
}).strict();
export type PostQuery = z.infer<typeof querySchema>;

export function validate<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new BadRequestException(result.error.issues.map((issue) => ({
    field: issue.path.join('.'), message: issue.message,
  })));
  return result.data;
}

export function readContent(input: unknown): PostContent {
  return validate(postContent, input);
}

export const patchSchema = z.partialRecord(z.enum([
  'type', 'title', 'url', 'summary', 'text', 'quote', 'author', 'imageId', 'description',
  'status', 'tags', 'publishedAt',
]), z.unknown());
export const createSchema = patchSchema.superRefine((input, ctx) => {
  for (const schema of [postContent, postMeta]) {
    const result = schema.safeParse(input);
    if (!result.success) for (const issue of result.error.issues) {
      ctx.addIssue({ code: 'custom', path: issue.path, message: issue.message });
    }
  }
});
export const commentSchema = z.object({ text: text(10, 300) });
export const searchSchema = z.string().trim().min(1).max(200);


export class SchemaPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: z.ZodType<T>) {}

  transform(value: unknown): T {
    return validate(this.schema, value);
  }
}

export const commentQuery = z.object({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(50),
}).strict();
