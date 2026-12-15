import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsOptional, IsString, IsUUID, Length } from 'class-validator';
import type { User } from '../../../../libs/shared-types/src';

export class LoginDto {
  @ApiProperty({ example: 'reader@example.com' })
  @Transform(({ value }) => typeof value === 'string' ? value.trim().toLowerCase() : value)
  @IsEmail()
  email!: string;

  @ApiProperty({ minLength: 6, maxLength: 12, example: 'Secret123' })
  @IsString()
  @Length(6, 12)
  password!: string;
}

export class RegisterDto extends LoginDto {
  @ApiProperty({ example: 'Анна Зуева' })
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @Length(3, 50)
  name!: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  avatarId?: string;
}

export class PasswordDto {
  @ApiProperty({ minLength: 6, maxLength: 12 })
  @IsString()
  @Length(6, 12)
  currentPassword!: string;

  @ApiProperty({ minLength: 6, maxLength: 12 })
  @IsString()
  @Length(6, 12)
  newPassword!: string;
}

export class UserDto implements User {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'email' }) email!: string;
  @ApiProperty() name!: string;
  @ApiPropertyOptional({ format: 'uuid' }) avatarId?: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty() followersCount!: number;
}

export class TokenDto {
  @ApiProperty() accessToken!: string;
  @ApiProperty() refreshToken!: string;
}


export class RefreshDto {
  @ApiProperty()
  @IsString()
  @Length(1, 4096)
  refreshToken!: string;
}
