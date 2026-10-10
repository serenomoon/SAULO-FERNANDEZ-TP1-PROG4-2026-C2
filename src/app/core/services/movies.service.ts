import { Injectable, inject, signal, computed } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { Movie } from '../models/movie.model';

export function slugify(text: string): string {
  if (!text) return '';
  return text
    .toString()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\w\-]+/g, '')
    .replace(/\-\-+/g, '-');
}

@Injectable({
  providedIn: 'root'
})
export class MoviesService {
  private supabase = inject(SupabaseService);

  readonly movies = signal<Movie[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly searchTerm = signal<string>('');
  readonly selectedGenre = signal<string>('todos');
  readonly selectedFormat = signal<string>('todos');
  readonly selectedRating = signal<number | 'todos'>('todos');

  // generos disponibles
  readonly availableGenres = computed(() => {
    const set = new Set<string>();
    this.movies().forEach(m => m.genres?.forEach(g => set.add(g)));
    return Array.from(set);
  });

  // formatos disponibles (2D, 3D, 4D, 5D)
  readonly availableFormats = computed(() => {
    const set = new Set<string>();
    this.movies().forEach(m => m.formats?.forEach(f => set.add(f)));
    return Array.from(set);
  });

  // lista filtrada por busqueda, genero, formato y edad
  readonly filteredMovies = computed(() => {
    let list = this.movies();
    const term = this.searchTerm().toLowerCase().trim();
    const genre = this.selectedGenre();
    const format = this.selectedFormat();
    const rating = this.selectedRating();

    if (term) {
      list = list.filter(m => 
        m.title.toLowerCase().includes(term) || 
        m.synopsis.toLowerCase().includes(term)
      );
    }
    if (genre !== 'todos') {
      list = list.filter(m => m.genres?.includes(genre));
    }
    if (format !== 'todos') {
      list = list.filter(m => m.formats?.includes(format as any));
    }
    if (rating !== 'todos') {
      list = list.filter(m => m.ageRating === rating);
    }
    return list;
  });

  constructor() {
    this.fetchMovies();
  }

  // traigo las peliculas desde supabase
  async fetchMovies(): Promise<void> {
    try {
      this.isLoading.set(true);

      const { data, error } = await this.supabase.api
        .from('movies')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error al obtener películas desde Supabase:', error);
        this.movies.set([]);
        return;
      }

      const dbMovies: Movie[] = (data || []).map(item => ({
        id: item.id,
        title: item.title,
        synopsis: item.synopsis,
        posterUrl: item.poster_url,
        durationMinutes: item.duration_minutes,
        genres: item.genres || [],
        ageRating: item.age_rating,
        formats: item.formats || ['2D'],
        languages: item.languages || ['Castellano'],
        isRelease: item.is_release,
        isPresale: item.is_presale,
        presalePrice: item.presale_price ? parseFloat(item.presale_price) : undefined,
        presaleEndDate: item.presale_end_date,
        averageRating: item.average_rating ? parseFloat(item.average_rating) : 0,
        createdAt: item.created_at
      }));

      this.movies.set(dbMovies);
    } catch (err) {
      console.error('Excepción al consultar Supabase DB:', err);
      this.movies.set([]);
    } finally {
      this.isLoading.set(false);
    }
  }

  async getMovieById(id: string): Promise<Movie | null> {
    return this.getMovieByIdOrSlug(id);
  }

  async getMovieByIdOrSlug(idOrSlug: string): Promise<Movie | null> {
    if (this.movies().length === 0) {
      await this.fetchMovies();
    }
    return this.movies().find(m => m.id === idOrSlug || slugify(m.title) === idOrSlug) || null;
  }
}
