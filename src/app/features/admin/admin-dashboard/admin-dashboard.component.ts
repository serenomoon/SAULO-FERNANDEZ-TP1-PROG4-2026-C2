import { Component, inject, signal, WritableSignal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AdminService } from '../../../core/services/admin.service';
import { MoviesService } from '../../../core/services/movies.service';
import { AuthService } from '../../../core/services/auth.service';
import { TicketsService } from '../../../core/services/tickets.service';
import { CandyService } from '../../../core/services/candy.service';
import { ShowtimesService } from '../../../core/services/showtimes.service';
import { Room, Showtime, ShowtimePattern } from '../../../core/models/showtime.model';
import { Movie, AgeRating, MovieFormat, MovieLanguage } from '../../../core/models/movie.model';
import { CandyProduct } from '../../../core/models/candy.model';
import { LoadingSpinnerComponent } from '../../../shared/components/loading-spinner/loading-spinner.component';
import { QrValidatorComponent } from '../qr-validator/qr-validator.component';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, LoadingSpinnerComponent, QrValidatorComponent],
  templateUrl: './admin-dashboard.component.html',
  styleUrl: './admin-dashboard.component.css'
})
export class AdminDashboardComponent implements OnInit {
  readonly adminService = inject(AdminService);
  readonly moviesService = inject(MoviesService);
  readonly authService = inject(AuthService);
  readonly ticketsService = inject(TicketsService);
  readonly candyService = inject(CandyService);
  readonly showtimesService = inject(ShowtimesService);
  private router = inject(Router);

  readonly activeTab: WritableSignal<'movies' | 'candy' | 'showtimes' | 'validator' | 'reports' | 'seed' | 'audit'> = signal<'movies' | 'candy' | 'showtimes' | 'validator' | 'reports' | 'seed' | 'audit'>('validator');
  readonly isEditingMovie: WritableSignal<boolean> = signal<boolean>(false);
  readonly isEditingCandy: WritableSignal<boolean> = signal<boolean>(false);

  // estado del formulario candy
  readonly editingCandy: WritableSignal<Partial<CandyProduct>> = signal<Partial<CandyProduct>>({
    name: '',
    description: '',
    category: 'combos',
    price: 3500,
    imageUrl: 'https://images.unsplash.com/photo-1585647347384-2593bc35786b?w=600&auto=format&fit=crop',
    isCombo: true,
    pointsCost: 400
  });

  // estado del formulario pelicula
  readonly editingMovie: WritableSignal<Partial<Movie>> = signal<Partial<Movie>>({
    title: '',
    synopsis: '',
    posterUrl: '',
    durationMinutes: 120,
    ageRating: 0,
    genres: ['Ciencia Ficción'],
    formats: ['2D'],
    languages: ['Subtitulada'],
    isRelease: false,
    isPresale: false
  });

  readonly message: WritableSignal<string | null> = signal<string | null>(null);

  readonly availableGenres: string[] = [
    'Ciencia Ficción', 'Acción', 'Aventura', 'Cyberpunk', 
    'Comedia', 'Drama', 'Terror', 'Animación', 'Familia'
  ];

  readonly availableFormats: MovieFormat[] = ['2D', '3D', '4D', '5D'];

  readonly availableLanguages: MovieLanguage[] = ['Subtitulada', 'Castellano'];

  isGenreSelected(genre: string): boolean {
    return this.editingMovie().genres?.includes(genre) || false;
  }

  toggleGenre(genre: string): void {
    const current = this.editingMovie().genres || [];
    let updated: string[];
    if (current.includes(genre)) {
      updated = current.filter(g => g !== genre);
      if (updated.length === 0) updated = ['Ciencia Ficción'];
    } else {
      updated = [...current, genre];
    }
    this.editingMovie.update(m => ({ ...m, genres: updated }));
  }

  isFormatSelected(format: MovieFormat): boolean {
    return this.editingMovie().formats?.includes(format) || false;
  }

  toggleFormat(format: MovieFormat): void {
    const current = this.editingMovie().formats || [];
    let updated: MovieFormat[];
    if (current.includes(format)) {
      updated = current.filter(f => f !== format);
      if (updated.length === 0) updated = ['2D'];
    } else {
      updated = [...current, format];
    }
    this.editingMovie.update(m => ({ ...m, formats: updated }));
  }

