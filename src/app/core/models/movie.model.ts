export type MovieFormat = '2D' | '3D' | '4D' | '5D';
export type MovieLanguage = 'Castellano' | 'Subtitulada';
export type AgeRating = 0 | 13 | 18;

export interface Movie {
  id: string;
  title: string;
  synopsis: string;
  posterUrl: string;
  durationMinutes: number;
  genres: string[];
  ageRating: AgeRating;
  formats: MovieFormat[];
  languages: MovieLanguage[];
  isRelease: boolean;
  isPresale: boolean;
  presalePrice?: number;
  presaleEndDate?: string;
  averageRating?: number;
  createdAt?: string;
}
