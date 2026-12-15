import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { createTransport } from 'nodemailer';
import { firstValueFrom, timeout } from 'rxjs';
import { client, queues } from '../../../../libs/shared-rest/src/rmq';
import { DigestBatch, DigestState } from './digest.schema';

type DigestPost = { id: string; type: string; title?: string };
const key = 'readme';

function env(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Set ${name}`);
  return value;
}

@Injectable()
export class AppService implements OnModuleDestroy {
  private readonly logger = new Logger(AppService.name);
  private readonly users = client(queues.users);
  private readonly posts = client(queues.posts);
  private readonly jobs = client(queues.mail);
  private readonly sender = env('MAIL_FROM');
  private readonly smtp = createTransport(env('MAIL_SMTP_URL'), {
    disableFileAccess: true, disableUrlAccess: true,
  });

  constructor(@InjectModel(DigestState.name) private readonly state: Model<DigestState>) {}

  async onModuleDestroy() {
    await Promise.all([this.users.close(), this.posts.close(), this.jobs.close()]);
    this.smtp.close();
  }

  enqueue() {
    return firstValueFrom(this.jobs.emit('digest.requested', {}).pipe(timeout(5000)));
  }

  private async prepareBatch(since: Date): Promise<DigestBatch | undefined> {
    const until = new Date();
    const [posts, recipients] = await Promise.all([
      firstValueFrom(this.posts.send<DigestPost[]>('digest.posts', {
        since: since.toISOString(), until: until.toISOString(),
      }).pipe(timeout(10000))),
      firstValueFrom(this.users.send<string[]>('digest.recipients', {}).pipe(timeout(10000))),
    ]);
    if (!posts.length || !recipients.length) return undefined;
    const text = posts.map((post) => `- ${post.title || post.type} (/posts/${post.id})`).join('\n');
    const batch = { until, text, recipients, delivered: [] };
    await this.state.updateOne({ _id: key }, { $set: { batch } }).exec();
    return batch;
  }

  async send() {
    const state = await this.state.findOneAndUpdate(
      { _id: key }, { $setOnInsert: { since: new Date(0) } },
      { upsert: true, new: true },
    ).lean().exec();
    if (!state) throw new Error('Digest state unavailable');
    const batch = state.batch ?? await this.prepareBatch(state.since);
    if (!batch) return;
    const delivered = new Set(batch.delivered);
    let failures = 0;
    for (const to of batch.recipients) {
      if (delivered.has(to)) continue;
      try {
        await this.smtp.sendMail({ from: this.sender, to, subject: 'Новые публикации Readme', text: batch.text });
      } catch {
        failures++;
        continue;
      }
      await this.state.updateOne({ _id: key }, { $addToSet: { 'batch.delivered': to } }).exec();
    }
    if (failures) throw new Error(`SMTP failed for ${failures} recipients`);
    await this.state.updateOne({ _id: key }, { $set: { since: batch.until }, $unset: { batch: 1 } }).exec();
    this.logger.log(`Digest delivered to ${batch.recipients.length} recipients`);
  }
}

