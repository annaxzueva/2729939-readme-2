import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { UserRepository } from './user.repository';

@Module({ controllers: [AppController], providers: [AppService, UserRepository] })
export class AppModule {}

