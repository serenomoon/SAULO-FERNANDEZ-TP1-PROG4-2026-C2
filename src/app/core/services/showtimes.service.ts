import { Injectable, inject } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { MoviesService } from './movies.service';
import { Showtime } from '../models/showtime.model';
import { MovieFormat, MovieLanguage } from '../models/movie.model';

@Injectable({
  providedIn: 'root'
})
export class ShowtimesService {
  private supabase = inject(SupabaseService);
  private moviesService = inject(MoviesService);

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
   * Genera un hash numérico simple a partir del ID de la película
   */
  private getMovieHash(movieId: string): number {
    let hash = 0;
    for (let i = 0; i < movieId.length; i++) {
      hash = (hash << 5) - hash + movieId.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash);
  }

  /**
   * Genera funciones por defecto respetando los formatos soportados por la película
   * e intercalando días y horarios para una cartelera variada.
   */
  private generateDefaultShowtimes(movieId: string): Showtime[] {
    const today = new Date();
    const movie = this.moviesService.movies().find(m => m.id === movieId);

    // Formatos reales definidos en la película
    const movieFormats: MovieFormat[] = (movie?.formats && movie.formats.length > 0)
      ? movie.formats
      : ['2D', '3D'];

    const languages: MovieLanguage[] = (movie?.languages && movie.languages.length > 0)
      ? movie.languages
      : ['Subtitulada', 'Castellano'];

    const rooms = [
      { id: 'room-1', name: 'Sala 1 - Principal (Dolby Atmos)', price: 4500 },
      { id: 'room-2', name: 'Sala 2 - VIP Experience', price: 6000 },
      { id: 'room-3', name: 'Sala 3 - MacroXE 4D', price: 7200 }
    ];

    const showtimes: Showtime[] = [];
    const movieHash = this.getMovieHash(movieId);

    // Variaciones de horarios para alternar según película y día
    const hourSchedules = [
      [15, 18, 21],
      [16, 19, 22],
      [14, 17, 20],
      [17, 20, 23]
    ];

    // Generar funciones para los próximos 30 días
    for (let dayOffset = 0; dayOffset < 30; dayOffset++) {
      // HOY (dayOffset 0) muestra todas las películas. Para otros días, alternamos la presencia (~75% disponibilidad)
      const isScheduledToday = dayOffset === 0 || ((movieHash + dayOffset * 7) % 4) !== 0;

      if (!isScheduledToday) {
        continue;
      }

      // Seleccionar horarios según película y día
      const scheduleIdx = (movieHash + dayOffset) % hourSchedules.length;
      const baseHours = hourSchedules[scheduleIdx];

      baseHours.forEach((hour, idx) => {
        const start = new Date(today);
        start.setDate(today.getDate() + dayOffset);

        // Desfase de minutos (00, 15, 30, 45) según idx y película
        const minuteOffset = ((movieHash + idx) % 4) * 15;
        start.setHours(hour, minuteOffset, 0, 0);

        const end = new Date(start);
        end.setHours(start.getHours() + 2, start.getMinutes() + 15);

        const room = rooms[(movieHash + idx + dayOffset) % rooms.length];
        const selectedFormat = movieFormats[(idx + dayOffset) % movieFormats.length];
        const selectedLanguage = languages[(idx + dayOffset) % languages.length];

        showtimes.push({
          id: `showtime-${movieId}-${dayOffset}-${idx}`,
          movieId,
          roomId: room.id,
          roomName: room.name,
          startTime: start.toISOString(),
          endTime: end.toISOString(),
          format: selectedFormat,
          language: selectedLanguage,
          baseTicketPrice: room.price,
          isAvailable: true
        });
      });
    }

    return showtimes;
  }
}
