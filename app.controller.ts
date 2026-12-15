import { All, Controller, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { AppService } from './app.service';

@ApiTags('Authentication and users')
@Controller()
export class UsersController {
  constructor(private readonly gateway: AppService) {}

  @All('auth/{*path}')
  @ApiOperation({ summary: 'Registration, login, refresh token and password change' })
  @ApiBearerAuth()
  auth(@Req() req: Request, @Res() res: Response) { return this.gateway.forward('users', req, res); }

  @All('users/{*path}')
  @ApiOperation({ summary: 'User profile and subscriptions' })
  @ApiBearerAuth()
  users(@Req() req: Request, @Res() res: Response) { return this.gateway.forward('users', req, res); }
}

@ApiTags('Posts and comments')
@Controller('posts')
export class PostsController {
  constructor(private readonly gateway: AppService) {}

  @All()
  @ApiOperation({ summary: 'List or create publications' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'type', required: false, type: String })
  @ApiQuery({ name: 'tag', required: false, type: String })
  @ApiBearerAuth()
  root(@Req() req: Request, @Res() res: Response) { return this.gateway.forward('posts', req, res); }

  @All('{*path}')
  @ApiOperation({ summary: 'Details, search, drafts, likes, reposts and comments' })
  @ApiBearerAuth()
  paths(@Req() req: Request, @Res() res: Response) { return this.gateway.forward('posts', req, res); }
}

@ApiTags('Media')
@Controller('media')
export class MediaController {
  constructor(private readonly gateway: AppService) {}

  @All(':id')
  @ApiOperation({ summary: 'Upload an avatar/photo or download a media file' })
  @ApiParam({ name: 'id', description: 'Media ID for GET; avatar or photo for POST' })
  @ApiBearerAuth()
  item(@Req() req: Request, @Res() res: Response) { return this.gateway.forward('media', req, res); }
}
