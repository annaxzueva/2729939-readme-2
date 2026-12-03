import { Controller, Module } from '@nestjs/common';
import { MessagePattern } from '@nestjs/microservices';
import { randomUUID } from 'node:crypto';
import { database, fail, listen, main, parse, uuid } from '../../libs/core/runtime';

const db = database('media');

@Controller()
class MediaController {
  @MessagePattern('media.upload')
  async upload({ encoded, kind, ownerId }: { encoded: string; kind: 'avatar' | 'photo'; ownerId?: string }) {
    const bytes = Buffer.from(encoded, 'base64');
    const limit = kind === 'avatar' ? 500 * 1024 : 1024 * 1024;
    if (bytes.length > limit) fail(400, `Image exceeds ${limit} bytes`);
    const { fileTypeFromBuffer } = await import('file-type');
    const type = await fileTypeFromBuffer(bytes).catch(() => undefined);
    if (!type || !['image/png', 'image/jpeg'].includes(type.mime)) fail(400, 'Only JPEG and PNG are accepted');
    const id = randomUUID();
    await db.query('INSERT INTO images VALUES ($1, $2, $3, $4, $5)', [id, kind, ownerId, type.mime, bytes]);
    return { id, url: `/media/${id}` };
  }

  @MessagePattern('media.assertPhoto')
  async assertPhoto({ id, authorId }: { id: string; authorId: string }) {
    const result = await db.query("SELECT id FROM images WHERE id = $1 AND owner_id = $2 AND kind = 'photo'", [id, authorId]);
    if (!result.rowCount) fail(400, 'Photo upload not found for this author');
    return true;
  }

  @MessagePattern('media.deleteAvatar')
  async deleteAvatar(id: string) {
    await db.query("DELETE FROM images WHERE id = $1 AND kind = 'avatar'", [id]);
    return true;
  }

  @MessagePattern('media.get')
  async get(id: string) {
    const { rows: [image] } = await db.query<{ mime: string; bytes: Buffer }>(
      'SELECT mime, bytes FROM images WHERE id = $1', [parse(uuid, id)],
    );
    if (!image) fail(404, 'Image not found');
    return { mime: image.mime, encoded: image.bytes.toString('base64') };
  }
}

@Module({ controllers: [MediaController] })
class MediaModule {}

main(async () => {
  await db.query(`CREATE TABLE IF NOT EXISTS images (
    id uuid PRIMARY KEY, kind text NOT NULL, owner_id uuid, mime text NOT NULL, bytes bytea NOT NULL
  )`);
  await listen('media', MediaModule);
});

