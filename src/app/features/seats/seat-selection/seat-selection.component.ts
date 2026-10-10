import { Component, inject, OnInit, OnDestroy, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { SeatsService } from '../../../core/services/seats.service';
import { ShowtimesService } from '../../../core/services/showtimes.service';
import { MoviesService, slugify } from '../../../core/services/movies.service';
import { Showtime } from '../../../core/models/showtime.model';
import { Movie } from '../../../core/models/movie.model';
import { Seat } from '../../../core/models/seat.model';

@Component({
  selector: 'app-seat-selection',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './seat-selection.component.html',
  styleUrl: './seat-selection.component.css'
})
export class SeatSelectionComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  readonly seatsService = inject(SeatsService);
  private showtimesService = inject(ShowtimesService);
  private moviesService = inject(MoviesService);

  readonly showtime = signal<Showtime | null>(null);
  readonly movie = signal<Movie | null>(null);
  readonly isLoading = signal<boolean>(true);
  readonly validationError = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    const showtimeId = this.route.snapshot.paramMap.get('showtimeId');
    if (showtimeId) {
      let showtimeData = await this.showtimesService.getShowtimeById(showtimeId);
      let movieData: Movie | null = null;

      if (showtimeData) {
        movieData = await this.moviesService.getMovieById(showtimeData.movieId);
      } else {
        // si se envio id de pelicula en vez de id de funcion
        movieData = await this.moviesService.getMovieByIdOrSlug(showtimeId);
        if (movieData) {
          const list = await this.showtimesService.getShowtimesForMovie(movieData.id);
          if (list.length > 0) {
            showtimeData = list[0];
          }
        }
      }

      this.showtime.set(showtimeData);
      this.movie.set(movieData);

      const targetId = showtimeData ? showtimeData.id : showtimeId;
      const basePrice = showtimeData ? showtimeData.baseTicketPrice : 4500;
      await this.seatsService.loadSeatMap(targetId, basePrice);
    }
    this.isLoading.set(false);
  }

  ngOnDestroy(): void {
    this.seatsService.unsubscribeRealtime();
  }

  getMovieSlug(): string {
    const m = this.movie();
    return m ? slugify(m.title) : '';
  }

  toggleSeat(seatId: string): void {
    this.validationError.set(null);
    this.seatsService.toggleSeat(seatId);
  }

  isSeatSelected(seatId: string): boolean {
    return this.seatsService.selectedSeatIds().includes(seatId);
  }

  proceedToCandyOrCheckout(): void {
    this.validationError.set(null);
    if (this.seatsService.ticketCount() === 0) return;

    // RF-21 / RN-05: Validador propio de Butacas Contiguas
    const validation = this.seatsService.validateContiguousSelection();
    if (!validation.isValid) {
      this.validationError.set(validation.errorMessage || 'REGLA RN-05: LAS BUTACAS SELECCIONADAS DEBEN SER CONTIGUAS.');
      return;
    }

    // va para el candy o checkout pasando la funcion
    const stId = this.seatsService.showtimeId();
    this.router.navigate(['/candy-bar'], { queryParams: { showtimeId: stId } });
  }

  getSeatsByRow(row: string): Seat[] {
    return this.seatsService.seats().filter(s => s.row === row);
  }

  getLeftBlockSeats(row: string): Seat[] {
    return this.seatsService.seats().filter(s => s.row === row && s.number <= 5);
  }

  getCenterBlockSeats(row: string): Seat[] {
    return this.seatsService.seats().filter(s => s.row === row && s.number >= 6 && s.number <= 23);
  }

  getRightBlockSeats(row: string): Seat[] {
    return this.seatsService.seats().filter(s => s.row === row && s.number >= 24);
  }

  isSeatVisibleInTrapezoid(row: string, seatNumber: number): boolean {
    const rIndex = row.charCodeAt(0) - 'A'.charCodeAt(0);
    // las filas a, b y c se achican en los bordes para hacer la forma curva de anfiteatro
    if (rIndex === 0) {
      if (seatNumber < 4 || seatNumber > 25) return false;
    } else if (rIndex === 1) {
      if (seatNumber < 3 || seatNumber > 26) return false;
    } else if (rIndex === 2) {
      if (seatNumber < 2 || seatNumber > 27) return false;
    }
    return true;
  }

  getUniqueRows(): string[] {
    const set = new Set<string>();
    this.seatsService.seats().forEach(s => set.add(s.row));
    return Array.from(set);
  }
}
