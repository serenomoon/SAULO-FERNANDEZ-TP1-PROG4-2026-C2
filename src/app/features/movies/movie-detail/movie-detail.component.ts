import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink, Router } from '@angular/router';
import { MoviesService } from '../../../core/services/movies.service';
import { ShowtimesService } from '../../../core/services/showtimes.service';
import { ReviewsService } from '../../../core/services/reviews.service';
import { Movie } from '../../../core/models/movie.model';
import { Showtime } from '../../../core/models/showtime.model';

function isUuid(str?: string): boolean {
  if (!str) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);
}

@Component({
  selector: 'app-movie-detail',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './movie-detail.component.html',
  styleUrl: './movie-detail.component.css'
})
export class MovieDetailComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private moviesService = inject(MoviesService);
  private showtimesService = inject(ShowtimesService);
  private reviewsService = inject(ReviewsService);

  readonly movie = signal<Movie | null>(null);
  readonly showtimes = signal<Showtime[]>([]);
  readonly selectedShowtime = signal<Showtime | null>(null);
  readonly isLoading = signal<boolean>(true);
  readonly showCommunityReviewsModal = signal<boolean>(false);
  readonly subscribedAlert = signal<boolean>(false);
  readonly alertMessage = signal<string | null>(null);
  readonly fallbackImage = 'https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=600&auto=format&fit=crop';

  subscribeToReleaseAlert(): void {
    const m = this.movie();
    if (!m) return;
    this.subscribedAlert.set(true);
    this.alertMessage.set(`🔔 ¡ALERTA ACTIVADA! RECIBIRÁS NOTIFICACIÓN PUSH Y CORREO EL DÍA DEL ESTRENO DE "${m.title.toUpperCase()}" (RF-45, RF-49).`);
    setTimeout(() => this.alertMessage.set(null), 5000);
  }

  async ngOnInit(): Promise<void> {
    const idOrSlug = this.route.snapshot.paramMap.get('id');
    if (idOrSlug) {
      const movieData = await this.moviesService.getMovieByIdOrSlug(idOrSlug);
      this.movie.set(movieData);
      if (movieData) {
        const list = await this.showtimesService.getShowtimesForMovie(movieData.id);
        this.showtimes.set(list);
        if (list.length > 0) {
          this.selectedShowtime.set(list[0]);
        }
      }
    }
    this.isLoading.set(false);
  }

  selectShowtime(showtime: Showtime): void {
    this.selectedShowtime.set(showtime);
  }

  getRatingInfo(): { average: number; count: number; reviews: any[] } {
    const m = this.movie();
    if (!m) return { average: 0, count: 0, reviews: [] };

    const targetTitleNorm = m.title.trim().toLowerCase();
    const matchedReviews = this.reviewsService.reviews().filter(r => 
      (r.movieId && isUuid(m.id) && r.movieId === m.id) ||
      (r.movieTitle && r.movieTitle.trim().toLowerCase() === targetTitleNorm)
    );

    if (matchedReviews.length > 0) {
      const sum = matchedReviews.reduce((acc, r) => acc + r.rating, 0);
      return {
        average: Number((sum / matchedReviews.length).toFixed(1)),
        count: matchedReviews.length,
        reviews: matchedReviews
      };
    }

    return { average: 0, count: 0, reviews: [] };
  }

  openCommunityReviewsModal(): void {
    if (this.getRatingInfo().count > 0) {
      this.showCommunityReviewsModal.set(true);
    }
  }

  closeCommunityReviewsModal(): void {
    this.showCommunityReviewsModal.set(false);
  }

  getStarArray(rating: number): number[] {
    return Array(Math.round(rating)).fill(1);
  }

  roundNumber(n: number): number {
    return Math.round(n);
  }

  proceedToSeats(): void {
    const st = this.selectedShowtime();
    if (st) {
      this.router.navigate(['/seats', st.id]);
    }
  }

  getFormattedDay(isoString: string): string {
    if (!isoString) return '';
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return '';

    const today = new Date();
    const isToday = date.getDate() === today.getDate() && 
                    date.getMonth() === today.getMonth() && 
                    date.getFullYear() === today.getFullYear();

    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    const isTomorrow = date.getDate() === tomorrow.getDate() && 
                       date.getMonth() === tomorrow.getMonth() && 
                       date.getFullYear() === tomorrow.getFullYear();

    const days = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
    const dayName = days[date.getDay()];
    const dayNum = String(date.getDate()).padStart(2, '0');
    const monthNum = String(date.getMonth() + 1).padStart(2, '0');

    if (isToday) {
      return `HOY (${dayName} ${dayNum}/${monthNum})`;
    } else if (isTomorrow) {
      return `MAÑANA (${dayName} ${dayNum}/${monthNum})`;
    } else {
      return `${dayName} ${dayNum}/${monthNum}`;
    }
  }

  onImageError(event: Event): void {
    const img = event.target as HTMLImageElement;
    if (img && img.src !== this.fallbackImage) {
      img.src = this.fallbackImage;
    }
  }
}
