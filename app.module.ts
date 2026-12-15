import { Module } from '@nestjs/common';
import { MediaController, PostsController, UsersController } from './app.controller';
import { AppService } from './app.service';

@Module({
  imports: [],
  controllers: [UsersController, PostsController, MediaController],
  providers: [AppService],
})
export class AppModule {}
