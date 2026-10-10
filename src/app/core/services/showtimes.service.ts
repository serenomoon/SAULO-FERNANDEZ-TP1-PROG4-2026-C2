import { Injectable, inject } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { MoviesService } from './movies.service';
import { Room, Showtime, ShowtimePattern } from '../models/showtime.model';
import { MovieFormat, MovieLanguage } from '../models/movie.model';

@Injectable({
  providedIn: 'root'
})
export class ShowtimesService {
  private supabase = inject(SupabaseService);
  private moviesService = inject(MoviesService);

  // obtengo todas las salas de la bd
  async getAllRooms(): Promise<Room[]> {
    try {
      const { data, error } = await this.supabase.api
        .from('rooms')
        .select('*')
        .order('name', { ascending: true });

      if (!error && data && data.length > 0) {
        return data.map((r: any) => ({
          id: r.id,
          name: r.name,
          capacity: r.capacity
        }));
      }
    } catch (e) {
      console.warn('Error al obtener salas de Supabase:', e);
    }

    return [
      { id: 'r1', name: 'Sala 1 - Principal (Dolby Atmos)', capacity: 400 },
      { id: 'r2', name: 'Sala 2 - VIP Experience', capacity: 200 },
      { id: 'r3', name: 'Sala 3 - MacroXE 4D', capacity: 300 }
    ];
  }

  // creo una nueva sala en la bd
  async createRoom(name: string, capacity: number = 400): Promise<{ success: boolean; message: string; room?: Room }> {
    try {
      const { data, error } = await this.supabase.api
        .from('rooms')
        .insert([{ name, capacity }])
        .select()
        .single();

      if (error) {
        return { success: false, message: `ERROR AL CREAR SALA: ${error.message}` };
      }

      return {
        success: true,
        message: `¡SALA "${name.toUpperCase()}" CREADA EXITOSAMENTE CON CAPACIDAD DE ${capacity} BUTACAS!`,
        room: { id: data.id, name: data.name, capacity: data.capacity }
      };
    } catch (e: any) {
      return { success: false, message: e?.message || 'Error inesperado al crear sala.' };
    }
  }

  // obtengo todas las funciones de la bd
  async getAllShowtimes(): Promise<Showtime[]> {
    try {
      const rooms = await this.getAllRooms();
      const { data, error } = await this.supabase.api
        .from('showtimes')
        .select('*')
        .order('start_time', { ascending: true });

      if (!error && data && data.length > 0) {
        const movies = this.moviesService.movies();
        return data.map((item: any) => {
          const foundMovie = movies.find(m => m.id === item.movie_id);
          const foundRoom = rooms.find(r => r.id === item.room_id);

          return {
            id: item.id,
            movieId: item.movie_id,
            movieTitle: foundMovie?.title || item.movie_title || 'Película Cine VIP',
            roomId: item.room_id,
            roomName: item.rooms?.name || foundRoom?.name || 'Sala Principal',
            startTime: item.start_time,
            endTime: item.end_time,
            format: item.format || '2D',
            language: item.language || 'Subtitulada',
            baseTicketPrice: parseFloat(item.base_ticket_price) || 4500,
            isAvailable: item.is_available ?? true
          };
        });
      }
    } catch (e) {
      console.warn('Error al obtener todas las funciones de Supabase:', e);
    }
    return [];
  }

