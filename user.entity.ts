import { compare, hash } from 'bcrypt';
import { randomUUID } from 'node:crypto';
import type { User } from '../../../../libs/shared-types/src';

export class UserEntity {
  private constructor(private readonly user: User, private passwordHash: string) {}

  static async create(email: string, name: string, password: string, avatarId?: string) {
    return new UserEntity(
      { id: randomUUID(), email, name, avatarId, createdAt: new Date().toISOString() },
      await hash(password, 10),
    );
  }

  static fromRecord(record: User & { passwordHash: string }) {
    const { id, email, name, avatarId, createdAt, passwordHash } = record;
    return new UserEntity({ id, email, name, avatarId, createdAt }, passwordHash);
  }

  toRecord() {
    return { ...this.publicData(), passwordHash: this.passwordHash };
  }

  comparePassword(password: string) {
    return compare(password, this.passwordHash);
  }

  async changePassword(password: string) {
    this.passwordHash = await hash(password, 10);
  }

  publicData(): User {
    return { ...this.user };
  }
}

