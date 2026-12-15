import { BadRequestException, Injectable, PayloadTooLargeException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { ImageMetadata } from '../../../../libs/shared-types/src';
import { ImageRepository } from './image.repository';

const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const jpeg = Buffer.from([255, 216, 255]);

@Injectable()
export class AppService {
  constructor(private readonly images: ImageRepository) {}

  upload(ownerId: string, bytes: Buffer | undefined, kind: 'avatar' | 'photo') {
    if (!bytes) throw new BadRequestException('Image file required');
    const mimeType = bytes.subarray(0, png.length).equals(png)
      ? 'image/png'
      : bytes.subarray(0, jpeg.length).equals(jpeg) ? 'image/jpeg' : undefined;
    if (!mimeType) throw new BadRequestException('Only PNG and JPEG are supported');
    const limit = kind === 'avatar' ? 500 * 1024 : 1024 * 1024;
    if (bytes.length > limit) throw new PayloadTooLargeException();
    const metadata: ImageMetadata = { id: randomUUID(), mimeType, size: bytes.length, ownerId };
    this.images.save({ ...metadata, bytes });
    return metadata;
  }

  image(id: string) {
    return this.images.byId(id);
  }
}

