import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBody,
  ApiCreatedResponse,
  ApiHeader,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ParticipantResponseDto } from '../notes/dto/participant-response.dto';
import { NotesService } from '../notes/notes.service';
import { InternalAddParticipantDto } from './dto/internal-add-participant.dto';
import { InternalSecretGuard } from './guards/internal-secret.guard';

@ApiTags('internal')
@Controller('internal/notes')
@UseGuards(InternalSecretGuard)
export class InternalNotesParticipantsController {
  constructor(private readonly notesService: NotesService) {}

  @Post(':identifier/participants')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: '內部新增紙條參與者',
    description:
      '等同原 POST /notes/:identifier/participants：依紙條辨識碼加入參與者。以 body 提供 creator_email（須為該紙條建立者）、email（參與者）；驗證使用 x-internal-secret（INTERNAL_SECRET），不需 JWT。',
  })
  @ApiHeader({
    name: 'x-internal-secret',
    description: '內部 API 密鑰，與環境變數 INTERNAL_SECRET 一致',
    required: true,
  })
  @ApiParam({
    name: 'identifier',
    description: '紙條對外辨識碼（6 字元）',
    example: 'aB3xY9',
  })
  @ApiBody({
    type: InternalAddParticipantDto,
    examples: {
      default: {
        summary: '請求範例',
        value: {
          creator_email: 'owner@example.com',
          email: 'friend@example.com',
        },
      },
    },
  })
  @ApiCreatedResponse({
    description: '新增成功，回傳參與者一筆',
    type: ParticipantResponseDto,
  })
  @ApiResponse({
    status: 403,
    description: 'Forbidden - x-internal-secret 不存在或錯誤',
  })
  addParticipant(
    @Param('identifier') identifier: string,
    @Body() dto: InternalAddParticipantDto,
  ) {
    return this.notesService.addParticipant(
      dto.creator_email,
      identifier,
      dto.email,
    );
  }
}