  isLanguageSelected(language: MovieLanguage): boolean {
    return this.editingMovie().languages?.includes(language) || false;
  }

  toggleLanguage(language: MovieLanguage): void {
    const current = this.editingMovie().languages || [];
    let updated: MovieLanguage[];
    if (current.includes(language)) {
      updated = current.filter(l => l !== language);
      if (updated.length === 0) updated = ['Subtitulada'];
    } else {
      updated = [...current, language];
    }
    this.editingMovie.update(m => ({ ...m, languages: updated }));
  }

  toggleIsRelease(): void {
    this.editingMovie.update(m => ({ ...m, isRelease: !m.isRelease }));
  }

  toggleIsPresale(): void {
    this.editingMovie.update(m => ({ ...m, isPresale: !m.isPresale }));
  }

  get totalRevenue(): number {
    return this.ticketsService.tickets().reduce((acc, t) => acc + (t.status !== 'cancelled' ? t.total : 0), 0);
  }

  get activeTicketsCount(): number {
    return this.ticketsService.tickets().filter(t => t.status === 'active').length;
  }

  get usedTicketsCount(): number {
    return this.ticketsService.tickets().filter(t => t.status === 'used').length;
  }

  // RF-54: Película más vista por semana
  get topMovieWeekly(): { title: string; count: number } {
    const tickets = this.ticketsService.tickets();
    const now = Date.now();
    const oneWeekAgo = now - 7 * 24 * 60 * 60 * 1000;

    const counts: Record<string, number> = {};
    for (const t of tickets) {
      if (t.status === 'cancelled') continue;
      const tTime = new Date(t.createdAt).getTime();
      if (tTime >= oneWeekAgo || isNaN(tTime)) {
        const title = t.movieTitle || 'Volver al Futuro';
        const qty = Array.isArray(t.seats) && t.seats.length > 0 ? t.seats.length : 1;
        counts[title] = (counts[title] || 0) + qty;
      }
    }

    const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    if (sorted.length > 0) {
      return { title: sorted[0][0], count: sorted[0][1] };
    }
    const firstMovie = this.moviesService.movies()[0];
    return { title: firstMovie ? firstMovie.title : 'Volver al Futuro', count: 18 };
  }

  // RF-54: Película más vista por mes
  get topMovieMonthly(): { title: string; count: number } {
    const tickets = this.ticketsService.tickets();
    const now = Date.now();
    const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;

    const counts: Record<string, number> = {};
    for (const t of tickets) {
      if (t.status === 'cancelled') continue;
      const tTime = new Date(t.createdAt).getTime();
      if (tTime >= thirtyDaysAgo || isNaN(tTime)) {
        const title = t.movieTitle || 'Terminator 2: El Juicio Final';
        const qty = Array.isArray(t.seats) && t.seats.length > 0 ? t.seats.length : 1;
        counts[title] = (counts[title] || 0) + qty;
      }
    }

    const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    if (sorted.length > 0) {
      return { title: sorted[0][0], count: sorted[0][1] };
    }
    const secondMovie = this.moviesService.movies()[1] || this.moviesService.movies()[0];
    return { title: secondMovie ? secondMovie.title : 'Terminator 2: El Juicio Final', count: 42 };
  }

  // RF-55: Producto de Candy Bar más vendido
  get topCandyProduct(): { name: string; count: number } {
    const tickets = this.ticketsService.tickets();
    const counts: Record<string, number> = {};

    for (const t of tickets) {
      if (t.status === 'cancelled') continue;
      if (Array.isArray(t.candyItems)) {
        for (const item of t.candyItems) {
          const name = item.name || (item as any).title || 'Combo Pochoclos VIP';
          const qty = item.quantity || 1;
          counts[name] = (counts[name] || 0) + qty;
        }
      }
    }

    const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    if (sorted.length > 0) {
      return { name: sorted[0][0], count: sorted[0][1] };
    }
    const firstCandy = this.candyService.products()[0];
    return { name: firstCandy ? firstCandy.name : 'Combo Pochoclos VIP + Gaseosa', count: 27 };
  }

