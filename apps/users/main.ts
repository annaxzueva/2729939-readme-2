import { Controller, Module } from '@nestjs/common';
import { MessagePattern } from '@nestjs/microservices';
import { compare, hash } from 'bcrypt';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { database, fail, listen, main, parse, uuid } from '../../libs/core/runtime';

const db = database('users');
const email = z.email().max(254).transform((value) => value.toLowerCase());
const password = z.string().min(6).max(12);
const credentials = z.object({ email, password });
const registration = credentials.extend({
  name: z.string().trim().min(3).max(50),
  avatarId: uuid.optional(),
});
const publicFields = 'id, email, name, avatar_id AS "avatarId", created_at AS "registeredAt"';

@Controller()
class UsersController {
  @MessagePattern('users.register')
  async register(input: unknown) {
    const data = parse(registration, input);
    const result = await db.query(
      `INSERT INTO accounts (id, email, name, password_hash, avatar_id)
       VALUES ($1, $2, $3, $4, $5) ON CONFLICT (email) DO NOTHING RETURNING ${publicFields}`,
      [randomUUID(), data.email, data.name, await hash(data.password, 12), data.avatarId],
    );
    return result.rows[0] ?? fail(409, 'Email already registered');
  }

  @MessagePattern('users.login')
  async login(input: unknown) {
    const data = parse(credentials, input);
    const { rows: [user] } = await db.query(
      'SELECT id, email, password_hash FROM accounts WHERE email = $1', [data.email],
    );
    if (!user || !await compare(data.password, user.password_hash)) fail(401, 'Invalid email or password');
    return { id: user.id as string, email: user.email as string };
  }

  @MessagePattern('users.password')
  async changePassword(input: unknown) {
    const { userId, currentPassword, newPassword } = parse(z.object({
      userId: uuid, currentPassword: password, newPassword: password,
    }), input);
    const { rows: [user] } = await db.query('SELECT password_hash FROM accounts WHERE id = $1', [userId]);
    if (!user || !await compare(currentPassword, user.password_hash)) fail(403, 'Incorrect current password');
    const result = await db.query(
      'UPDATE accounts SET password_hash = $1 WHERE id = $2 AND password_hash = $3',
      [await hash(newPassword, 12), userId, user.password_hash],
    );
    if (!result.rowCount) fail(409, 'Password changed concurrently');
    return { updated: true };
  }

  @MessagePattern('users.profile')
  async profile(id: string) {
    const { rows: [user] } = await db.query(
      `SELECT ${publicFields},
          (SELECT count(*)::int FROM follows WHERE author_id = accounts.id) AS "followerCount"
       FROM accounts WHERE id = $1`, [parse(uuid, id)],
    );
    return user ?? fail(404, 'User not found');
  }

  @MessagePattern('users.authors')
  async authors(ids: string[]) {
    const { rows } = await db.query(`SELECT ${publicFields} FROM accounts WHERE id = ANY($1::uuid[])`, [ids]);
    return rows;
  }

  @MessagePattern('users.recipients')
  async recipients() {
    const { rows } = await db.query<{ email: string }>('SELECT email FROM accounts ORDER BY id');
    return rows.map(({ email: address }) => address);
  }

  @MessagePattern('users.follow')
  async follow(input: { userId: string; authorId: string; active: boolean }) {
    const { userId, authorId, active } = input;
    parse(uuid, authorId);
    if (userId === authorId) fail(400, 'You cannot follow yourself');
    if (active) {
      const result = await db.query(
        `WITH author AS (SELECT id FROM accounts WHERE id = $2),
         inserted AS (INSERT INTO follows SELECT $1, id FROM author ON CONFLICT DO NOTHING)
         SELECT EXISTS (SELECT 1 FROM author) AS found`, [userId, authorId],
      );
      if (!result.rows[0].found) fail(404, 'User not found');
    } else {
      await db.query('DELETE FROM follows WHERE follower_id = $1 AND author_id = $2', [userId, authorId]);
    }
    return { following: active };
  }

  @MessagePattern('users.following')
  async following(userId: string) {
    const { rows } = await db.query<{ author_id: string }>('SELECT author_id FROM follows WHERE follower_id = $1', [userId]);
    return rows.map(({ author_id }) => author_id);
  }
}

@Module({ controllers: [UsersController] })
class UsersModule {}

main(async () => {
  await db.query(`
    CREATE TABLE IF NOT EXISTS accounts (
      id uuid PRIMARY KEY, email text UNIQUE NOT NULL, name text NOT NULL,
      password_hash text NOT NULL, avatar_id uuid, created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS follows (
      follower_id uuid REFERENCES accounts ON DELETE CASCADE,
      author_id uuid REFERENCES accounts ON DELETE CASCADE,
      PRIMARY KEY (follower_id, author_id)
    );
    CREATE INDEX IF NOT EXISTS follows_author_idx ON follows (author_id);
  `);
  await listen('users', UsersModule);
});

