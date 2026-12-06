import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { UserEntity } from './user.entity';

@Injectable()
export class UserRepository {
  private readonly users = new Map<string, UserEntity>();
  private readonly emails = new Map<string, string>();
  private readonly following = new Map<string, Set<string>>();

  save(entity: UserEntity) {
    const { id, email } = entity.publicData();
    if (this.emails.has(email)) throw new ConflictException('Email already registered');
    this.users.set(id, entity);
    this.emails.set(email, id);
  }

  byEmail(email: string) {
    const id = this.emails.get(email);
    return id ? this.users.get(id) : undefined;
  }

  byId(id: string) {
    const user = this.users.get(id);
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  setFollow(id: string, targetId: string, active: boolean) {
    this.byId(id);
    this.byId(targetId);
    const ids = this.following.get(id) ?? new Set<string>();
    if (active) ids.add(targetId);
    else ids.delete(targetId);
    this.following.set(id, ids);
  }

  followers(id: string) {
    return [...this.following.values()].filter((ids) => ids.has(id)).length;
  }
}