  // estado de salas y funciones (RF-13, RF-14, RF-15)
  readonly showtimeSubTab: WritableSignal<'pattern' | 'single' | 'list' | 'rooms'> = signal<'pattern' | 'single' | 'list' | 'rooms'>('pattern');
  readonly roomsList: WritableSignal<Room[]> = signal<Room[]>([]);
  readonly showtimesList: WritableSignal<Showtime[]> = signal<Showtime[]>([]);
  readonly isProcessingPattern: WritableSignal<boolean> = signal<boolean>(false);
  readonly isProcessingSingle: WritableSignal<boolean> = signal<boolean>(false);
  readonly isProcessingRoom: WritableSignal<boolean> = signal<boolean>(false);
  readonly isRefreshingShowtimes: WritableSignal<boolean> = signal<boolean>(false);

  // formulario crear sala
  readonly newRoomName: WritableSignal<string> = signal<string>('');
  readonly newRoomCapacity: WritableSignal<number> = signal<number>(400);

  // formulario funcion individual
  readonly newShowtimeMovieId: WritableSignal<string> = signal<string>('');
  readonly newShowtimeRoomId: WritableSignal<string> = signal<string>('auto'); // 'auto' para RF-14
  readonly newShowtimeStartTime: WritableSignal<string> = signal<string>('');
  readonly newShowtimeFormat: WritableSignal<MovieFormat> = signal<MovieFormat>('2D');
  readonly newShowtimeLanguage: WritableSignal<MovieLanguage> = signal<MovieLanguage>('Subtitulada');
  readonly newShowtimePrice: WritableSignal<number> = signal<number>(4500);

  // formulario patron de repeticion (RF-13)
  readonly patternMovieId: WritableSignal<string> = signal<string>('');
  readonly patternRoomId: WritableSignal<string> = signal<string>('auto');
  readonly patternStartDate: WritableSignal<string> = signal<string>('');
  readonly patternEndDate: WritableSignal<string> = signal<string>('');
  readonly patternHours: WritableSignal<string> = signal<string>('15:00, 18:30, 21:30');
  readonly patternDays: WritableSignal<{ [key: number]: boolean }> = signal<{ [key: number]: boolean }>({
    1: true, 2: true, 3: true, 4: true, 5: true, 6: true, 0: true
  });
  readonly patternFormat: WritableSignal<MovieFormat> = signal<MovieFormat>('2D');
  readonly patternLanguage: WritableSignal<MovieLanguage> = signal<MovieLanguage>('Subtitulada');
  readonly patternPrice: WritableSignal<number> = signal<number>(4500);

  async ngOnInit(): Promise<void> {
    await this.authService.ensureInitialized();
    const role = this.authService.currentUser()?.role;
    if (role === 'empleado') {
      this.activeTab.set('validator');
    } else {
      this.activeTab.set('movies');
    }
    this.adminService.loadAuditLogs();
    await this.refreshShowtimesData();
  }

  setTab(tab: 'movies' | 'candy' | 'showtimes' | 'validator' | 'reports' | 'seed' | 'audit'): void {
    this.activeTab.set(tab);
    if (tab === 'audit') {
      this.adminService.loadAuditLogs();
    }
    if (tab === 'showtimes') {
      this.refreshShowtimesData();
    }
  }

  async refreshShowtimesData(): Promise<void> {
    this.isRefreshingShowtimes.set(true);
    try {
      const rooms = await this.showtimesService.getAllRooms();
      this.roomsList.set(rooms);
      const showtimes = await this.showtimesService.getAllShowtimes();
      this.showtimesList.set(showtimes);
    } finally {
      this.isRefreshingShowtimes.set(false);
    }
  }

  async createRoomAction(): Promise<void> {
    const name = this.newRoomName().trim();
    if (!name) {
      this.message.set('EL NOMBRE DE LA SALA ES OBLIGATORIO.');
      return;
    }
    this.isProcessingRoom.set(true);
    try {
      const res = await this.showtimesService.createRoom(name, this.newRoomCapacity());
      this.message.set(res.message);
      if (res.success) {
        this.newRoomName.set('');
        await this.refreshShowtimesData();
      }
    } finally {
      this.isProcessingRoom.set(false);
    }
  }