  // me fijo que haya 30 min de diferencia entre funciones
  async validate30MinGap(
    roomId: string,
    startMs: number,
    endMs: number,
    excludeShowtimeId?: string
  ): Promise<{ valid: boolean; conflictingShowtime?: Showtime; errorMsg?: string }> {
    const allShowtimes = await this.getAllShowtimes();
    const GAP_MS = 30 * 60 * 1000;

    const roomShowtimes = allShowtimes.filter(s => s.roomId === roomId && s.id !== excludeShowtimeId);

    for (const st of roomShowtimes) {
      const stStart = new Date(st.startTime).getTime();
      const stEnd = new Date(st.endTime).getTime();

      const hasConflict = startMs < (stEnd + GAP_MS) && (endMs + GAP_MS) > stStart;

      if (hasConflict) {
        const startFormatted = new Date(stStart).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false }) + ' hs';
        const endFormatted = new Date(stEnd).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false }) + ' hs';
        return {
          valid: false,
          conflictingShowtime: st,
          errorMsg: `RF-15 SOLAPAMIENTO DE SALA: La sala "${st.roomName}" ya tiene programada la función "${st.movieTitle}" de ${startFormatted} a ${endFormatted}. Se requieren al menos 30 minutos de limpieza e intervalo entre funciones.`
        };
      }
    }

    return { valid: true };
  }

  // asigno sala automaticamente si no eligio
  async autoAssignRoom(startMs: number, endMs: number): Promise<Room | null> {
    const rooms = await this.getAllRooms();

    for (const room of rooms) {
      const check = await this.validate30MinGap(room.id, startMs, endMs);
      if (check.valid) {
        return room;
      }
    }

    return null;
  }

  // creo una funcion individual
  async createShowtime(showtimeData: {
    movieId: string;
    roomId?: string;
    startTime: string;
    format: MovieFormat;
    language: MovieLanguage;
    baseTicketPrice: number;
  }): Promise<{ success: boolean; message: string; showtime?: Showtime }> {
    try {
      const movie = this.moviesService.movies().find(m => m.id === showtimeData.movieId);
      const durationMins = movie?.durationMinutes || 120;

      const startMs = new Date(showtimeData.startTime).getTime();
      if (isNaN(startMs)) {
        return { success: false, message: 'FECHA Y HORA DE INICIO INVÁLIDAS.' };
      }

      const endMs = startMs + durationMins * 60 * 1000;
      let targetRoomId = showtimeData.roomId;
      let targetRoomName = '';

      // asignacion automatica si no se especifico sala
      if (!targetRoomId || targetRoomId === 'auto') {
        const autoRoom = await this.autoAssignRoom(startMs, endMs);
        if (!autoRoom) {
          return {
            success: false,
            message: 'RF-14 SOLAPAMIENTO: No hay ninguna sala disponible en ese horario que cumpla el margen de 30 minutos entre funciones (RF-15).'
          };
        }
        targetRoomId = autoRoom.id;
        targetRoomName = autoRoom.name;
      } else {
        // me fijo los 30 min de margen
        const check = await this.validate30MinGap(targetRoomId, startMs, endMs);
        if (!check.valid) {
          return { success: false, message: check.errorMsg! };
        }
        const rooms = await this.getAllRooms();
        const foundRoom = rooms.find(r => r.id === targetRoomId);
        targetRoomName = foundRoom?.name || 'Sala Seleccionada';
      }

      const payload = {
        movie_id: showtimeData.movieId,
        room_id: targetRoomId,
        start_time: new Date(startMs).toISOString(),
        end_time: new Date(endMs).toISOString(),
        format: showtimeData.format,
        language: showtimeData.language,
        base_ticket_price: showtimeData.baseTicketPrice,
        is_available: true
      };

      const { data, error } = await this.supabase.api
        .from('showtimes')
        .insert([payload])
        .select()
        .single();

      if (error) {
        return { success: false, message: `ERROR AL REGISTRAR FUNCIÓN EN SUPABASE: ${error.message}` };
      }

      return {
        success: true,
        message: `¡FUNCIÓN REGISTRADA CON ÉXITO EN ${targetRoomName.toUpperCase()}!`,
        showtime: {
          id: data.id,
          movieId: data.movie_id,
          movieTitle: movie?.title,
          roomId: data.room_id,
          roomName: targetRoomName,
          startTime: data.start_time,
          endTime: data.end_time,
          format: data.format,
          language: data.language,
          baseTicketPrice: parseFloat(data.base_ticket_price),
          isAvailable: true
        }
      };
    } catch (e: any) {
      return { success: false, message: e?.message || 'Error inesperado al registrar función.' };
    }
  }

  // creo varias funciones segun el patron
  async createShowtimesFromPattern(pattern: {
    movieId: string;
    roomId?: string;
    startDate: string;
    endDate: string;
    hours: string[];
    daysOfWeek: number[];
    format: MovieFormat;
    language: MovieLanguage;
    baseTicketPrice: number;
  }): Promise<{ success: boolean; createdCount: number; errors: string[] }> {
    const start = new Date(pattern.startDate);
    const end = new Date(pattern.endDate);
    end.setHours(23, 59, 59, 999);

    let createdCount = 0;
    const errors: string[] = [];

    const current = new Date(start);
    while (current <= end) {
      const dayOfWeek = current.getDay();

      if (pattern.daysOfWeek.includes(dayOfWeek)) {
        for (const timeStr of pattern.hours) {
          const [h, m] = timeStr.split(':').map(Number);
          if (!isNaN(h) && !isNaN(m)) {
            const stTime = new Date(current);
            stTime.setHours(h, m, 0, 0);

            const res = await this.createShowtime({
              movieId: pattern.movieId,
              roomId: pattern.roomId,
              startTime: stTime.toISOString(),
              format: pattern.format,
              language: pattern.language,
              baseTicketPrice: pattern.baseTicketPrice
            });

            if (res.success) {
              createdCount++;
            } else {
              const dateTag = stTime.toLocaleDateString('es-AR') + ' ' + timeStr;
              errors.push(`${dateTag}: ${res.message}`);
            }
          }
        }
      }

      current.setDate(current.getDate() + 1);
    }

    return {
      success: createdCount > 0,
      createdCount,
      errors
    };
  }

  // borro una funcion por id
  async deleteShowtime(id: string): Promise<boolean> {
    try {
      const { error } = await this.supabase.api
        .from('showtimes')
        .delete()
        .eq('id', id);
      return !error;
    } catch {
      return false;
    }
  }

  // obtengo las funciones de la pelicula
  async getShowtimesForMovie(movieId: string): Promise<Showtime[]> {
    const generated = this.generateDefaultShowtimes(movieId);

    try {
      const rooms = await this.getAllRooms();
      const { data, error } = await this.supabase.api
        .from('showtimes')
        .select('*')
        .eq('movie_id', movieId)
        .order('start_time', { ascending: true });

      if (!error && data && data.length > 0) {
        const dbSts: Showtime[] = data.map(item => {
          const foundRoom = rooms.find(r => r.id === item.room_id);
          return {
            id: item.id,
            movieId: item.movie_id,
            roomId: item.room_id,
            roomName: item.rooms?.name || foundRoom?.name || 'Sala VIP Principal',
            startTime: item.start_time,
            endTime: item.end_time,
            format: item.format || '2D',
            language: item.language || 'Subtitulada',
            baseTicketPrice: parseFloat(item.base_ticket_price) || 4500,
            isAvailable: item.is_available ?? true
          };
        });

        // combino las de la bd con las por defecto
        const dbTimeSet = new Set(dbSts.map(s => new Date(s.startTime).toISOString().slice(0, 16)));
        const nonConflictingGen = generated.filter(g => !dbTimeSet.has(new Date(g.startTime).toISOString().slice(0, 16)));

        return [...dbSts, ...nonConflictingGen].sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
      }

      return generated;
    } catch {
      return generated;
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
      const rooms = await this.getAllRooms();
      const { data, error } = await this.supabase.api
        .from('showtimes')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (!error && data) {
        const foundRoom = rooms.find(r => r.id === data.room_id);
        return {
          id: data.id,
          movieId: data.movie_id,
          roomId: data.room_id,
          roomName: data.rooms?.name || foundRoom?.name || 'Sala VIP Principal',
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
  generateDefaultShowtimes(movieId: string): Showtime[] {
    const today = new Date();
    const movie = this.moviesService.movies().find(m => m.id === movieId);

    // formatos de la pelicula con variedad por defecto
    const movieFormats: MovieFormat[] = (movie?.formats && movie.formats.length > 1)
      ? movie.formats
      : ['2D', '3D', '4D'];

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
