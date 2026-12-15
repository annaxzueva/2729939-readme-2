import { Controller } from '@nestjs/common';
import { MessagePattern } from '@nestjs/microservices';
import { UserRepository } from './user.repository';

@Controller()
export class MailQueryController {
  constructor(private readonly users: UserRepository) {}

  @MessagePattern('digest.recipients')
  recipients() {
    return this.users.emails();
  }
}

