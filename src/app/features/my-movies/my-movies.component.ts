import { Component, inject, signal, WritableSignal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { AuthService } from '../../core/services/auth.service';
import { TicketsService } from '../../core/services/tickets.service';
import { ReviewsService } from '../../core/services/reviews.service';
import { MoviesService } from '../../core/services/movies.service';
import { MovieReview } from '../../core/models/review.model';
import { Movie } from '../../core/models/movie.model';

interface WatchedMovieItem {
  movieId: string;
  movieTitle: string;
  posterUrl: string;
  watchDate: string;
  userReview?: MovieReview;
}

@Component({
  selector: 'app-my-movies',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './my-movies.component.html',
  styleUrl: './my-movies.component.css'
})
export class MyMoviesComponent implements OnInit {
  readonly authService = inject(AuthService);
  readonly ticketsService = inject(TicketsService);
  readonly reviewsService = inject(ReviewsService);
  readonly moviesService = inject(MoviesService);

  readonly watchedMovies: WritableSignal<WatchedMovieItem[]> = signal<WatchedMovieItem[]>([]);
  readonly selectedMovieForReview: WritableSignal<WatchedMovieItem | null> = signal<WatchedMovieItem | null>(null);

  // Review Form
  readonly ratingInput: WritableSignal<number> = signal<number>(5);
  readonly hoverRating: WritableSignal<number> = signal<number>(0);
  readonly commentInput: WritableSignal<string> = signal<string>('');
  readonly notificationMsg: WritableSignal<string | null> = signal<string | null>(null);

  get currentUser() {
    return this.authService.currentUser();
  }

  ngOnInit(): void {
    this.loadUserWatchedHistory();
  }

  loadUserWatchedHistory(): void {
    const user = this.currentUser;
    if (!user) return;

    // 1. Obtener tickets del usuario
    const userTickets = this.ticketsService.tickets().filter(t => 
      t.customerName?.toLowerCase().includes(user.firstName.toLowerCase()) || 
      t.customerName?.toLowerCase().includes(user.email.toLowerCase())
    );

    // 2. Mapear a películas vistas de forma única
    const watchedMap = new Map<string, WatchedMovieItem>();

    for (const t of userTickets) {
      // Intentar vincular con catálogo para obtener poster exacto
      const foundMovie = this.moviesService.movies().find(m => 
        m.title.toLowerCase() === t.movieTitle.toLowerCase() || 
        t.movieTitle.toLowerCase().includes(m.title.toLowerCase())
      );

      const movieId = foundMovie ? foundMovie.id : 'movie-' + t.movieTitle.toLowerCase().replace(/\s+/g, '-');
      const posterUrl = foundMovie ? foundMovie.posterUrl : 'https://upload.wikimedia.org/wikipedia/en/c/c3/Alien_movie_poster.jpg';

      if (!watchedMap.has(movieId)) {
        watchedMap.set(movieId, {
          movieId,
          movieTitle: t.movieTitle,
          posterUrl,
          watchDate: t.startTime || t.createdAt
        });
      }
    }

    // Si es demo de Ripley y no hay tickets creados aún, agregar semilla demo
    if (watchedMap.size === 0 && (user.email === 'ripley@weyland-yutani.com' || user.role === 'cliente')) {
      watchedMap.set('alien-1979', {
        movieId: 'alien-1979',
        movieTitle: 'Alien: El Octavo Pasajero',
        posterUrl: 'https://upload.wikimedia.org/wikipedia/en/c/c3/Alien_movie_poster.jpg',
        watchDate: '2026-10-05 21:30'
      });
      watchedMap.set('back-to-the-future-1985', {
        movieId: 'back-to-the-future-1985',
        movieTitle: 'Volver al Futuro',
        posterUrl: 'https://upload.wikimedia.org/wikipedia/en/d/d2/Back_to_the_Future.jpg',
        watchDate: '2026-10-04 19:00'
      });
    }

    // 3. Vincular reseñas existentes
    const userReviews = this.reviewsService.getReviewsForUser(user.id, user.email);
    const itemList: WatchedMovieItem[] = Array.from(watchedMap.values()).map(item => {
      const existing = userReviews.find(r => r.movieId === item.movieId);
      return {
        ...item,
        userReview: existing
      };
    });

    this.watchedMovies.set(itemList);
  }

  openReviewModal(item: WatchedMovieItem): void {
    this.selectedMovieForReview.set(item);
    if (item.userReview) {
      this.ratingInput.set(item.userReview.rating);
      this.commentInput.set(item.userReview.comment);
    } else {
      this.ratingInput.set(5);
      this.commentInput.set('');
    }
  }

  closeReviewModal(): void {
    this.selectedMovieForReview.set(null);
  }

  setRating(stars: number): void {
    this.ratingInput.set(stars);
  }

  setHoverRating(stars: number): void {
    this.hoverRating.set(stars);
  }

  clearHoverRating(): void {
    this.hoverRating.set(0);
  }

  async submitReview(): Promise<void> {
    const item = this.selectedMovieForReview();
    const user = this.currentUser;

    if (!item || !user) return;
    if (!this.commentInput().trim()) {
      this.notificationMsg.set('POR FAVOR ESCRIBÍ UN COMENTARIO PARA TU RESEÑA.');
      return;
    }

    const reviewPayload: MovieReview = {
      id: item.userReview ? item.userReview.id : 'rev-' + Date.now(),
      movieId: item.movieId,
      movieTitle: item.movieTitle,
      posterUrl: item.posterUrl,
      userId: user.id,
      userEmail: user.email,
      rating: this.ratingInput(),
      comment: this.commentInput().trim(),
      createdAt: ''
    };

    await this.reviewsService.saveReview(reviewPayload);
    this.notificationMsg.set(`¡RESEÑA DE "${item.movieTitle}" PUBLICADA CON ÉXITO!`);
    this.closeReviewModal();
    this.loadUserWatchedHistory();

    setTimeout(() => this.notificationMsg.set(null), 3500);
  }

  getStarArray(rating: number): number[] {
    return Array(rating).fill(1);
  }
}
