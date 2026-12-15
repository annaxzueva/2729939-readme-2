import {
  Controller, Get, Param, ParseEnumPipe, ParseUUIDPipe, Post, StreamableFile, UploadedFile, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOkResponse, ApiParam, ApiProduces, ApiTags } from '@nestjs/swagger';
import { AuthGuard, CurrentUser } from '../../../../libs/shared-rest/src';
import { AppService } from './app.service';

enum ImageKind {
  Avatar = 'avatar',
  Photo = 'photo',
}

@ApiTags('Media')
@Controller('media')
export class AppController {
  constructor(private readonly media: AppService) {}

  @Post(':kind')
  @UseGuards(AuthGuard)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 1024 * 1024, files: 1 } }))
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @ApiParam({ name: 'kind', enum: ImageKind })
  @ApiBody({ schema: { type: 'object', required: ['file'], properties: {
    file: { type: 'string', format: 'binary' },
  } } })
  upload(@CurrentUser() userId: string, @Param('kind', new ParseEnumPipe(ImageKind)) kind: ImageKind,
    @UploadedFile() file: { buffer: Buffer } | undefined) {
    return this.media.upload(userId, file?.buffer, kind);
  }

  @Get(':id')
  @ApiProduces('image/png', 'image/jpeg')
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  download(@Param('id', ParseUUIDPipe) id: string) {
    const { bytes, mimeType, size } = this.media.image(id);
    return new StreamableFile(bytes, { type: mimeType, length: size });
  }
}

