import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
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
  ApiTags,
} from '@nestjs/swagger';
import { Request } from 'express';
import { SupabaseJwtPayload } from '../auth/guards/supabase-auth.guard';
import { CreateNoteDto } from './dto/create-note.dto';
import { NoteListItemDto } from './dto/note-list-item.dto';
import { NoteResponseDto } from './dto/note-response.dto';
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
    summary: '取得紙條列表',
    description:
      '依登入者 email 查詢該使用者建立的紙條，以及其在 participants 表中參與的紙條；合併後依建立時間降序。建立者對自己的紙條任何狀態皆回傳 content_url；參與者僅在該紙條 status 為 completed 時回傳 content_url，否則為 null。每筆含 participant_count（目前參與者人數）。',
  })
  @ApiOkResponse({
    description: '紙條陣列',
    type: NoteListItemDto,
    isArray: true,
  })
  @Get()
  list(@Req() request: Request) {
    return this.notesService.listNotes(this.getRequesterEmail(request));
  }
}
