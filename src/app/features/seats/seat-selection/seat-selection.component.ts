import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink, Router } from '@angular/router';
import { SeatsService } from '../../../core/services/seats.service';
import { ShowtimesService } from '../../../core/services/showtimes.service';
import { MoviesService, slugify } from '../../../core/services/movies.service';
import { Showtime } from '../../../core/models/showtime.model';
import { Movie } from '../../../core/models/movie.model';
import { Seat } from '../../../core/models/seat.model';

@Component({
  selector: 'app-seat-selection',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './seat-selection.component.html',
  styleUrl: './seat-selection.component.css'
})
export class SeatSelectionComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  readonly seatsService = inject(SeatsService);
  private showtimesService = inject(ShowtimesService);
  private moviesService = inject(MoviesService);

  readonly showtime = signal<Showtime | null>(null);
  readonly movie = signal<Movie | null>(null);
  readonly isLoading = signal<boolean>(true);

  async ngOnInit(): Promise<void> {
    const showtimeId = this.route.snapshot.paramMap.get('showtimeId');
    if (showtimeId) {
      // Extrae movieId si el ID del showtime sigue la convención showtime-{movieId}-{idx}
      const parts = showtimeId.split('-');
      const movieId = parts.length >= 2 ? parts.slice(1, -1).join('-') : showtimeId;

      const showtimeData = (await this.showtimesService.getShowtimesForMovie(movieId))
        .find(s => s.id === showtimeId) || null;

      this.showtime.set(showtimeData);

      const movieData = await this.moviesService.getMovieById(movieId);
      this.movie.set(movieData);

      const basePrice = showtimeData ? showtimeData.baseTicketPrice : 4500;
      await this.seatsService.loadSeatMap(showtimeId, basePrice);
    }
    this.isLoading.set(false);
  }

  getMovieSlug(): string {
    const m = this.movie();
    return m ? slugify(m.title) : '';
  }

  toggleSeat(seatId: string): void {
    this.seatsService.toggleSeat(seatId);
  }

  isSeatSelected(seatId: string): boolean {
    return this.seatsService.selectedSeatIds().includes(seatId);
  }

  proceedToCandyOrCheckout(): void {
    if (this.seatsService.ticketCount() === 0) return;
    // Navega al flujo de Candy Bar / Checkout pasando la función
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
    // Filas A, B, C se reducen en las alas exteriores para formar la curvatura trapezoidal de anfiteatro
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
