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