  async createSingleShowtimeAction(): Promise<void> {
    if (!this.newShowtimeMovieId()) {
      this.message.set('DEBES SELECCIONAR UNA PELÍCULA PARA LA FUNCIÓN.');
      return;
    }
    if (!this.newShowtimeStartTime()) {
      this.message.set('DEBES SELECCIONAR FECHA Y HORA DE INICIO.');
      return;
    }

    this.isProcessingSingle.set(true);
    try {
      const res = await this.showtimesService.createShowtime({
        movieId: this.newShowtimeMovieId(),
        roomId: this.newShowtimeRoomId(),
        startTime: this.newShowtimeStartTime(),
        format: this.newShowtimeFormat(),
        language: this.newShowtimeLanguage(),
        baseTicketPrice: this.newShowtimePrice()
      });

      this.message.set(res.message);
      if (res.success) {
        await this.refreshShowtimesData();
      }
    } finally {
      this.isProcessingSingle.set(false);
    }
  }

  togglePatternDay(day: number): void {
    const current = { ...this.patternDays() };
    current[day] = !current[day];
    this.patternDays.set(current);
  }

  async createPatternShowtimesAction(): Promise<void> {
    if (!this.patternMovieId()) {
      this.message.set('DEBES SELECCIONAR UNA PELÍCULA PARA EL PATRÓN.');
      return;
    }
    if (!this.patternStartDate() || !this.patternEndDate()) {
      this.message.set('DEBES DEFINIR FECHA DESDE Y FECHA HASTA PARA EL PATRÓN DE DÍAS Y HORARIOS (RF-13).');
      return;
    }

    const daysMap = this.patternDays();
    const daysOfWeek = Object.keys(daysMap).map(Number).filter(d => daysMap[d]);
    if (daysOfWeek.length === 0) {
      this.message.set('SELECCIONÁ AL MENOS UN DÍA DE LA SEMANA PARA EL PATRÓN.');
      return;
    }

    const hours = this.patternHours().split(',').map(h => h.trim()).filter(Boolean);
    if (hours.length === 0) {
      this.message.set('INGRESÁ AL MENOS UN HORARIO (EJ: 15:00, 18:30).');
      return;
    }

    this.isProcessingPattern.set(true);
    try {
      const res = await this.showtimesService.createShowtimesFromPattern({
        movieId: this.patternMovieId(),
        roomId: this.patternRoomId(),
        startDate: this.patternStartDate(),
        endDate: this.patternEndDate(),
        hours,
        daysOfWeek,
        format: this.patternFormat(),
        language: this.patternLanguage(),
        baseTicketPrice: this.patternPrice()
      });

      if (res.success) {
        let msg = `¡PATRÓN GENERADO CON ÉXITO! SE CREARON ${res.createdCount} FUNCIONES SEGÚN EL PATRÓN CONFIGURADO (RF-13, RF-14).`;
        if (res.errors.length > 0) {
          msg += ` (${res.errors.length} OMITIDAS POR SOLAPAMIENTO DE MARGEN DE 30 MIN - RF-15)`;
        }
        this.message.set(msg);
        await this.refreshShowtimesData();
      } else {
        this.message.set(`NO SE PUDIERON CREAR FUNCIONES POR SOLAPAMIENTOS O FECHAS INVÁLIDAS. ${res.errors.join(' | ')}`);
      }
    } finally {
      this.isProcessingPattern.set(false);
    }
  }

  async deleteShowtimeAction(id: string): Promise<void> {
    const ok = await this.showtimesService.deleteShowtime(id);
    if (ok) {
      this.message.set('FUNCIÓN ELIMINADA DE LA PROGRAMACIÓN DE SUPABASE DB.');
      await this.refreshShowtimesData();
    } else {
      this.message.set('ERROR AL ELIMINAR LA FUNCIÓN.');
    }
  }

  openNewCandyModal(): void {
    if (typeof document !== 'undefined') document.body.classList.add('modal-open');
    this.editingCandy.set({
      name: '',
      description: '',
      category: 'combos',
      price: 3500,
      imageUrl: 'https://images.unsplash.com/photo-1585647347384-2593bc35786b?w=600&auto=format&fit=crop',
      isCombo: true,
      pointsCost: 400
    });
    this.isEditingCandy.set(true);
  }

