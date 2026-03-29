import { randomInt } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { RawDbService } from '../pg-driver/raw-db.service';
import { CreateNoteDto } from './dto/create-note.dto';

const IDENTIFIER_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const MAX_IDENTIFIER_ATTEMPTS = 12;

export type NoteRow = {
  id: string;
  identifier: string;
  creator_email: string;
  content_url: string;
  threshold: number;
  status: string;
  is_notified: boolean;
  created_at: Date;
  unlocked_at: Date | null;
};

/** GET /notes：建立者一律可見 content_url；參與者僅在 completed 時可見。 */
export type NoteListItem = Omit<NoteRow, 'content_url'> & {
  content_url: string | null;
  /** 目前 participants 表內該紙條的參與者人數（不含建立者）。 */
  participant_count: number;
};

export type ParticipantRow = {
  id: string;
  note_id: string;
  email: string;
  created_at: Date;
};

@Injectable()
export class NotesService {
  constructor(private readonly rawDb: RawDbService) {}

  private randomIdentifier(): string {
    let s = '';
    for (let i = 0; i < 6; i++) {
      s += IDENTIFIER_ALPHABET[randomInt(0, IDENTIFIER_ALPHABET.length)];
    }
    return s;
  }

  private mapNoteRow(row: {
    id: string | number | bigint;
    identifier: string;
    creator_email: string;
    content_url: string;
    threshold: number;
    status: string;
    is_notified: boolean;
    created_at: Date;
    unlocked_at: Date | null;
  }): NoteRow {
    return {
      id: String(row.id),
      identifier: row.identifier,
      creator_email: row.creator_email,
      content_url: row.content_url,
      threshold: row.threshold,
      status: row.status,
      is_notified: row.is_notified,
      created_at: row.created_at,
      unlocked_at: row.unlocked_at,
    };
  }

  private toListItem(
    row: NoteRow,
    requester_email: string,
    participant_count: number,
  ): NoteListItem {
    const req = requester_email.trim().toLowerCase();
    const isCreator = row.creator_email.trim().toLowerCase() === req;
    const showContentUrl = isCreator || row.status === 'completed';
    return {
      ...row,
      content_url: showContentUrl ? row.content_url : null,
      participant_count,
    };
  }

  async createNote(
    creator_email: string,
    dto: CreateNoteDto,
  ): Promise<NoteRow> {
    const threshold = dto.threshold ?? 1;

    for (let attempt = 0; attempt < MAX_IDENTIFIER_ATTEMPTS; attempt++) {
      const identifier = this.randomIdentifier();
      try {
        const result = await this.rawDb.query<{
          id: string | number | bigint;
          identifier: string;
          creator_email: string;
          content_url: string;
          threshold: number;
          status: string;
          is_notified: boolean;
          created_at: Date;
          unlocked_at: Date | null;
        }>(
          `
          INSERT INTO notes (identifier, creator_email, content_url, threshold)
          VALUES ($1, $2, $3, $4)
          RETURNING
            id,
            identifier,
            creator_email,
            content_url,
            threshold,
            status,
            is_notified,
            created_at,
            unlocked_at
          `,
          [identifier, creator_email, dto.content_url, threshold],
        );
        const row = result.rows[0];
        if (!row) {
          throw new ConflictException('Failed to create note');
        }
        return this.mapNoteRow(row);
      } catch (err: unknown) {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? (err as { code?: string }).code
            : undefined;
        if (code === '23505') {
          continue;
        }
        throw err;
      }
    }

    throw new ConflictException('Could not allocate a unique note identifier');
  }

  async listNotes(requester_email: string): Promise<NoteListItem[]> {
    const result = await this.rawDb.query<{
      id: string | number | bigint;
      identifier: string;
      creator_email: string;
      content_url: string;
      threshold: number;
      status: string;
      is_notified: boolean;
      created_at: Date;
      unlocked_at: Date | null;
      participant_count: string | number;
    }>(
      `
      SELECT
        n.id,
        n.identifier,
        n.creator_email,
        n.content_url,
        n.threshold,
        n.status,
        n.is_notified,
        n.created_at,
        n.unlocked_at,
        (
          SELECT COUNT(*)::int
          FROM participants p
          WHERE p.note_id = n.id
        ) AS participant_count
      FROM notes n
      WHERE n.creator_email = $1
         OR EXISTS (
           SELECT 1 FROM participants p
           WHERE p.note_id = n.id AND p.email = $1
         )
      ORDER BY n.created_at DESC
      `,
      [requester_email],
    );
    return result.rows.map((row) => {
      const pc = row.participant_count;
      const participant_count =
        typeof pc === 'string' ? parseInt(pc, 10) : Number(pc);
      return this.toListItem(
        this.mapNoteRow(row),
        requester_email,
        Number.isFinite(participant_count) ? participant_count : 0,
      );
    });
  }

  private async requireNoteByIdentifier(
    ident: string,
  ): Promise<{ id: string | number | bigint; creator_email: string }> {
    const noteResult = await this.rawDb.query<{
      id: string | number | bigint;
      creator_email: string;
    }>(`SELECT id, creator_email FROM notes WHERE identifier = $1`, [ident]);
    const note = noteResult.rows[0];
    if (!note) {
      throw new NotFoundException('Note not found');
    }
    return note;
  }

  private async insertParticipantForNote(
    note: { id: string | number | bigint; creator_email: string },
    participant: string,
  ): Promise<ParticipantRow> {
    if (participant === note.creator_email.trim().toLowerCase()) {
      throw new BadRequestException(
        'Creator does not need to be added as a participant',
      );
    }

    try {
      const insert = await this.rawDb.query<{
        id: string | number | bigint;
        note_id: string | number | bigint;
        email: string;
        created_at: Date;
      }>(
        `
        INSERT INTO participants (note_id, email)
        VALUES ($1, $2)
        RETURNING id, note_id, email, created_at
        `,
        [note.id, participant],
      );
      const row = insert.rows[0];
      if (!row) {
        throw new ConflictException('Failed to add participant');
      }
      return {
        id: String(row.id),
        note_id: String(row.note_id),
        email: row.email,
        created_at: row.created_at,
      };
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? (err as { code?: string }).code
          : undefined;
      if (code === '23505') {
        throw new ConflictException('Participant already added');
      }
      throw err;
    }
  }

  /**
   * 由紙條建立者新增一名參與者（依 notes.identifier 查找紙條）。
   */
  async addParticipant(
    requester_email: string,
    note_identifier: string,
    participant_email: string,
  ): Promise<ParticipantRow> {
    const req = requester_email.trim().toLowerCase();
    const participant = participant_email.trim().toLowerCase();
    const ident = note_identifier.trim();

    const note = await this.requireNoteByIdentifier(ident);
    if (note.creator_email.trim().toLowerCase() !== req) {
      throw new ForbiddenException(
        'Only the note creator can add participants',
      );
    }
    return this.insertParticipantForNote(note, participant);
  }

  /**
   * 內部 API（已驗證 INTERNAL_SECRET）：依紙條辨識碼新增參與者，不比對建立者 email。
   */
  async addParticipantInternal(
    note_identifier: string,
    participant_email: string,
  ): Promise<ParticipantRow> {
    const participant = participant_email.trim().toLowerCase();
    const ident = note_identifier.trim();
    const note = await this.requireNoteByIdentifier(ident);
    return this.insertParticipantForNote(note, participant);
  }
}
