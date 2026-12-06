import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ImageRepository } from './image.repository';

@Module({ controllers: [AppController], providers: [AppService, ImageRepository] })
export class AppModule {}

