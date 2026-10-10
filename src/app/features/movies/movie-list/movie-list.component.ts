import { Component, inject, signal, OnInit, effect, computed, untracked } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MoviesService, slugify } from '../../../core/services/movies.service';
import { ShowtimesService } from '../../../core/services/showtimes.service';
import { TicketsService } from '../../../core/services/tickets.service';
import { LoadingSpinnerComponent } from '../../../shared/components/loading-spinner/loading-spinner.component';
import { Showtime } from '../../../core/models/showtime.model';
import { Movie } from '../../../core/models/movie.model';

export interface DateTab {
  offset: number;
  label: string;
  subLabel: string;
  fullDateStr: string;
}

export interface CalendarDayCell {
  dayNumber: number;
  fullDateStr: string;
  isCurrentMonth: boolean;
  isAvailable: boolean;
  isToday: boolean;
  isSelected: boolean;
  offset: number;
}

export interface TopMovieItem {
  movie: Movie;
  salesCount: number;
  rank: number;
}

@Component({
  selector: 'app-movie-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, LoadingSpinnerComponent],
  templateUrl: './movie-list.component.html',
  styleUrl: './movie-list.component.css'
})
export class MovieListComponent implements OnInit {
  readonly moviesService = inject(MoviesService);
  readonly showtimesService = inject(ShowtimesService);
  readonly ticketsService = inject(TicketsService);

  readonly fallbackImage = 'https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=600&auto=format&fit=crop';

  readonly availableDates = signal<DateTab[]>([]);
  readonly selectedDateOffset = signal<number>(0);
  readonly dateOffsetStart = signal<number>(0);

  // estado del modal de calendario custom
  readonly showCalendarModal = signal<boolean>(false);
  readonly calendarViewDate = signal<Date>(new Date());

  readonly calendarMonthTitle = computed<string>(() => {
    const d = this.calendarViewDate();
    const monthNames = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
    return `${monthNames[d.getMonth()]} ${d.getFullYear()}`;
  });

  readonly calendarDaysMatrix = computed<CalendarDayCell[]>(() => {
    const viewDate = this.calendarViewDate();
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();

    const firstDay = new Date(year, month, 1);
    const startDayOfWeek = (firstDay.getDay() + 6) % 7; // lunes = 0, domingo = 6
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrevMonth = new Date(year, month, 0).getDate();

    const todayStr = this.formatDateToYMD(new Date());
    const available = this.availableDates();
    const cells: CalendarDayCell[] = [];

    // dias del mes anterior
    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      const dayNum = daysInPrevMonth - i;
      const prevDate = new Date(year, month - 1, dayNum);
      const fullDateStr = this.formatDateToYMD(prevDate);
      const tab = available.find(t => t.fullDateStr === fullDateStr);

      cells.push({
        dayNumber: dayNum,
        fullDateStr,
        isCurrentMonth: false,
        isAvailable: !!tab,
        isToday: fullDateStr === todayStr,
        isSelected: tab ? tab.offset === this.selectedDateOffset() : false,
        offset: tab ? tab.offset : -1
      });
    }

    // dias del mes actual
    for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
      const currDate = new Date(year, month, dayNum);
      const fullDateStr = this.formatDateToYMD(currDate);
      const tab = available.find(t => t.fullDateStr === fullDateStr);

      cells.push({
        dayNumber: dayNum,
        fullDateStr,
        isCurrentMonth: true,
        isAvailable: !!tab,
        isToday: fullDateStr === todayStr,
        isSelected: tab ? tab.offset === this.selectedDateOffset() : false,
        offset: tab ? tab.offset : -1
      });
    }

    // completar la grilla con dias del mes siguiente
    const remaining = (7 - (cells.length % 7)) % 7;
    for (let dayNum = 1; dayNum <= remaining; dayNum++) {
      const nextDate = new Date(year, month + 1, dayNum);
      const fullDateStr = this.formatDateToYMD(nextDate);
      const tab = available.find(t => t.fullDateStr === fullDateStr);

      cells.push({
        dayNumber: dayNum,
        fullDateStr,
        isCurrentMonth: false,
        isAvailable: !!tab,
        isToday: fullDateStr === todayStr,
        isSelected: tab ? tab.offset === this.selectedDateOffset() : false,
        offset: tab ? tab.offset : -1
      });
    }

