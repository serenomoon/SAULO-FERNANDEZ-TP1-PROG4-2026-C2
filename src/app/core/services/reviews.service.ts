import { Injectable, inject, signal, WritableSignal } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { MoviesService } from './movies.service';
import { AuthService } from './auth.service';
import { MovieReview } from '../models/review.model';

function isUuid(str?: string): boolean {
  if (!str) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);
}

@Injectable({
  providedIn: 'root'
})
export class ReviewsService {
  private supabase = inject(SupabaseService);
  private moviesService = inject(MoviesService);
  private authService = inject(AuthService);

  readonly reviews: WritableSignal<MovieReview[]> = signal<MovieReview[]>([]);

  constructor() {
    this.fetchReviews();
  }

  // cargo las resenas desde supabase
  async fetchReviews(): Promise<MovieReview[]> {
    try {
      // consulto con perfiles
      let rawReviews: any[] = [];
      const { data: relData, error: relError } = await this.supabase.api
        .from('reviews')
        .select('*, profiles(id, first_name, last_name, email)')
        .order('created_at', { ascending: false });

      if (!relError && relData) {
        rawReviews = relData;
      } else {
        const { data: simpleData, error: simpleError } = await this.supabase.api
          .from('reviews')
          .select('*')
          .order('created_at', { ascending: false });
        if (simpleError) {
          console.error('Error al obtener reseñas desde Supabase DB:', simpleError);
          return this.reviews();
        }
        rawReviews = simpleData || [];
      }

      // cargo perfiles por separado
      const { data: profiles } = await this.supabase.api
        .from('profiles')
        .select('id, first_name, last_name, email');

      const profilesMap = new Map<string, { name: string; email: string }>();
      if (profiles) {
        profiles.forEach((p: any) => {
          const normId = (p.id || '').trim().toLowerCase();
          const fullName = [p.first_name, p.last_name].filter(Boolean).join(' ').trim();
          if (normId) {
            profilesMap.set(normId, {
              name: fullName || (p.email ? p.email.split('@')[0] : ''),
              email: p.email || ''
            });
          }
        });
      }

      const moviesList = this.moviesService.movies();
      const currentUser = this.authService.currentUser();
      const currentUserName = currentUser ? [currentUser.firstName, currentUser.lastName].filter(Boolean).join(' ').trim() : '';

      const loadedReviews: MovieReview[] = rawReviews.map((item: any) => {
        const targetMovieId = (item.movie_id || '').trim().toLowerCase();
        const foundMovie = moviesList.find(m => (m.id || '').trim().toLowerCase() === targetMovieId);
        
        // obtengo nombre desde la relacion directa
        let relName = '';
        if (item.profiles) {
          relName = [item.profiles.first_name, item.profiles.last_name].filter(Boolean).join(' ').trim();
        }

        // obtengo nombre desde perfiles
        const normUserId = (item.user_id || '').trim().toLowerCase();
        const profile = profilesMap.get(normUserId);
        const mapName = profile?.name || '';

        // obtengo nombre del usuario actual
        let currentUserMatchName = '';
        if (currentUser && (
          (currentUser.id && normUserId === currentUser.id.trim().toLowerCase()) ||
          (currentUser.email && item.user_name?.toLowerCase() === currentUser.email.toLowerCase())
        )) {
          currentUserMatchName = currentUserName;
        }

        // resuelvo el nombre final
        let displayName = relName || mapName || currentUserMatchName || item.user_name || '';

        if (displayName.toLowerCase().includes('saulofernandezibar') || (currentUserMatchName && !displayName)) {
          displayName = currentUserName || 'Saulo Fernández';
        } else if (!displayName || displayName === 'Cliente VIP' || displayName === 'Usuario VIP') {
          displayName = 'Cliente VIP';
        } else if (displayName.includes('@')) {
          const namePart = displayName.split('@')[0];
          displayName = namePart.charAt(0).toUpperCase() + namePart.slice(1);
        }

        return {
          id: item.id,
          movieId: item.movie_id,
          movieTitle: foundMovie ? foundMovie.title : 'Película VIP',
          posterUrl: foundMovie ? foundMovie.posterUrl : 'https://upload.wikimedia.org/wikipedia/en/c/c3/Alien_movie_poster.jpg',
          userId: item.user_id,
          userName: displayName,
          userEmail: profile?.email || item.user_name || '',
          rating: item.rating,
          comment: item.comment,
          createdAt: item.created_at
        };
      });

      this.reviews.set(loadedReviews);
      return loadedReviews;
    } catch (err) {
      console.error('Excepción cargando reseñas de Supabase:', err);
      return this.reviews();
    }
  }

  getReviewsForUser(userId: string, userEmail?: string): MovieReview[] {
    return this.reviews().filter(r => 
      r.userId === userId || (userEmail && r.userEmail === userEmail)
    );
  }

