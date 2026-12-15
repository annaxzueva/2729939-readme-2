const { PrismaClient } = require('@readme/posts-prisma');
const db = new PrismaClient();
const author = '741ac1d7-ae32-414e-981a-5e1a00a15200';
const reader = '741ac1d7-ae32-414e-981a-5e1a00a15201';

async function seed() {
  const posts = [
    { id: '741ac1d7-ae32-414e-981a-5e1a00a15202', description: 'Документация NestJS', url: 'https://docs.nestjs.com' },
    { id: '741ac1d7-ae32-414e-981a-5e1a00a15203', description: 'Документация Prisma', url: 'https://www.prisma.io/docs' },
  ];
  await db.$transaction(async (tx) => {
    for (const [index, { id, description, url }] of posts.entries()) {
      await tx.post.upsert({
        where: { id }, update: {},
        create: { id, authorId: author, content: { type: 'link', url, description },
          status: 'published', tags: ['docs'], createdAt: new Date('2026-01-01T10:00:00Z'),
          publishedAt: new Date('2026-01-01T10:00:00Z') },
      });
      const commentId = `741ac1d7-ae32-414e-981a-5e1a00a1521${index}`;
      await tx.comment.upsert({
        where: { id: commentId }, update: {},
        create: { id: commentId, postId: id, authorId: reader,
          text: 'Полезная ссылка для проекта', createdAt: new Date('2026-01-01T11:00:00Z') },
      });
      await tx.like.upsert({
        where: { postId_authorId: { postId: id, authorId: reader } }, update: {},
        create: { postId: id, authorId: reader },
      });
    }
  });
  console.log('Seed complete: two posts, comments and likes');
}

seed().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => db.$disconnect());

