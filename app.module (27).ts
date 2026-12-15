import { Module } from '@nestjs/common';
import { MailQueryController } from './mail-query.controller';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PostRepository } from './post.repository';

import { PrismaModule } from './prisma.module';

@Module({ imports: [PrismaModule], controllers: [AppController, MailQueryController], providers: [AppService, PostRepository] })
export class AppModule {}

