import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { issueTokens, verifyToken } from '../../../../libs/shared-rest/src';
import { LoginDto, PasswordDto, RegisterDto } from './user.dto';
import { UserEntity } from './user.entity';
import { UserRepository } from './user.repository';

@Injectable()
export class AppService {
  constructor(private readonly users: UserRepository) {}

  async register(input: RegisterDto) {
    const user = await UserEntity.create(input.email, input.name, input.password, input.avatarId);
    await this.users.save(user);
    return this.details(user.publicData().id);
  }

  async login(input: LoginDto) {
    const user = await this.users.byEmail(input.email);
    if (!user || !await user.comparePassword(input.password)) {
      throw new UnauthorizedException('Invalid email or password');
    }
    return issueTokens(user.publicData().id);
  }

  async refresh(token: string) {
    const id = await verifyToken(token, 'refresh');
    await this.users.byId(id);
    return issueTokens(id);
  }

  async details(id: string) {
    const user = await this.users.byId(id);
    return { ...user.publicData(), followersCount: await this.users.followers(id) };
  }

  async changePassword(id: string, passwords: PasswordDto) {
    const user = await this.users.byId(id);
    if (!await user.comparePassword(passwords.currentPassword)) {
      throw new UnauthorizedException('Invalid current password');
    }
    const previousHash = user.toRecord().passwordHash;
    await user.changePassword(passwords.newPassword);
    await this.users.updatePassword(user, previousHash);
  }

  follow(id: string, targetId: string, active: boolean) {
    if (id === targetId) throw new BadRequestException('Cannot follow yourself');
    return this.users.setFollow(id, targetId, active);
  }
}

