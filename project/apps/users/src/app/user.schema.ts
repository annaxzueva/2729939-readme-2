import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ collection: 'users', versionKey: false })
export class UserRecord {
  @Prop({ required: true, unique: true }) id!: string;
  @Prop({ required: true, unique: true }) email!: string;
  @Prop({ required: true }) name!: string;
  @Prop() avatarId?: string;
  @Prop({ required: true }) createdAt!: string;
  @Prop({ required: true, select: false }) passwordHash!: string;
  @Prop({ type: [String], default: [], index: true }) following!: string[];
}

export const UserSchema = SchemaFactory.createForClass(UserRecord);

