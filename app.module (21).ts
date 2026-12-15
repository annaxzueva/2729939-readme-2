import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DigestSchema, DigestState } from './digest.schema';

@Module({
  imports: [
    MongooseModule.forRootAsync({
      useFactory: () => {
        const uri = process.env.MAIL_MONGO_URL;
        if (!uri) throw new Error('Set MAIL_MONGO_URL');
        return { uri, serverSelectionTimeoutMS: 5000, retryAttempts: 3 };
      },
    }),
    MongooseModule.forFeature([{ name: DigestState.name, schema: DigestSchema }]),
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}

