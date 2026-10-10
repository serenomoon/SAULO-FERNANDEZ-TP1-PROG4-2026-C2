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

function isUuid(str?: string): boolean {
  if (!str) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);
}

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

  // formulario de resena
  readonly ratingInput: WritableSignal<number> = signal<number>(5);
  readonly hoverRating: WritableSignal<number> = signal<number>(0);
  readonly commentInput: WritableSignal<string> = signal<string>('');
  readonly notificationMsg: WritableSignal<string | null> = signal<string | null>(null);
  readonly modalErrorMsg: WritableSignal<string | null> = signal<string | null>(null);
  readonly isSubmitting: WritableSignal<boolean> = signal<boolean>(false);

  get currentUser() {
    return this.authService.currentUser();
  }

  get upcomingTickets() {
    const user = this.currentUser;
    if (!user) return [];
    const userFirstName = user.firstName?.trim().toLowerCase();
    const userLastName = user.lastName?.trim().toLowerCase();
    const userEmail = user.email?.trim().toLowerCase();

    return this.ticketsService.tickets().filter(t => {
      const cName = (t.customerName || '').trim().toLowerCase();
      const matchesEmail = Boolean(userEmail && cName.includes(userEmail));
      const matchesFirstName = Boolean(userFirstName && userFirstName.length > 1 && cName.includes(userFirstName));
      const matchesLastName = Boolean(userLastName && userLastName.length > 1 && cName.includes(userLastName));
      const isUserMatch = matchesEmail || matchesFirstName || matchesLastName;

      const isActive = t.status !== 'cancelled' && !t.isEntryValidated && t.status !== 'used';
      const isNotExpired = !t.startTime || (new Date(t.startTime).getTime() > Date.now() - 2.5 * 60 * 60 * 1000);
      const isNotVoucherReward = !t.id?.toUpperCase().startsWith('VOUCHER-REWARD-') && !t.movieTitle?.toUpperCase().includes('RECOMPENSA CANJEADA');
      const isMovie = t.movieTitle && !t.movieTitle.toUpperCase().includes('CANDY BAR') && !t.movieTitle.toUpperCase().includes('CONFITERÍA');

      return Boolean(isUserMatch && isActive && isNotExpired && isMovie && isNotVoucherReward);
    });
  }

  async ngOnInit(): Promise<void> {
    await this.ticketsService.fetchTicketsFromSupabase();
    await this.reviewsService.fetchReviews();
    this.loadUserWatchedHistory();
  }

  loadUserWatchedHistory(): void {
    const user = this.currentUser;
    if (!user) return;

    const userFirstName = user.firstName?.trim().toLowerCase();
    const userLastName = user.lastName?.trim().toLowerCase();
    const userEmail = user.email?.trim().toLowerCase();

    // 1. busca tickets del usuario validados por el empleado en sala
    // saca las compras del candy (no son pelis)
    const userTickets = this.ticketsService.tickets().filter(t => {
      const cName = (t.customerName || '').trim().toLowerCase();
      
      const matchesEmail = Boolean(userEmail && cName.includes(userEmail));
      const matchesFirstName = Boolean(userFirstName && userFirstName.length > 1 && cName.includes(userFirstName));
      const matchesLastName = Boolean(userLastName && userLastName.length > 1 && cName.includes(userLastName));

      const isUserMatch = matchesEmail || matchesFirstName || matchesLastName;
      const isValidated = Boolean(t.isEntryValidated || t.status === 'used');
      const isMovie = t.movieTitle && !t.movieTitle.toUpperCase().includes('CANDY BAR') && !t.movieTitle.toUpperCase().includes('CONFITERÍA');

      return Boolean(isUserMatch && isValidated && isMovie);
    });

    // 2. agrupa por peli vista
    const watchedMap = new Map<string, WatchedMovieItem>();

    for (const t of userTickets) {
      // busca en el catalogo para sacar el poster exacto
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

    // si es ripley y no tiene tickets todavia, mete datos de prueba
    if (watchedMap.size === 0 && user.email === 'ripley@weyland-yutani.com') {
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

    // 3. vincula resenas ya hechas por id o titulo
    const userReviews = this.reviewsService.getReviewsForUser(user.id, user.email);
    const itemList: WatchedMovieItem[] = Array.from(watchedMap.values()).map(item => {
      const targetTitleNorm = item.movieTitle.trim().toLowerCase();
      const existing = userReviews.find(r => 
        (r.movieId && isUuid(item.movieId) && r.movieId === item.movieId) ||
        (r.movieTitle && r.movieTitle.trim().toLowerCase() === targetTitleNorm)
      );
      return {
        ...item,
        userReview: existing
      };
    });

    this.watchedMovies.set(itemList);
  }

  openReviewModal(item: WatchedMovieItem): void {
    this.selectedMovieForReview.set(item);
    this.modalErrorMsg.set(null);
    this.isSubmitting.set(false);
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
    this.modalErrorMsg.set(null);
    this.isSubmitting.set(false);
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
      this.modalErrorMsg.set('⚠️ POR FAVOR ESCRIBÍ UN COMENTARIO PARA TU RESEÑA.');
      return;
    }

    this.isSubmitting.set(true);
    this.modalErrorMsg.set(null);

    const userDisplayName = [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || 
      (user.email.includes('@') ? user.email.split('@')[0] : user.email);

    const reviewPayload: MovieReview = {
      id: item.userReview ? item.userReview.id : 'rev-' + Date.now(),
      movieId: item.movieId,
      movieTitle: item.movieTitle,
      posterUrl: item.posterUrl,
      userId: user.id,
      userName: userDisplayName,
      userEmail: user.email,
      rating: this.ratingInput(),
      comment: this.commentInput().trim(),
      createdAt: ''
    };

    const success = await this.reviewsService.saveReview(reviewPayload);
    this.isSubmitting.set(false);

    if (success) {
      this.notificationMsg.set(`¡RESEÑA DE "${item.movieTitle}" PUBLICADA CON ÉXITO!`);
      this.closeReviewModal();
      this.loadUserWatchedHistory();
      setTimeout(() => this.notificationMsg.set(null), 4000);
    } else {
      this.modalErrorMsg.set('❌ ERROR AL GUARDAR EN BASE DE DATOS. INTENTÁ NUEVAMENTE.');
    }
  }

  getStarArray(rating: number): number[] {
    return Array(rating).fill(1);
  }

  async deleteReview(id: string): Promise<void> {
    await this.reviewsService.deleteReview(id);
    this.loadUserWatchedHistory();
  }
}
