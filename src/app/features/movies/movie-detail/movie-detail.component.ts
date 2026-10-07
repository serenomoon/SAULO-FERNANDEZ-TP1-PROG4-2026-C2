import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink, Router } from '@angular/router';
import { MoviesService } from '../../../core/services/movies.service';
import { ShowtimesService } from '../../../core/services/showtimes.service';
import { Movie } from '../../../core/models/movie.model';
import { Showtime } from '../../../core/models/showtime.model';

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

  readonly movie = signal<Movie | null>(null);
  readonly showtimes = signal<Showtime[]>([]);
  readonly selectedShowtime = signal<Showtime | null>(null);
  readonly isLoading = signal<boolean>(true);
  readonly fallbackImage = 'https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=600&auto=format&fit=crop';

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

  proceedToSeats(): void {
    const st = this.selectedShowtime();
    if (st) {
      this.router.navigate(['/seats', st.id]);
    }
  }

  onImageError(event: Event): void {
    const img = event.target as HTMLImageElement;
    if (img && img.src !== this.fallbackImage) {
      img.src = this.fallbackImage;
    }
  }
}
