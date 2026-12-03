import { Controller, Module } from '@nestjs/common';
import { MessagePattern } from '@nestjs/microservices';
import { createTransport } from 'nodemailer';
import { call, database, env, fail, listen, main } from '../../libs/core/runtime';

const db = database('mail');
type Digest = { until: string; posts: Array<{ id: string; title: string | null; type: string }> };
type Batch = { last_sent: string; pending_until: Date | null; body: string | null };

@Controller()
class MailController {
  @MessagePattern('mail.send')
  async send() {
    const client = await db.connect();
    try {
      const { rows: [lock] } = await client.query('SELECT pg_try_advisory_lock(731492) AS acquired');
      if (!lock.acquired) fail(409, 'Digest already running');
      const { rows: [batch] } = await client.query<Batch>('SELECT last_sent::text, pending_until, body FROM digest_state WHERE id = 1');
      let body = batch.body;
      if (!batch.pending_until) {
        const digest = await call<Digest>('posts', 'posts.digest', { since: batch.last_sent });
        if (!digest.posts.length) return { posts: 0, sent: 0 };
        const recipients = await call<string[]>('users', 'users.recipients', {});
        body = digest.posts.map(({ title, type, id }) => `- ${title ?? type} (/posts/${id})`).join('\n');
        await client.query('BEGIN');
        try {
          await client.query('UPDATE digest_state SET pending_until = $1, body = $2 WHERE id = 1', [digest.until, body]);
          await client.query('INSERT INTO digest_recipients SELECT unnest($1::text[])', [recipients]);
          await client.query('COMMIT');
        } catch (error) {
          await client.query('ROLLBACK');
          throw error;
        }
      }
      const { rows } = await client.query<{ email: string }>('SELECT email FROM digest_recipients ORDER BY email');
      const transport = createTransport(env('SMTP_URL'));
      const from = env('MAIL_FROM');
      for (const { email } of rows) {
        await transport.sendMail({ from, to: email, subject: 'Новые публикации Readme', text: body ?? '' });
        await client.query('DELETE FROM digest_recipients WHERE email = $1', [email]);
      }
      await client.query('UPDATE digest_state SET last_sent = pending_until, pending_until = NULL, body = NULL WHERE id = 1');
      return { sent: rows.length };
    } finally {
      try {
        await client.query('SELECT pg_advisory_unlock(731492)');
      } finally {
        client.release();
      }
    }
  }
}

@Module({ controllers: [MailController] })
class MailModule {}

main(async () => {
  env('SMTP_URL');
  env('MAIL_FROM');
  await db.query(`
    CREATE TABLE IF NOT EXISTS digest_state (
      id int PRIMARY KEY, last_sent timestamptz NOT NULL, pending_until timestamptz, body text
    );
    INSERT INTO digest_state (id, last_sent) VALUES (1, 'epoch') ON CONFLICT DO NOTHING;
    CREATE TABLE IF NOT EXISTS digest_recipients (email text PRIMARY KEY);
  `);
  await listen('mail', MailModule);
});

