import { Controller, HttpCode, Logger, Post, ServiceUnavailableException, UseGuards } from '@nestjs/common';
import { Ctx, EventPattern, RmqContext } from '@nestjs/microservices';
import { ApiAcceptedResponse, ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '../../../../libs/shared-rest/src';
import { AppService } from './app.service';

@ApiTags('Mail')
@Controller('notifications')
export class AppController {
  private readonly logger = new Logger(AppController.name);
  constructor(private readonly mail: AppService) {}

  @Post('digest')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(202)
  @ApiAcceptedResponse({ description: 'Digest job accepted by RabbitMQ' })
  async enqueue() {
    try {
      await this.mail.enqueue();
      return { queued: true };
    } catch {
      throw new ServiceUnavailableException('RabbitMQ unavailable');
    }
  }

  @EventPattern('digest.requested')
  async send(@Ctx() context: RmqContext) {
    const channel = context.getChannelRef();
    const message = context.getMessage();
    try {
      await this.mail.send();
      channel.ack(message);
    } catch (error) {
      this.logger.error(error instanceof Error ? error.message : 'Digest job failed');
      channel.nack(message, false, false);
    }
  }
}

