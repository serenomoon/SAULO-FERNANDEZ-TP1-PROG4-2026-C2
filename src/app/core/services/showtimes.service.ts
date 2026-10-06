import { Injectable, inject } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { Showtime } from '../models/showtime.model';

@Injectable({
  providedIn: 'root'
})
export class ShowtimesService {
  private supabase = inject(SupabaseService);

  /**
   * Obtiene las funciones disponibles para una película específica
   */
  async getShowtimesForMovie(movieId: string): Promise<Showtime[]> {
    try {
      const { data, error } = await this.supabase.api
        .from('showtimes')
        .select(`
          *,
          rooms (name, capacity)
        `)
        .eq('movie_id', movieId)
        .eq('is_available', true)
        .order('start_time', { ascending: true });

      if (!error && data && data.length > 0) {
        return data.map(item => ({
          id: item.id,
          movieId: item.movie_id,
          roomId: item.room_id,
          roomName: item.rooms?.name || 'Sala VIP Principal',
          startTime: item.start_time,
          endTime: item.end_time,
          format: item.format || '2D',
          language: item.language || 'Subtitulada',
          baseTicketPrice: parseFloat(item.base_ticket_price) || 4500,
          isAvailable: item.is_available
        }));
      }

      return this.generateDefaultShowtimes(movieId);
    } catch {
      return this.generateDefaultShowtimes(movieId);
    }
  }

  /**
   * Obtiene una función por su ID
   */
  async getShowtimeById(id: string): Promise<Showtime | null> {
    try {
      const { data, error } = await this.supabase.api
        .from('showtimes')
        .select(`
          *,
          rooms (name, capacity)
        `)
        .eq('id', id)
        .single();

      if (!error && data) {
        return {
          id: data.id,
          movieId: data.movie_id,
          roomId: data.room_id,
          roomName: data.rooms?.name || 'Sala VIP Principal',
          startTime: data.start_time,
          endTime: data.end_time,
          format: data.format || '2D',
          language: data.language || 'Subtitulada',
          baseTicketPrice: parseFloat(data.base_ticket_price) || 4500,
          isAvailable: data.is_available
        };
      }
      return null;
    } catch {
      return null;
    }
  }

  /**
   * Genera funciones por defecto para pruebas de desarrollo
   */
  private generateDefaultShowtimes(movieId: string): Showtime[] {
    const today = new Date();
    const formats: ('2D' | '3D' | '4D')[] = ['2D', '3D', '4D'];
    const languages: ('Castellano' | 'Subtitulada')[] = ['Subtitulada', 'Castellano'];
    const rooms = [
      { id: 'room-1', name: 'Sala 1 - Principal (Dolby Atmos)', price: 4500 },
      { id: 'room-2', name: 'Sala 2 - VIP Experience 4D', price: 6000 }
    ];

    const showtimes: Showtime[] = [];
    const hours = [16, 19, 22];

    hours.forEach((hour, idx) => {
      const start = new Date(today);
      start.setHours(hour, 30, 0, 0);

      const end = new Date(start);
      end.setHours(start.getHours() + 2, start.getMinutes() + 15);

      const room = rooms[idx % rooms.length];

      showtimes.push({
        id: `showtime-${movieId}-${idx}`,
        movieId,
        roomId: room.id,
        roomName: room.name,
        startTime: start.toISOString(),
        endTime: end.toISOString(),
        format: formats[idx % formats.length],
        language: languages[idx % languages.length],
        baseTicketPrice: room.price,
        isAvailable: true
      });
    });

    return showtimes;
  }
}
