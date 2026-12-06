import { Injectable, NotFoundException } from '@nestjs/common';
import type { ImageMetadata } from '../../../../libs/shared-types/src';

type StoredImage = ImageMetadata & { bytes: Buffer };

@Injectable()
export class ImageRepository {
  private readonly images = new Map<string, StoredImage>();

  save(image: StoredImage) {
    this.images.set(image.id, image);
  }

  byId(id: string) {
    const image = this.images.get(id);
    if (!image) throw new NotFoundException('Image not found');
    return image;
  }
}

