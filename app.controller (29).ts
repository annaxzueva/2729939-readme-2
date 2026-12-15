import {
  Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiTags, ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AuthGuard, CurrentUser } from '../../../../libs/shared-rest/src';
import { AppService } from './app.service';
import { LoginDto, PasswordDto, RefreshDto, RegisterDto, TokenDto, UserDto } from './user.dto';

@ApiTags('Users')
@Controller()
export class AppController {
  constructor(private readonly users: AppService) {}

  @Post('auth/register')
  @ApiCreatedResponse({ type: UserDto })
  register(@Body() dto: RegisterDto) {
    return this.users.register(dto);
  }

  @Post('auth/login')
  @HttpCode(200)
  @ApiOkResponse({ type: TokenDto })
  @ApiUnauthorizedResponse()
  login(@Body() dto: LoginDto) {
    return this.users.login(dto);
  }

  @Post('auth/refresh')
  @HttpCode(200)
  @ApiOkResponse({ type: TokenDto })
  @ApiUnauthorizedResponse()
  refresh(@Body() dto: RefreshDto) {
    return this.users.refresh(dto.refreshToken);
  }

  @Get('users/me')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOkResponse({ type: UserDto })
  me(@CurrentUser() id: string) {
    return this.users.details(id);
  }

  @Get('users/:id')
  @ApiOkResponse({ type: UserDto })
  details(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.details(id);
  }

  @Patch('auth/password')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(204)
  async changePassword(@CurrentUser() id: string, @Body() dto: PasswordDto) {
    await this.users.changePassword(id, dto);
  }

  @Put('users/:id/follow')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(204)
  follow(@CurrentUser() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.users.follow(userId, id, true);
  }

  @Delete('users/:id/follow')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(204)
  unfollow(@CurrentUser() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.users.follow(userId, id, false);
  }
}