    return cells;
  });

  // ventana visible de 5 pestanas de fechas para la barra estilo carrusel
  readonly visibleDateTabs = computed<DateTab[]>(() => {
    const all = this.availableDates();
    const start = Math.min(this.dateOffsetStart(), Math.max(0, all.length - 5));
    return all.slice(start, start + 5);
  });

  // mapa de funciones por id de pelicula
  readonly movieShowtimesMap = signal<Record<string, Showtime[]>>({});

  // peliculas en cartelera filtradas por busqueda, genero y clasificacion
  readonly displayMovies = computed<Movie[]>(() => {
    return this.moviesService.filteredMovies();
  });

  // RF-06: Las tres películas más vendidas según criterio de entradas/butacas vendidas en tickets
  readonly top3Movies = computed<TopMovieItem[]>(() => {
    const movies = this.moviesService.movies();
    const tickets = this.ticketsService.tickets();

    const salesMap: Record<string, number> = {};

    for (const t of tickets) {
      if (t.status === 'cancelled') continue;
      const title = t.movieTitle?.trim().toLowerCase();
      if (!title) continue;
      const seatsCount = Array.isArray(t.seats) && t.seats.length > 0 ? t.seats.length : 1;
      salesMap[title] = (salesMap[title] || 0) + seatsCount;
    }

    const ranked = movies.map(movie => {
      const titleKey = movie.title.trim().toLowerCase();
      const salesCount = salesMap[titleKey] || 0;
      return { movie, salesCount };
    });

    ranked.sort((a, b) => {
      if (b.salesCount !== a.salesCount) return b.salesCount - a.salesCount;
      if ((b.movie.averageRating || 0) !== (a.movie.averageRating || 0)) {
        return (b.movie.averageRating || 0) - (a.movie.averageRating || 0);
      }
      if (b.movie.isRelease !== a.movie.isRelease) return b.movie.isRelease ? 1 : -1;
      return a.movie.title.localeCompare(b.movie.title);
    });

    return ranked.slice(0, 3).map((item, index) => ({
      ...item,
      rank: index + 1
    }));
  });

  constructor() {
    effect(() => {
      const movies = this.moviesService.movies();
      if (movies.length > 0) {
        untracked(() => {
          this.loadShowtimesForMovies();
        });
      }
    }, { allowSignalWrites: true });
  }

  async ngOnInit(): Promise<void> {
    this.generateDateTabs();
    this.ticketsService.fetchTicketsFromSupabase();
    if (this.moviesService.movies().length === 0) {
      await this.moviesService.fetchMovies();
    }
    await this.loadShowtimesForMovies();
  }

  private formatDateToYMD(d: Date): string {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private generateDateTabs(): void {
    const tabs: DateTab[] = [];
    const today = new Date();
    const dayNames = ['DOMINGO', 'LUNES', 'MARTES', 'MIÉRCOLES', 'JUEVES', 'VIERNES', 'SÁBADO'];
    const monthNames = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];

    for (let i = 0; i < 30; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() + i);

      const label = i === 0 ? 'HOY' : i === 1 ? 'MAÑANA' : dayNames[d.getDay()];
      const subLabel = `${d.getDate()} ${monthNames[d.getMonth()]}`;
      const fullDateStr = this.formatDateToYMD(d);

      tabs.push({ offset: i, label, subLabel, fullDateStr });
    }

    this.availableDates.set(tabs);
  }

  prevDateTabs(): void {
    this.dateOffsetStart.update(val => Math.max(0, val - 1));
  }

  nextDateTabs(): void {
    this.dateOffsetStart.update(val => Math.min(this.availableDates().length - 5, val + 1));
  }

  openCalendarModal(): void {
    this.calendarViewDate.set(new Date());
    this.showCalendarModal.set(true);
  }

  closeCalendarModal(): void {
    this.showCalendarModal.set(false);
  }

  prevCalendarMonth(): void {
    const current = this.calendarViewDate();
    this.calendarViewDate.set(new Date(current.getFullYear(), current.getMonth() - 1, 1));
  }

  nextCalendarMonth(): void {
    const current = this.calendarViewDate();
    this.calendarViewDate.set(new Date(current.getFullYear(), current.getMonth() + 1, 1));
  }

  selectCalendarCell(cell: CalendarDayCell): void {
    if (!cell.isAvailable || cell.offset < 0) return;

    this.selectedDateOffset.set(cell.offset);
    const newStart = Math.max(0, Math.min(cell.offset, this.availableDates().length - 5));
    this.dateOffsetStart.set(newStart);
    this.closeCalendarModal();
  }

  jumpToToday(): void {
    this.selectedDateOffset.set(0);
    this.dateOffsetStart.set(0);
    this.closeCalendarModal();
  }

  onCustomDateSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.value) return;

    const selectedYmd = input.value;
    const tabIndex = this.availableDates().findIndex(t => t.fullDateStr === selectedYmd);

    if (tabIndex >= 0) {
      this.selectedDateOffset.set(tabIndex);
      const newStart = Math.max(0, Math.min(tabIndex, this.availableDates().length - 5));
      this.dateOffsetStart.set(newStart);
    }
  }

  readonly isShowtimesLoading = signal<boolean>(true);

  async loadShowtimesForMovies(): Promise<void> {
    const movies = this.moviesService.movies();
    if (movies.length === 0) {
      this.isShowtimesLoading.set(false);
      return;
    }

    this.isShowtimesLoading.set(true);
    try {
      const map: Record<string, Showtime[]> = {};

      for (const m of movies) {
        map[m.id] = await this.showtimesService.getShowtimesForMovie(m.id);
      }

      this.movieShowtimesMap.set(map);
    } catch (e) {
      console.warn('Error al cargar funciones en cartelera:', e);
    } finally {
      this.isShowtimesLoading.set(false);
    }
  }

  getShowtimesForMovieAndSelectedDate(movieId: string): Showtime[] {
    const allSts = this.movieShowtimesMap()[movieId] || [];
    const tabs = this.availableDates();
    const currentTab = tabs.find(t => t.offset === this.selectedDateOffset());
    if (!currentTab) return [];

    return allSts.filter(st => {
      const d = new Date(st.startTime);
      return this.formatDateToYMD(d) === currentTab.fullDateStr;
    });
  }

  getDisplayShowtimesForMovie(movieId: string): { showtime: Showtime; isCurrentTab: boolean }[] {
    const allSts = this.movieShowtimesMap()[movieId] || [];
    if (allSts.length === 0) return [];

    const tabs = this.availableDates();
    const currentTab = tabs.find(t => t.offset === this.selectedDateOffset());

    if (currentTab) {
      const currentTabSts = allSts.filter(st => {
        const d = new Date(st.startTime);
        return this.formatDateToYMD(d) === currentTab.fullDateStr;
      });
      if (currentTabSts.length > 0) {
        return currentTabSts.map(st => ({ showtime: st, isCurrentTab: true }));
      }
    }

    const now = Date.now();
    const sorted = [...allSts].sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
    const futureSts = sorted.filter(st => new Date(st.startTime).getTime() >= now - 120 * 60 * 1000);
    const targetList = futureSts.length > 0 ? futureSts : sorted;

    if (targetList.length === 0) return [];

    const targetDateStr = this.formatDateToYMD(new Date(targetList[0].startTime));
    const nextDateSts = targetList.filter(st => this.formatDateToYMD(new Date(st.startTime)) === targetDateStr);

    return nextDateSts.map(st => ({ showtime: st, isCurrentTab: false }));
  }

  selectDate(offset: number): void {
    this.selectedDateOffset.set(offset);
  }

  onSearchChange(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.moviesService.searchTerm.set(value);
  }

  setGenre(genre: string): void {
    this.moviesService.selectedGenre.set(genre);
  }

  setFormat(format: string): void {
    this.moviesService.selectedFormat.set(format);
  }

  setRating(rating: number | 'todos'): void {
    this.moviesService.selectedRating.set(rating);
  }

  getMovieSlug(title: string): string {
    return slugify(title);
  }

  onImageError(event: Event): void {
    const img = event.target as HTMLImageElement;
    if (img && img.src !== this.fallbackImage) {
      img.src = this.fallbackImage;
    }
  }
}
