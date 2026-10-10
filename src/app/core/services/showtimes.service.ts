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

  // obtengo las funciones de la pelicula
  async getShowtimesForMovie(movieId: string): Promise<Showtime[]> {
    const now = new Date();
    // filtro desde la hora actual
    const cutoffTime = new Date(now.getTime() - 15 * 60 * 1000);

    try {
      const { data, error } = await this.supabase.api
        .from('showtimes')
        .select(`
          *,
          rooms (name, capacity)
        `)
        .eq('movie_id', movieId)
        .eq('is_available', true)
        .gte('start_time', cutoffTime.toISOString())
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

      const generated = this.generateDefaultShowtimes(movieId);
      return generated.filter(s => new Date(s.startTime).getTime() > cutoffTime.getTime());
    } catch {
      const generated = this.generateDefaultShowtimes(movieId);
      return generated.filter(s => new Date(s.startTime).getTime() > cutoffTime.getTime());
    }
  }

  // busco una funcion por id
  async getShowtimeById(id: string): Promise<Showtime | null> {
    if (!id) return null;

    // si es un id sintetico
    if (id.startsWith('showtime-')) {
      const parts = id.split('-');
      const movieId = parts.length >= 4 ? parts.slice(1, -2).join('-') : (parts.length >= 2 ? parts[1] : id);
      const list = await this.getShowtimesForMovie(movieId);
      const found = list.find(s => s.id === id);
      if (found) return found;
    }

    // si no busco en la bd
    try {
      const { data, error } = await this.supabase.api
        .from('showtimes')
        .select(`
          *,
          rooms (name, capacity)
        `)
        .eq('id', id)
        .maybeSingle();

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

  // calculo un hash numerico del id
  private getMovieHash(movieId: string): number {
    let hash = 0;
    for (let i = 0; i < movieId.length; i++) {
      hash = (hash << 5) - hash + movieId.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash);
  }

  // genero funciones por defecto para la pelicula
  private generateDefaultShowtimes(movieId: string): Showtime[] {
    const today = new Date();
    const movie = this.moviesService.movies().find(m => m.id === movieId);

    // formatos de la pelicula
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

    // variaciones de horarios
    const hourSchedules = [
      [15, 18, 21],
      [16, 19, 22],
      [14, 17, 20],
      [17, 20, 23]
    ];

    // genero funciones para los proximos 30 dias
    for (let dayOffset = 0; dayOffset < 30; dayOffset++) {
      // hoy muestro todas las peliculas
      const isScheduledToday = dayOffset === 0 || ((movieHash + dayOffset * 7) % 4) !== 0;

      if (!isScheduledToday) {
        continue;
      }

      // elijo horarios
      const scheduleIdx = (movieHash + dayOffset) % hourSchedules.length;
      const baseHours = hourSchedules[scheduleIdx];

      baseHours.forEach((hour, idx) => {
        const start = new Date(today);
        start.setDate(today.getDate() + dayOffset);

        // si es hoy y la hora paso la muevo a mas tarde
        let targetHour = hour;
        if (dayOffset === 0 && hour <= today.getHours()) {
          targetHour = Math.min(23, today.getHours() + (idx + 1) * 2);
        }

        // minutos de desfase
        const minuteOffset = ((movieHash + idx) % 4) * 15;
        start.setHours(targetHour, minuteOffset, 0, 0);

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
