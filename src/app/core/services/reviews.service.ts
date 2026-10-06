import { Injectable, inject, signal, WritableSignal } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { MovieReview } from '../models/review.model';

const SEED_REVIEWS: MovieReview[] = [
  {
    id: 'rev-1',
    movieId: 'alien-1979',
    movieTitle: 'Alien: El Octavo Pasajero',
    posterUrl: 'https://upload.wikimedia.org/wikipedia/en/c/c3/Alien_movie_poster.jpg',
    userId: 'user-ripley-1',
    userEmail: 'ripley@weyland-yutani.com',
    rating: 5,
    comment: 'Impresionante experiencia 4D. La nave Nostromo se sintió hiperrealista y el sonido ambiental de la sala fue sobresaliente.',
    createdAt: '2026-10-05 22:00'
  },
  {
    id: 'rev-2',
    movieId: 'back-to-the-future-1985',
    movieTitle: 'Volver al Futuro',
    posterUrl: 'https://upload.wikimedia.org/wikipedia/en/d/d2/Back_to_the_Future.jpg',
    userId: 'user-ripley-1',
    userEmail: 'ripley@weyland-yutani.com',
    rating: 5,
    comment: 'Un clásico de culto inolvidable. Las butacas VIP de la fila R hicieron la proyección súper cómoda.',
    createdAt: '2026-10-04 19:30'
  }
];

@Injectable({
  providedIn: 'root'
})
export class ReviewsService {
  private supabase = inject(SupabaseService);

  readonly reviews: WritableSignal<MovieReview[]> = signal<MovieReview[]>(SEED_REVIEWS);

  constructor() {
    this.loadReviewsFromStorage();
  }

  private loadReviewsFromStorage(): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const saved = localStorage.getItem('cinevip_reviews');
        if (saved) {
          const parsed: MovieReview[] = JSON.parse(saved);
          const merged = [...parsed, ...SEED_REVIEWS.filter(s => !parsed.some(p => p.id === s.id))];
          this.reviews.set(merged);
        }
      } catch (err) {
        console.error('Error cargando reseñas de localStorage:', err);
      }
    }
  }

  private saveReviewsToStorage(list: MovieReview[]): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        localStorage.setItem('cinevip_reviews', JSON.stringify(list));
      } catch (err) {
        console.error('Error guardando reseñas en localStorage:', err);
      }
    }
  }

  getReviewsForUser(userId: string, userEmail?: string): MovieReview[] {
    return this.reviews().filter(r => 
      r.userId === userId || (userEmail && r.userEmail === userEmail)
    );
  }

  async saveReview(review: MovieReview): Promise<boolean> {
    review.id = review.id || ('rev-' + Date.now());
    review.createdAt = new Date().toLocaleTimeString('es-AR') + ' ' + new Date().toLocaleDateString('es-AR');

    const currentList = this.reviews();
    const existingIndex = currentList.findIndex(r => r.id === review.id || (r.movieId === review.movieId && r.userId === review.userId));
    
    let updated: MovieReview[];
    if (existingIndex >= 0) {
      updated = [...currentList];
      updated[existingIndex] = { ...review };
    } else {
      updated = [review, ...currentList];
    }

    this.reviews.set(updated);
    this.saveReviewsToStorage(updated);

    // Intentar sincronizar en Supabase
    try {
      await this.supabase.api.from('reviews').upsert({
        id: review.id,
        movie_id: review.movieId,
        user_email: review.userEmail,
        rating: review.rating,
        comment: review.comment,
        created_at: review.createdAt
      });
    } catch (err) {
      console.warn('Sincronización remota de reseña en Supabase omitida:', err);
    }

    return true;
  }
}
