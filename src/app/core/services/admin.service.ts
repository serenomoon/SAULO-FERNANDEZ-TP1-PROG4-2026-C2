import { Injectable, inject, signal, WritableSignal } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { MoviesService } from './movies.service';
import { CandyService } from './candy.service';
import { Movie, AgeRating } from '../models/movie.model';
import { CandyProduct } from '../models/candy.model';
import { AuditLog, UserProfile } from '../models/user.model';

const isUUID = (str?: string): boolean => !!str && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);

const SEED_MOVIES: Movie[] = [
  {
    id: 'a0000000-0000-0000-0000-000000000001',
    title: 'Volver al Futuro',
    synopsis: 'Marty McFly, un estudiante de secundaria de 17 años, es enviado accidentalmente treinta años al pasado en un DeLorean que viaja en el tiempo, inventado por su amigo científico Doc Brown.',
    posterUrl: 'https://upload.wikimedia.org/wikipedia/en/d/d2/Back_to_the_Future.jpg',
    durationMinutes: 116,
    genres: ['Ciencia Ficción', 'Aventura', 'Comedia'],
    ageRating: 0,
    formats: ['2D', '3D'],
    languages: ['Subtitulada', 'Castellano'],
    isRelease: true,
    isPresale: false,
    averageRating: 4.9,
    createdAt: '1985-07-03'
  },
  {
    id: 'a0000000-0000-0000-0000-000000000002',
    title: 'Blade Runner',
    synopsis: 'En un Los Ángeles distópico del futuro, el cazador Rick Deckard debe rastrear y retirar a cuatro replicantes fugitivos que han robado una nave.',
    posterUrl: 'https://upload.wikimedia.org/wikipedia/en/9/9f/Blade_Runner_%281982_poster%29.png',
    durationMinutes: 117,
    genres: ['Ciencia Ficción', 'Cyberpunk', 'Drama'],
    ageRating: 13,
    formats: ['2D', '4D'],
    languages: ['Subtitulada'],
    isRelease: false,
    isPresale: false,
    averageRating: 4.8,
    createdAt: '1982-06-25'
  },
  {
    id: 'a0000000-0000-0000-0000-000000000003',
    title: 'El Terminator',
    synopsis: 'Un ciborg asesino indestructible es enviado desde el año 2029 a 1984 para asesinar a Sarah Connor, cuyo hijo no nacido salvará a la humanidad de las máquinas.',
    posterUrl: 'https://images.justwatch.com/poster/8547285/s592/the-terminator.webp',
    durationMinutes: 107,
    genres: ['Ciencia Ficción', 'Acción'],
    ageRating: 18,
    formats: ['2D'],
    languages: ['Subtitulada'],
    isRelease: false,
    isPresale: false,
    averageRating: 4.7,
    createdAt: '1984-10-26'
  },
  {
    id: 'a0000000-0000-0000-0000-000000000004',
    title: 'Terminator 2: El Juicio Final',
    synopsis: 'Un Terminator reprogramado debe proteger al joven John Connor de un nuevo Terminator de metal líquido T-1000 prácticamente indestructible.',
    posterUrl: 'https://m.media-amazon.com/images/M/MV5BMGU2NzRmZjUtOGUxYS00ZjdjLWEwZWItY2NlM2JhNjkxNTFmXkEyXkFqcGdeQXVyNjU0OTQ0OTY@._V1_FMjpg_UX1000_.jpg',
    durationMinutes: 137,
    genres: ['Ciencia Ficción', 'Acción'],
    ageRating: 13,
    formats: ['2D', '3D', '4D'],
    languages: ['Subtitulada', 'Castellano'],
    isRelease: true,
    isPresale: false,
    averageRating: 4.9,
    createdAt: '1991-07-03'
  },
  {
    id: 'a0000000-0000-0000-0000-000000000005',
    title: 'Alien: El Octavo Pasajero',
    synopsis: 'La tripulación de la nave comercial Nostromo investiga una transmisión de socorro en un planeta remoto y descubre una aterradora forma de vida alienígena.',
    posterUrl: 'https://upload.wikimedia.org/wikipedia/en/c/c3/Alien_movie_poster.jpg',
    durationMinutes: 117,
    genres: ['Ciencia Ficción', 'Terror'],
    ageRating: 18,
    formats: ['2D'],
    languages: ['Subtitulada'],
    isRelease: false,
    isPresale: false,
    averageRating: 4.8,
    createdAt: '1979-05-25'
  },
  {
    id: 'a0000000-0000-0000-0000-000000000006',
    title: 'Matrix',
    synopsis: 'Un hacker informático descubre por medio de misteriosos rebeldes la verdadera naturaleza de su realidad y su papel en la guerra contra sus controladores.',
    posterUrl: 'https://images.justwatch.com/poster/8630777/s592/the-matrix.webp',
    durationMinutes: 136,
    genres: ['Ciencia Ficción', 'Cyberpunk', 'Acción'],
    ageRating: 13,
    formats: ['2D', '4D'],
    languages: ['Subtitulada', 'Castellano'],
    isRelease: true,
    isPresale: false,
    averageRating: 4.9,
    createdAt: '1999-03-31'
  },
  {
    id: 'a0000000-0000-0000-0000-000000000007',
    title: 'Jurassic Park',
    synopsis: 'Un multimillonario invita a un grupo de científicos a probar su nuevo parque temático poblado por dinosaurios clonados genéticamente antes de su apertura.',
    posterUrl: 'https://upload.wikimedia.org/wikipedia/en/e/e7/Jurassic_Park_poster.jpg',
    durationMinutes: 127,
    genres: ['Ciencia Ficción', 'Aventura'],
    ageRating: 0,
    formats: ['2D', '3D', '4D'],
    languages: ['Subtitulada', 'Castellano'],
    isRelease: true,
    isPresale: false,
    averageRating: 4.9,
    createdAt: '1993-06-11'
  },
  {
    id: 'a0000000-0000-0000-0000-000000000008',
    title: 'El Quinto Elemento',
    synopsis: 'En el siglo XXIII, un taxista de la ciudad de Nueva York se convierte involuntariamente en la figura central de la búsqueda de una nave cósmica mística.',
    posterUrl: 'https://images.justwatch.com/poster/8547372/s592/the-fifth-element.webp',
    durationMinutes: 126,
    genres: ['Ciencia Ficción', 'Aventura', 'Acción'],
    ageRating: 13,
    formats: ['2D', '3D'],
    languages: ['Subtitulada'],
    isRelease: false,
    isPresale: false,
    averageRating: 4.6,
    createdAt: '1997-05-09'
  }
];

