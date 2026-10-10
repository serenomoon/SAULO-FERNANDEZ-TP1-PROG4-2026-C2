import { MovieFormat, MovieLanguage } from './movie.model';

export interface Room {
  id: string;
  name: string;
  capacity: number;
}

export interface Showtime {
  id: string;
  movieId: string;
  movieTitle?: string;
  roomId: string;
  roomName?: string;
  startTime: string;
  endTime: string;
  format: MovieFormat;
  language: MovieLanguage;
  baseTicketPrice: number;
  isAvailable: boolean;
}

export interface ShowtimePattern {
  movieId: string;
  roomId?: string; // opcional: si no se selecciona, asignacion automatica (RF-14)
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  hours: string[]; // ej: ['15:00', '18:30', '21:30']
  daysOfWeek: number[]; // 0=Domingo, 1=Lunes, ..., 6=Sabado
  format: MovieFormat;
  language: MovieLanguage;
  baseTicketPrice: number;
}
