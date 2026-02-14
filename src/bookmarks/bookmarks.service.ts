import { Injectable } from '@nestjs/common';
import { SupabaseService } from '../supabase/supabase.service';
import { CreateBookmarkDto } from './dto/create-bookmark.dto';

@Injectable()
export class BookmarksService {
  constructor(private readonly supabaseService: SupabaseService) {}

  private isValidUrl(url: string): boolean {
    try {
      new URL(url);
      return true;
    } catch {
      return false;
    }
  }

  async createCategory(name: string) {
    const { data, error } = await this.supabaseService
      .getClient()
      .from('categories')
      .insert([{ name }])
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async getCategories() {
    const { data, error } = await this.supabaseService
      .getClient()
      .from('categories')
      .select('*')
      .order('name');

    if (error) throw error;
    return data;
  }

  async createBookmark(createBookmarkDto: CreateBookmarkDto): Promise<{ success: true } | { success: false; message: string }> {
    if (!this.isValidUrl(createBookmarkDto.url)) {
      return { success: false, message: 'Invalid URL' };
    }

    const row: Record<string, unknown> = {
      url: createBookmarkDto.url,
      creator_email: createBookmarkDto.creator_email,
    };
    if (createBookmarkDto.cover_photo_url != null && createBookmarkDto.cover_photo_url !== '') {
      row.cover_photo_url = createBookmarkDto.cover_photo_url;
    }
    if (createBookmarkDto.title != null && createBookmarkDto.title !== '') {
      row.title = createBookmarkDto.title;
    }

    const { error } = await this.supabaseService
      .getClient()
      .from('bookmarks')
      .insert([row]);

    if (error) {
      return { success: false, message: error.message };
    }
    return { success: true };
  }

  async removeBookmark(id: string) {
    const { error } = await this.supabaseService
      .getClient()
      .from('bookmarks')
      .delete()
      .eq('id', id);

    if (error) throw error;
    return { message: 'Bookmark removed successfully' };
  }
}
