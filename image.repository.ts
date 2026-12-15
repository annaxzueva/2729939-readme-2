import { Injectable, NotFoundException } from '@nestjs/common';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { ImageMetadata } from '../../../../libs/shared-types/src';

type StoredImage = ImageMetadata & { bytes: Buffer };

@Injectable()
export class ImageRepository {
  private readonly root = resolve(process.env.README_MEDIA_DIR ?? 'var/media');

  constructor() { mkdirSync(this.root, { recursive: true }); }

  save(image: StoredImage) {
    writeFileSync(join(this.root, `${image.id}.bin`), image.bytes);
    const { bytes, ...metadata } = image;
    writeFileSync(join(this.root, `${image.id}.json`), JSON.stringify(metadata));
  }

  byId(id: string) {
    const path = join(this.root, `${id}.json`);
    if (!existsSync(path)) throw new NotFoundException('Image not found');
    const metadata = JSON.parse(readFileSync(path, 'utf8')) as ImageMetadata;
    return { ...metadata, bytes: readFileSync(join(this.root, `${id}.bin`)) };
  }
}

