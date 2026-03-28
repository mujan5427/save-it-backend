import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Request } from 'express';
import { SupabaseJwtPayload } from '../auth/guards/supabase-auth.guard';
import { AddParticipantDto } from './dto/add-participant.dto';
import { CreateNoteDto } from './dto/create-note.dto';
import { NoteResponseDto } from './dto/note-response.dto';
import { ParticipantResponseDto } from './dto/participant-response.dto';
import { NotesService } from './notes.service';

@ApiTags('notes')
@ApiBearerAuth('bearer')
@ApiHeader({
  name: 'Authorization',
  description: 'Bearer <access_token>，請填入 Supabase Auth 的 access token',
  required: true,
})
@Controller('notes')
export class NotesController {
  constructor(private readonly notesService: NotesService) {}

  private getRequesterEmail(request: Request): string {
    const user = (request as Request & { user?: SupabaseJwtPayload }).user;
    const email = user?.email?.trim();
    if (!email) {
      throw new UnauthorizedException('Authenticated user email is required');
    }
    return email;
  }

  @ApiOperation({
    summary: '新增紙條',
    description:
      '請求 body 僅支援：`content_url`（必填）、`threshold`（選填，1–30，預設 1）。無其他欄位。',
  })
  @ApiBody({
    type: CreateNoteDto,
    examples: {
      onlyContentUrl: {
        summary: '僅必填',
        value: { content_url: 'https://example.com/article' },
      },
      withThreshold: {
        summary: '含門檻',
        value: { content_url: 'https://example.com/article', threshold: 5 },
      },
    },
  })
  @ApiCreatedResponse({
    description: '建立成功，回傳紙條一筆',
    type: NoteResponseDto,
  })
  @HttpCode(HttpStatus.CREATED)
  @Post()
  create(@Req() request: Request, @Body() dto: CreateNoteDto) {
    return this.notesService.createNote(this.getRequesterEmail(request), dto);
  }

  @ApiOperation({
    summary: '新增參與者',
    description:
      '依紙條對外辨識碼 `identifier` 將一名使用者加入參與者。僅紙條建立者可操作；不可將建立者本人再加入 participants。',
  })
  @ApiParam({
    name: 'identifier',
    description: '紙條對外辨識碼（6 字元）',
    example: 'aB3xY9',
  })
  @ApiBody({ type: AddParticipantDto })
  @ApiCreatedResponse({
    description: '新增成功，回傳參與者一筆',
    type: ParticipantResponseDto,
  })
  @HttpCode(HttpStatus.CREATED)
  @Post(':identifier/participants')
  addParticipant(
    @Req() request: Request,
    @Param('identifier') identifier: string,
    @Body() dto: AddParticipantDto,
  ) {
    return this.notesService.addParticipant(
      this.getRequesterEmail(request),
      identifier,
      dto.email,
    );
  }

  @ApiOperation({
    summary: '取得紙條列表',
    description:
      '依登入者 email 查詢該使用者建立的紙條，以及其在 participants 表中參與的紙條；合併後依建立時間降序',
  })
  @ApiOkResponse({
    description: '紙條陣列',
    type: NoteResponseDto,
    isArray: true,
  })
  @Get()
  list(@Req() request: Request) {
    return this.notesService.listNotes(this.getRequesterEmail(request));
  }
}