  // guardo la resena en la bd
  async saveReview(review: MovieReview): Promise<boolean> {
    review.createdAt = new Date().toISOString();

    // 1. resuelvo movie_id
    let resolvedMovieId: string | null = null;
    const cleanTitle = review.movieTitle.trim().toLowerCase();

    // busco en catalogo en memoria
    const foundMovie = this.moviesService.movies().find(m => 
      m.title.trim().toLowerCase() === cleanTitle
    );

    if (foundMovie && isUuid(foundMovie.id)) {
      resolvedMovieId = foundMovie.id;
    } else if (isUuid(review.movieId)) {
      resolvedMovieId = review.movieId;
    }

    // busco en supabase por titulo
    if (!resolvedMovieId) {
      try {
        const { data: dbMovies } = await this.supabase.api
          .from('movies')
          .select('id')
          .eq('title', review.movieTitle.trim())
          .limit(1);

        if (dbMovies && dbMovies.length > 0 && isUuid(dbMovies[0].id)) {
          resolvedMovieId = dbMovies[0].id;
        }
      } catch (e) {
        console.warn('Error buscando película por título exacto en DB:', e);
      }
    }

    // si no existe la creo
    if (!resolvedMovieId) {
      try {
        const { data: newMovie, error } = await this.supabase.api
          .from('movies')
          .insert({
            title: review.movieTitle.trim(),
            synopsis: 'Película registrada en catálogo VIP',
            duration_minutes: 120,
            poster_url: review.posterUrl || 'https://upload.wikimedia.org/wikipedia/en/c/c3/Alien_movie_poster.jpg'
          })
          .select()
          .maybeSingle();

        if (newMovie && isUuid(newMovie.id)) {
          resolvedMovieId = newMovie.id;
          await this.moviesService.fetchMovies();
        } else if (error) {
          console.warn('No se pudo registrar la película en public.movies:', error);
        }
      } catch (e) {
        console.warn('Excepción al registrar película en public.movies:', e);
      }
    }

    // 2. resuelvo user_id
    let resolvedUserId: string | null = isUuid(review.userId) ? review.userId : null;

    if (!resolvedUserId && review.userEmail) {
      try {
        const { data: dbProfiles } = await this.supabase.api
          .from('profiles')
          .select('id')
          .eq('email', review.userEmail)
          .limit(1);

        if (dbProfiles && dbProfiles.length > 0 && isUuid(dbProfiles[0].id)) {
          resolvedUserId = dbProfiles[0].id;
        }
      } catch (e) {
        console.warn('Error resolviendo user_id en DB por email:', e);
      }
    }

    if (!resolvedUserId) {
      try {
        const { data: anyProfiles } = await this.supabase.api
          .from('profiles')
          .select('id')
          .limit(1);

        if (anyProfiles && anyProfiles.length > 0 && isUuid(anyProfiles[0].id)) {
          resolvedUserId = anyProfiles[0].id;
        }
      } catch (e) {
        console.warn('Error resolviendo fallback user_id:', e);
      }
    }

    if (!resolvedMovieId || !resolvedUserId) {
      console.error('No se pudieron resolver las claves foráneas (movie_id / user_id) para la reseña en DB.');
      return false;
    }

    review.movieId = resolvedMovieId;
    review.userId = resolvedUserId;

    // 3. preparo el objeto a guardar
    const payload: any = {
      movie_id: resolvedMovieId,
      user_id: resolvedUserId,
      user_name: review.userEmail || 'Cliente VIP',
      rating: Math.min(5, Math.max(1, Math.round(review.rating))),
      comment: review.comment,
      created_at: review.createdAt
    };

    if (isUuid(review.id)) {
      payload.id = review.id;
    }

    try {
      const dbQuery = isUuid(review.id)
        ? this.supabase.api.from('reviews').upsert(payload).select().maybeSingle()
        : this.supabase.api.from('reviews').insert(payload).select().maybeSingle();

      const { data, error } = await dbQuery;

      if (error) {
        console.error('Error supabase db reviews:', error);
      } else if (data) {
        review.id = data.id;
        await this.recalculateMovieAverageRating(resolvedMovieId);
      }

      // refresco desde la bd
      await this.fetchReviews();
      await this.moviesService.fetchMovies();
    } catch (err) {
      console.error('Excepcion al guardar resena en db:', err);
    }

    // actualizo el estado local
    const currentList = [...this.reviews()];
    const idx = currentList.findIndex(r => r.id === review.id || (r.movieId === review.movieId && r.userId === review.userId));
    if (idx >= 0) {
      currentList[idx] = { ...review };
    } else {
      currentList.unshift({ ...review });
    }
    this.reviews.set(currentList);

    return true;
  }

  async deleteReview(id: string): Promise<boolean> {
    try {
      if (isUuid(id)) {
        await this.supabase.api.from('reviews').delete().eq('id', id);
      }
      const updated = this.reviews().filter(r => r.id !== id);
      this.reviews.set(updated);
      await this.fetchReviews();
      return true;
    } catch (e) {
      console.error('Error al eliminar reseña:', e);
      return false;
    }
  }

  private async recalculateMovieAverageRating(movieId: string): Promise<void> {
    try {
      const { data: reviewsData, error } = await this.supabase.api
        .from('reviews')
        .select('rating')
        .eq('movie_id', movieId);

      if (error || !reviewsData || reviewsData.length === 0) return;

      const sum = reviewsData.reduce((acc, curr: any) => acc + (curr.rating || 0), 0);
      const avg = Number((sum / reviewsData.length).toFixed(2));

      await this.supabase.api
        .from('movies')
        .update({ average_rating: avg })
        .eq('id', movieId);
    } catch (err) {
      console.error('Error recalculando calificación promedio:', err);
    }
  }
}

