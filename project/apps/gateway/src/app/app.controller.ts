import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { AppService } from './app.service';

@ApiTags('Gateway')
@Controller('services')
export class AppController {
  constructor(private readonly gateway: AppService) {}

  @Get()
  @ApiOkResponse({ description: 'List of local APIs and links to their OpenAPI documentation',
    schema: { type: 'array', items: { type: 'object', required: ['name', 'docs'], properties: {
      name: { type: 'string' }, docs: { type: 'string', format: 'uri' },
    } } } })
  list() {
    return this.gateway.services();
  }
}