const SEED_PROFILES: UserProfile[] = [
  {
    id: 'user-ripley-1',
    email: 'ripley@weyland-yutani.com',
    firstName: 'Ellen',
    lastName: 'Ripley',
    birthDate: '1985-01-07',
    bloodType: 'O+',
    eyeColor: 'Castaño',
    vacationDaysPerYear: 15,
    role: 'cliente',
    points: 1250,
    walletBalance: 25000,
    createdAt: '1979-05-25'
  },
  {
    id: 'user-bishop-2',
    email: 'bishop@weyland-yutani.com',
    firstName: 'Bishop',
    lastName: 'Synthetic341',
    birthDate: '1986-07-18',
    bloodType: 'A+',
    eyeColor: 'Azul',
    vacationDaysPerYear: 20,
    role: 'empleado',
    points: 500,
    walletBalance: 15000,
    createdAt: '1986-07-18'
  },
  {
    id: 'user-weyland-3',
    email: 'weyland@weyland-yutani.com',
    firstName: 'Peter',
    lastName: 'Weyland',
    birthDate: '1970-10-01',
    bloodType: 'AB+',
    eyeColor: 'Gris',
    vacationDaysPerYear: 30,
    role: 'admin',
    points: 9990,
    walletBalance: 100000,
    createdAt: '1970-10-01'
  }
];

