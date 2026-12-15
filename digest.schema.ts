import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false })
export class DigestBatch {
  @Prop({ required: true }) until!: Date;
  @Prop({ required: true }) text!: string;
  @Prop({ type: [String], required: true }) recipients!: string[];
  @Prop({ type: [String], default: [] }) delivered!: string[];
}

@Schema({ collection: 'digest_state', versionKey: false })
export class DigestState {
  @Prop({ type: String }) _id!: string;
  @Prop({ required: true }) since!: Date;
  @Prop({ type: SchemaFactory.createForClass(DigestBatch) }) batch?: DigestBatch;
}

export const DigestSchema = SchemaFactory.createForClass(DigestState);

