import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PostRepository } from './post.repository';

@Module({ controllers: [AppController], providers: [AppService, PostRepository] })
export class AppModule {}

