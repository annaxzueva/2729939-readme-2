import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { issueToken } from '../../../../libs/shared-rest/src';
import { LoginDto, PasswordDto, RegisterDto } from './user.dto';
import { UserEntity } from './user.entity';
import { UserRepository } from './user.repository';

@Injectable()
export class AppService {
  constructor(private readonly users: UserRepository) {}

  async register(input: RegisterDto) {
    const user = await UserEntity.create(input.email, input.name, input.password, input.avatarId);
    this.users.save(user);
    return this.details(user.publicData().id);
  }

  async login(input: LoginDto) {
    const user = this.users.byEmail(input.email);
    if (!user || !await user.comparePassword(input.password)) {
      throw new UnauthorizedException('Invalid email or password');
    }
    return { accessToken: await issueToken(user.publicData().id) };
  }

  details(id: string) {
    return { ...this.users.byId(id).publicData(), followersCount: this.users.followers(id) };
  }

  async changePassword(id: string, passwords: PasswordDto) {
    const user = this.users.byId(id);
    if (!await user.comparePassword(passwords.currentPassword)) {
      throw new UnauthorizedException('Invalid current password');
    }
    await user.changePassword(passwords.newPassword);
  }

  follow(id: string, targetId: string, active: boolean) {
    if (id === targetId) throw new BadRequestException('Cannot follow yourself');
    this.users.setFollow(id, targetId, active);
  }
}