@Injectable({
  providedIn: 'root'
})
export class AdminService {
  private supabase = inject(SupabaseService);
  private moviesService = inject(MoviesService);
  private candyService = inject(CandyService);

  readonly auditLogs: WritableSignal<AuditLog[]> = signal<AuditLog[]>([]);
  readonly isSeeding: WritableSignal<boolean> = signal<boolean>(false);
  readonly seedStatusMessage: WritableSignal<string | null> = signal<string | null>(null);

  /**
   * Ejecuta la siembra completa (Seed) de películas, salas y perfiles demo en Supabase
   */
  /**
   * Ejecuta la siembra completa (Seed) de películas, salas, funciones y perfiles demo en Supabase
   */
  async seedFullDatabase(): Promise<{ success: boolean; message: string }> {
    this.isSeeding.set(true);
    this.seedStatusMessage.set('INICIANDO SIEMBRA Y DATOS REALES EN SUPABASE...');

    try {
      // 1. Insertar Películas
      this.seedStatusMessage.set('1/4 SUBIENDO PELÍCULAS ICÓNICAS A LA BASE DE DATOS...');
      const moviesPayload = SEED_MOVIES.map(m => ({
        id: m.id,
        title: m.title,
        synopsis: m.synopsis,
        poster_url: m.posterUrl,
        duration_minutes: m.durationMinutes,
        genres: m.genres,
        age_rating: m.ageRating,
        formats: m.formats,
        languages: m.languages,
        is_release: m.isRelease,
        is_presale: m.isPresale,
        average_rating: m.averageRating,
        created_at: m.createdAt
      }));

      await this.supabase.api.from('movies').upsert(moviesPayload);

      // 2. Insertar Salas (Rooms)
      this.seedStatusMessage.set('2/4 CREANDO SALAS VIP Y PRINCIPALES EN SUPABASE...');
      const roomsPayload = [
        { id: '707ef7e3-3b20-49d7-9cd8-62eb74169d4c', name: 'Sala 1 - Principal (Dolby Atmos)', capacity: 400 },
        { id: '47b723f1-885e-40a2-a539-523113db7b84', name: 'Sala 2 - VIP Experience', capacity: 200 }
      ];
      await this.supabase.api.from('rooms').upsert(roomsPayload);

      // 3. Insertar Funciones Reales (Showtimes) para los próximos 7 Días
      this.seedStatusMessage.set('3/4 GENERANDO HORARIOS Y PROYECCIONES REALES EN DB...');
      const today = new Date();
      const showtimesPayload: any[] = [];

      SEED_MOVIES.forEach((movie) => {
        const formats = (movie.formats && movie.formats.length > 0) ? movie.formats : ['2D'];
        const languages = (movie.languages && movie.languages.length > 0) ? movie.languages : ['Subtitulada'];

        for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
          const hours = [16, 19, 22];

          hours.forEach((hour, idx) => {
            const start = new Date(today);
            start.setDate(today.getDate() + dayOffset);
            start.setHours(hour, 30, 0, 0);

            const end = new Date(start);
            end.setHours(start.getHours() + 2, start.getMinutes() + 15);

            const room = roomsPayload[idx % roomsPayload.length];
            const format = formats[idx % formats.length];
            const language = languages[idx % languages.length];

            showtimesPayload.push({
              movie_id: movie.id,
              room_id: room.id,
              start_time: start.toISOString(),
              end_time: end.toISOString(),
              format: format,
              language: language,
              base_ticket_price: room.name.includes('VIP') ? 6000 : 4500,
              is_available: true
            });
          });
        }
      });

      await this.supabase.api.from('showtimes').upsert(showtimesPayload);

      // 4. Insertar Perfiles Demo
      this.seedStatusMessage.set('4/4 REGISTRANDO CREDENCIALES Y PERFILES...');
      const profilesPayload = SEED_PROFILES.map(p => ({
        id: p.id,
        email: p.email,
        first_name: p.firstName,
        last_name: p.lastName,
        birth_date: p.birthDate,
        blood_type: p.bloodType,
        eye_color: p.eyeColor,
        vacation_days_per_year: p.vacationDaysPerYear,
        role: p.role,
        points: p.points,
        wallet_balance: p.walletBalance
      }));

      await this.supabase.api.from('profiles').upsert(profilesPayload);

      // Re-fetch películas en servicio local
      await this.moviesService.fetchMovies();

      this.logAuditAction('DATABASE_SEED', 'Siembra ejecutada por Administrador desde la consola');

      const msg = '¡SIEMBRA COMPLETA Y FUNCIONES REGISTRADAS EN SUPABASE CON ÉXITO!';
      this.seedStatusMessage.set(msg);
      return { success: true, message: msg };

    } catch (err: any) {
      console.error('Error durante la siembra de DB:', err);
      const errStr = 'ERROR AL EJECUTAR LA SIEMBRA: ' + (err?.message || 'Revisá la conexión con Supabase');
      this.seedStatusMessage.set(errStr);
      return { success: false, message: errStr };
    } finally {
      this.isSeeding.set(false);
    }
  }

  /**
   * Registra una acción en la bitácora de auditoría
   */
  logAuditAction(action: string, details?: string): void {
    const newLog: AuditLog = {
      id: 'log-' + Date.now(),
      userId: 'admin-1',
      userEmail: 'weyland@weyland-yutani.com',
      userRole: 'admin',
      action,
      details,
      timestamp: new Date().toLocaleTimeString('es-AR') + ' ' + new Date().toLocaleDateString('es-AR')
    };

    this.auditLogs.set([newLog, ...this.auditLogs()]);
  }

  /**
   * Guarda o actualiza una película en la base de datos (CRUD)
   */
  async saveMovie(movieData: Partial<Movie>): Promise<boolean> {
    try {
      const id = isUUID(movieData.id) ? movieData.id! : crypto.randomUUID();
      const newMovie: Movie = {
        id,
        title: movieData.title || 'NUEVA PELÍCULA',
        synopsis: movieData.synopsis || '',
        posterUrl: movieData.posterUrl || 'https://images.justwatch.com/poster/8547285/s592/the-terminator.webp',
        durationMinutes: Number(movieData.durationMinutes) || 120,
        genres: movieData.genres || ['Ciencia Ficción'],
        ageRating: (Number(movieData.ageRating) || 0) as AgeRating,
        formats: movieData.formats || ['2D'],
        languages: movieData.languages || ['Subtitulada'],
        isRelease: !!movieData.isRelease,
        isPresale: !!movieData.isPresale,
        createdAt: new Date().toISOString()
      };

      const payload = {
        id: newMovie.id,
        title: newMovie.title,
        synopsis: newMovie.synopsis,
        poster_url: newMovie.posterUrl,
        duration_minutes: newMovie.durationMinutes,
        genres: newMovie.genres,
        age_rating: newMovie.ageRating,
        formats: newMovie.formats,
        languages: newMovie.languages,
        is_release: newMovie.isRelease,
        is_presale: newMovie.isPresale
      };

      const { error } = await this.supabase.api.from('movies').upsert(payload);
      if (error) {
        console.warn('Advertencia Supabase al guardar película (se aplica fallback local):', error);
      }

      // Actualización directa en la señal de MoviesService
      const currentMovies = this.moviesService.movies();
      const existingIdx = currentMovies.findIndex(m => m.id === id);
      if (existingIdx >= 0) {
        const updated = [...currentMovies];
        updated[existingIdx] = newMovie;
        this.moviesService.movies.set(updated);
      } else {
        this.moviesService.movies.set([newMovie, ...currentMovies]);
      }

      this.logAuditAction('MOVIE_UPDATE', `Película guardada: ${newMovie.title}`);
      return true;
    } catch (err) {
      console.error('Error al guardar película:', err);
      return false;
    }
  }

  /**
   * Guarda o actualiza un producto de Candy Bar en Supabase (CRUD)
   */
  async saveCandyProduct(productData: any): Promise<boolean> {
    try {
      const id = isUUID(productData.id) ? productData.id : crypto.randomUUID();
      const newProduct = {
        id,
        name: productData.name || 'NUEVO PRODUCTO',
        description: productData.description || '',
        category: productData.category || 'combos',
        price: Number(productData.price) || 0,
        imageUrl: productData.imageUrl || 'https://images.unsplash.com/photo-1585647347384-2593bc35786b?w=600&auto=format&fit=crop',
        isCombo: !!productData.isCombo,
        pointsCost: Number(productData.pointsCost) || 200,
        isAvailable: true
      };

      const payload = {
        id: newProduct.id,
        name: newProduct.name,
        description: newProduct.description,
        category: newProduct.category,
        price: newProduct.price,
        image_url: newProduct.imageUrl,
        is_combo: newProduct.isCombo,
        points_cost: newProduct.pointsCost,
        is_available: true
      };

      const { error } = await this.supabase.api.from('candy_products').upsert(payload);
      if (error) {
        console.warn('Advertencia Supabase al guardar Candy Product (se aplica fallback local):', error);
      }

      // Actualización directa en la señal de CandyService
      const currentProducts = this.candyService.products();
      const existingIdx = currentProducts.findIndex(p => p.id === id);
      if (existingIdx >= 0) {
        const updated = [...currentProducts];
        updated[existingIdx] = newProduct;
        this.candyService.products.set(updated);
      } else {
        this.candyService.products.set([newProduct, ...currentProducts]);
      }

      this.logAuditAction('CANDY_UPDATE', `Producto Candy Bar guardado: ${newProduct.name}`);
      return true;
    } catch (err) {
      console.error('Error al guardar producto de Candy Bar:', err);
      return false;
    }
  }

  /**
   * Exporta la bitácora de auditoría a formato CSV (compatible con Excel)
   */
  exportAuditLogsToCsv(): void {
    const logs = this.auditLogs();
    if (logs.length === 0) return;

    let csvContent = "data:text/csv;charset=utf-8,ID,ACCION,DETALLES,OPERADOR,ROL,FECHA_HORA\n";
    logs.forEach(l => {
      const row = `"${l.id}","${l.action}","${l.details || ''}","${l.userEmail}","${l.userRole}","${l.timestamp}"`;
      csvContent += row + "\n";
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `AUDITORIA_CINE_VIP_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    this.logAuditAction('REPORT_EXPORT', 'Exportación de bitácora de auditoría a archivo Excel/CSV');
  }

  /**
   * Exporta el reporte de ventas e ingresos a formato CSV (Excel)
   */
  exportSalesReportToCsv(tickets: any[]): void {
    if (!tickets || tickets.length === 0) return;

    let csvContent = "data:text/csv;charset=utf-8,ID_TICKET,CLIENTE,PELICULA,SALA,BUTACAS,TOTAL_PAGADO,ESTADO,FECHA\n";
    tickets.forEach(t => {
      const seatsStr = Array.isArray(t.seats) ? t.seats.join(';') : '';
      const row = `"${t.id}","${t.customerName}","${t.movieTitle}","${t.roomName}","${seatsStr}","${t.total}","${t.status}","${t.createdAt}"`;
      csvContent += row + "\n";
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `REPORTE_VENTAS_CINE_VIP_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    this.logAuditAction('REPORT_EXPORT', 'Exportación de reporte general de ventas a archivo Excel/CSV');
  }
}