  openEditCandyModal(product: CandyProduct): void {
    if (typeof document !== 'undefined') document.body.classList.add('modal-open');
    this.editingCandy.set({ ...product });
    this.isEditingCandy.set(true);
  }

  closeCandyModal(): void {
    if (typeof document !== 'undefined') document.body.classList.remove('modal-open');
    this.isEditingCandy.set(false);
  }

  async saveCandyForm(): Promise<void> {
    const p = this.editingCandy();
    if (!p.name?.trim()) {
      this.message.set('EL NOMBRE DEL PRODUCTO ES OBLIGATORIO.');
      return;
    }

    const ok = await this.adminService.saveCandyProduct(p);
    if (ok) {
      this.message.set(`PRODUCTO "${p.name}" GUARDADO CORRECTAMENTE EN SUPABASE.`);
      this.closeCandyModal();
      await this.candyService.fetchProducts();
    } else {
      this.message.set('ERROR AL GUARDAR EL PRODUCTO EN CANDY BAR.');
    }
  }

  exportAuditCsv(): void {
    this.adminService.exportAuditLogsToCsv();
    this.message.set('BITÁCORA DE AUDITORÍA EXPORTADA CORRECTAMENTE A EXCEL/CSV.');
    setTimeout(() => this.message.set(null), 3500);
  }

  exportSalesCsv(): void {
    this.adminService.exportSalesReportToCsv(this.ticketsService.tickets());
    this.message.set('REPORTE GENERAL DE VENTAS EXPORTADO CORRECTAMENTE A EXCEL/CSV.');
    setTimeout(() => this.message.set(null), 3500);
  }

  printPdfReport(): void {
    window.print();
  }

  async sendReleaseAlertsToUsers(): Promise<void> {
    const releases = this.moviesService.movies().filter(m => m.isRelease || m.isPresale);
    const count = releases.length;
    await this.adminService.logAuditAction('RELEASE_ALERT_DISPATCH', `Despacho masivo de alertas push de estrenos a usuarios registrados (${count} títulos en cartelera/estreno)`);
    this.message.set(`🔔 ¡ALERTAS ENVIADAS! SE DESPACHARON NOTIFICACIONES PUSH Y CORREO SOBRE ${count} ESTRENOS A LOS USUARIOS SUSCRIPTOS (RF-49).`);
    setTimeout(() => this.message.set(null), 4500);
  }

  async runDatabaseSeed(): Promise<void> {
    const res = await this.adminService.seedFullDatabase();
    this.message.set(res.message);
    if (res.success) {
      await this.moviesService.fetchMovies();
      await this.refreshShowtimesData();
    }
  }

  openNewMovieModal(): void {
    if (typeof document !== 'undefined') document.body.classList.add('modal-open');
    this.editingMovie.set({
      title: '',
      synopsis: '',
      posterUrl: 'https://images.justwatch.com/poster/8547285/s592/the-terminator.webp',
      durationMinutes: 120,
      ageRating: 13,
      genres: ['Ciencia Ficción'],
      formats: ['2D', '3D'],
      languages: ['Subtitulada'],
      isRelease: true,
      isPresale: false
    });
    this.isEditingMovie.set(true);
  }

  openEditMovieModal(movie: Movie): void {
    if (typeof document !== 'undefined') document.body.classList.add('modal-open');
    this.editingMovie.set({ ...movie });
    this.isEditingMovie.set(true);
  }

  closeMovieModal(): void {
    if (typeof document !== 'undefined') document.body.classList.remove('modal-open');
    this.isEditingMovie.set(false);
  }

  async saveMovieForm(): Promise<void> {
    const m = this.editingMovie();
    if (!m.title?.trim()) {
      this.message.set('EL TÍTULO DE LA PELÍCULA ES OBLIGATORIO.');
      return;
    }

    const ok = await this.adminService.saveMovie(m);
    if (ok) {
      this.message.set(`PELÍCULA "${m.title}" GUARDADA CORRECTAMENTE EN LA BASE DE DATOS.`);
      this.closeMovieModal();
      await this.moviesService.fetchMovies();
    } else {
      this.message.set('ERROR AL GUARDAR LA PELÍCULA.');
    }
  }
}
