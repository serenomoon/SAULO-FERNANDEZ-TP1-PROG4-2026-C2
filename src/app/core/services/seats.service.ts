import { Injectable, signal, computed, inject } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { Seat, SeatRow, SeatCategory, SeatStatus } from '../models/seat.model';

@Injectable({
  providedIn: 'root'
})
export class SeatsService {
  private supabase = inject(SupabaseService);

  readonly seats = signal<Seat[]>([]);
  readonly selectedSeatIds = signal<string[]>([]);
  readonly basePrice = signal<number>(4500);
  readonly showtimeId = signal<string>('');

  // Butacas seleccionadas por el usuario
  readonly selectedSeats = computed(() => 
    this.seats().filter(s => this.selectedSeatIds().includes(s.id))
  );

  // Cantidad de entradas seleccionadas
  readonly ticketCount = computed(() => this.selectedSeatIds().length);

  // Total acumulado considerando tarifas VIP (RN-16: +30% recargo)
  readonly totalAmount = computed(() => {
    const base = this.basePrice();
    return this.selectedSeats().reduce((sum, seat) => {
      return sum + Math.round(base * seat.priceModifier);
    }, 0);
  });

  // Indica si la selección incluye butacas VIP (para mostrar advertencia tarifaria RN-16)
  readonly hasVipSelection = computed(() => 
    this.selectedSeats().some(s => s.category === 'vip')
  );

  /**
   * Carga o genera el mapa de 20 filas (A a T) para la función especificada
   */
  async loadSeatMap(showtimeId: string, baseTicketPrice: number): Promise<void> {
    this.showtimeId.set(showtimeId);
    this.basePrice.set(baseTicketPrice);
    this.selectedSeatIds.set([]);

    try {
      // Intenta consultar la tabla `seats` en Supabase para obtener el estado en tiempo real
      const { data, error } = await this.supabase.api
        .from('seats')
        .select('*')
        .eq('showtime_id', showtimeId);

      if (!error && data && data.length > 0) {
        const mappedFromDb: Seat[] = data.map(item => ({
          id: item.id,
          row: item.row as SeatRow,
          number: item.number,
          columnBlock: item.column_block || 2,
          category: item.category as SeatCategory,
          status: item.status as SeatStatus,
          priceModifier: item.price_modifier || (item.category === 'vip' ? 1.3 : 1.0)
        }));
        this.seats.set(mappedFromDb);
        return;
      }

      // Si no existen butacas cargadas en la BD para esa función, genera la grilla completa
      this.generateFullSeatMap(baseTicketPrice);
    } catch {
      this.generateFullSeatMap(baseTicketPrice);
    }
  }

  /**
   * Alterna la selección de una butaca
   */
  toggleSeat(seatId: string): void {
    const target = this.seats().find(s => s.id === seatId);
    if (!target || target.status === 'ocupada' || target.status === 'restringida') {
      return;
    }

    const currentSelected = this.selectedSeatIds();
    if (currentSelected.includes(seatId)) {
      this.selectedSeatIds.set(currentSelected.filter(id => id !== seatId));
    } else {
      // Máximo 10 entradas por transacción
      if (currentSelected.length >= 10) {
        alert('Límite de 10 entradas por reserva alcanzado.');
        return;
      }
      this.selectedSeatIds.set([...currentSelected, seatId]);
    }
  }

  /**
   * Limpia las butacas seleccionadas
   */
  clearSelection(): void {
    this.selectedSeatIds.set([]);
  }

  /**
   * Genera el mapa completo de 20 filas (A a T) con 3 bloques
   */
  private generateFullSeatMap(baseTicketPrice: number): void {
    const rows: SeatRow[] = ['A','B','C','D','E','F','G','H','I','J','K','L','M','N','O','P','Q','R','S','T'];
    const generated: Seat[] = [];

    rows.forEach((row, rowIdx) => {
      const isAccessible = row === 'J' || row === 'K';
      const isVip = row === 'R' || row === 'S' || row === 'T';
      const category: SeatCategory = isVip ? 'vip' : (isAccessible ? 'accessible' : 'standard');
      const priceModifier = isVip ? 1.3 : 1.0;
      const count = isAccessible ? 14 : 28;

      for (let n = 1; n <= count; n++) {
        let block: 1 | 2 | 3 = 2;
        if (n <= 4) block = 1;
        else if (n > count - 4) block = 3;

        // Simula algunas butacas ocupadas previamente de forma determinista para la prueba
        const isOccupied = (rowIdx * 7 + n) % 11 === 0 && !isAccessible;

        generated.push({
          id: `${row}-${n}`,
          row,
          number: n,
          columnBlock: block,
          category,
          status: isOccupied ? 'ocupada' : 'disponible',
          priceModifier
        });
      }
    });

    this.seats.set(generated);
  }
}
