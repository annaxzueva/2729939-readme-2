import { Controller } from '@nestjs/common';
import { MessagePattern, Payload, RpcException } from '@nestjs/microservices';
import { z } from 'zod';
import { PostRepository } from './post.repository';

const windowSchema = z.object({ since: z.iso.datetime(), until: z.iso.datetime() });

@Controller()
export class MailQueryController {
  constructor(private readonly posts: PostRepository) {}

  @MessagePattern('digest.posts')
  publications(@Payload() payload: unknown) {
    const result = windowSchema.safeParse(payload);
    if (!result.success) throw new RpcException('Invalid digest window');
    return this.posts.forDigest(new Date(result.data.since), new Date(result.data.until));
  }
}

