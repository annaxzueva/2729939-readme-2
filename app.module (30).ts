import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { MailQueryController } from './mail-query.controller';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { UserRepository } from './user.repository';
import { UserRecord, UserSchema } from './user.schema';

@Module({
  imports: [
    ConfigModule.forRoot({ envFilePath: 'apps/users/.env' }),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const host = config.getOrThrow<string>('MONGO_HOST');
        const port = config.getOrThrow<string>('MONGO_PORT');
        if (!/^[\w.-]+$/.test(host) || !/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
          throw new Error('Invalid MongoDB host or port');
        }
        return {
          uri: `mongodb://${host}:${port}/`,
          dbName: config.getOrThrow<string>('MONGO_DB'),
          user: config.getOrThrow<string>('MONGO_USER'),
          pass: config.getOrThrow<string>('MONGO_PASSWORD'),
          authSource: 'admin',
          serverSelectionTimeoutMS: 5000,
          retryAttempts: 3,
        };
      },
    }),
    MongooseModule.forFeature([{ name: UserRecord.name, schema: UserSchema }]),
  ],
  controllers: [AppController, MailQueryController],
  providers: [AppService, UserRepository],
})
export class AppModule {}

