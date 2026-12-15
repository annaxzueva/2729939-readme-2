import { ConflictException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { UserEntity } from './user.entity';
import { UserRecord } from './user.schema';

@Injectable()
export class UserRepository implements OnModuleInit {
  constructor(@InjectModel(UserRecord.name) private readonly users: Model<UserRecord>) {}

  async onModuleInit() {
    await this.users.init();
  }

  async save(entity: UserEntity) {
    try {
      await this.users.create(entity.toRecord());
    } catch (error) {
      if (typeof error === 'object' && error && 'code' in error && error.code === 11000) {
        throw new ConflictException('Email already registered');
      }
      throw error;
    }
  }

  emails() {
    return this.users.distinct('email').exec();
  }

  async byEmail(email: string) {
    const record = await this.users.findOne({ email }).select('+passwordHash').lean().exec();
    return record ? UserEntity.fromRecord(record) : undefined;
  }

  async byId(id: string) {
    const record = await this.users.findOne({ id }).select('+passwordHash').lean().exec();
    if (!record) throw new NotFoundException('User not found');
    return UserEntity.fromRecord(record);
  }

  async updatePassword(entity: UserEntity, previousHash: string) {
    const { id, passwordHash } = entity.toRecord();
    const result = await this.users.updateOne({ id, passwordHash: previousHash }, { $set: { passwordHash } }).exec();
    if (!result.matchedCount) throw new ConflictException('Password was changed concurrently');
  }

  async setFollow(id: string, targetId: string, active: boolean) {
    if (!await this.users.exists({ id: targetId })) throw new NotFoundException('User not found');
    const update = active ? { $addToSet: { following: targetId } } : { $pull: { following: targetId } };
    const result = await this.users.updateOne({ id }, update).exec();
    if (!result.matchedCount) throw new NotFoundException('User not found');
  }

  followers(id: string) {
    return this.users.countDocuments({ following: id }).exec();
  }
}

