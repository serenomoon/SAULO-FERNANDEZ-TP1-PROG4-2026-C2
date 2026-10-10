import { Injectable, signal, computed, inject } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { Seat, SeatRow, SeatCategory, SeatStatus } from '../models/seat.model';
import { validateContiguousSeats, ContiguousValidationResult } from '../validators/contiguous-seats.validator';

@Injectable({
  providedIn: 'root'
})
export class SeatsService {
  private supabase = inject(SupabaseService);

  readonly seats = signal<Seat[]>([]);
  readonly selectedSeatIds = signal<string[]>([]);
  readonly basePrice = signal<number>(4500);
  readonly showtimeId = signal<string>('');

  // RF-21 / RN-05: Validador propio de contigüidad de butacas
  validateContiguousSelection(): ContiguousValidationResult {
    return validateContiguousSeats(this.selectedSeats());
  }

  // butacas seleccionadas
  readonly selectedSeats = computed(() => 
    this.seats().filter(s => this.selectedSeatIds().includes(s.id))
  );

  // cantidad de entradas
  readonly ticketCount = computed(() => this.selectedSeatIds().length);

  // total acumulado
  readonly totalAmount = computed(() => {
    const base = this.basePrice();
    return this.selectedSeats().reduce((sum, seat) => {
      return sum + Math.round(base * seat.priceModifier);
    }, 0);
  });

  // indica si hay vip seleccionadas
  readonly hasVipSelection = computed(() => 
    this.selectedSeats().some(s => s.category === 'vip')
  );

  private realtimeChannel: any = null;

  // RF-20: Suscripción a Supabase Realtime para actualizar disponibilidad en tiempo real
  subscribeToRealtime(showtimeId: string): void {
    this.unsubscribeRealtime();

    const channelName = `seats_realtime_${showtimeId.slice(0, 12)}`;
    try {
      this.realtimeChannel = this.supabase.api
        .channel(channelName)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'seats' },
          async (payload: any) => {
            console.log('⚡ [Supabase Realtime] Cambio en butacas detectado:', payload);
            await this.refreshOccupiedSeats(showtimeId);
          }
        )
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'tickets' },
          async (payload: any) => {
            console.log('⚡ [Supabase Realtime] Nuevo ticket registrado:', payload);
            await this.refreshOccupiedSeats(showtimeId);
          }
        )
        .subscribe((status: string) => {
          console.log(`⚡ [Supabase Realtime] Estado suscripción '${channelName}':`, status);
        });
    } catch (err) {
      console.warn('Error al iniciar canal Supabase Realtime para butacas:', err);
    }
  }

  unsubscribeRealtime(): void {
    if (this.realtimeChannel) {
      try {
        this.supabase.api.removeChannel(this.realtimeChannel);
      } catch (e) {
        console.warn('Error al desuscribir canal Realtime:', e);
      }
      this.realtimeChannel = null;
    }
  }

  async refreshOccupiedSeats(showtimeId: string): Promise<void> {
    const occupiedSet = new Set<string>();

    try {
      const { data } = await this.supabase.api.from('seats').select('*');
      if (data && data.length > 0) {
        for (const item of data) {
          const seatRow = item.seat_row || item.row;
          const seatNum = item.number;
          if (seatRow && seatNum) {
            const key = `${seatRow}-${seatNum}`.toUpperCase();
            const isMatchShowtime = !item.showtime_id || item.showtime_id === showtimeId || (showtimeId && showtimeId.includes(item.showtime_id));
            if (isMatchShowtime && (item.status === 'ocupada' || item.status === 'restringida')) {
              occupiedSet.add(key);
            }
          }
        }
      }
    } catch (e) {
      console.warn('Advertencia consultando tabla seats:', e);
    }

    try {
      const { data: ticketsData } = await this.supabase.api
        .from('tickets')
        .select('seats_json, showtime_id')
        .neq('status', 'cancelled');

      if (ticketsData && ticketsData.length > 0) {
        for (const t of ticketsData) {
          const isMatchShowtime = !t.showtime_id || t.showtime_id === showtimeId || (showtimeId && showtimeId.includes(t.showtime_id));
          if (!isMatchShowtime) continue;

          const seatList: any[] = t.seats_json || [];
          for (const s of seatList) {
            const rawStr = typeof s === 'string' ? s : (s.id || `${s.row}-${s.number}`);
            const match = rawStr.match(/([A-Z])-?(\d+)/i);
            if (match) {
              occupiedSet.add(`${match[1]}-${match[2]}`.toUpperCase());
            } else if (rawStr) {
              occupiedSet.add(rawStr.trim().toUpperCase());
            }
          }
        }
      }
    } catch (e) {
      console.warn('Advertencia consultando tabla tickets:', e);
    }

    const updated = this.seats().map(seat => {
      const seatKey = `${seat.row}-${seat.number}`.toUpperCase();
      if (occupiedSet.has(seatKey) || occupiedSet.has(seat.id.toUpperCase())) {
        return { ...seat, status: 'ocupada' as SeatStatus };
      }
      return seat.status === 'ocupada' ? { ...seat, status: 'disponible' as SeatStatus } : seat;
    });
    this.seats.set(updated);

    // RF-22: Impedir que dos operaciones confirmen simultaneamente la misma butaca
    const currentSelected = this.selectedSeatIds();
    const stillValid = currentSelected.filter(id => {
      const targetSeat = updated.find(s => s.id === id);
      return targetSeat && targetSeat.status !== 'ocupada' && targetSeat.status !== 'restringida';
    });

    if (stillValid.length !== currentSelected.length) {
      this.selectedSeatIds.set(stillValid);
    }
  }

  // cargo o genero el mapa de butacas
  async loadSeatMap(showtimeId: string, baseTicketPrice: number): Promise<void> {
    this.showtimeId.set(showtimeId);
    this.basePrice.set(baseTicketPrice);
    this.selectedSeatIds.set([]);

    // 1. genero la grilla completa
    this.generateFullSeatMap(baseTicketPrice);

    // 2. sincronizo butacas ocupadas desde DB
    await this.refreshOccupiedSeats(showtimeId);

    // 3. activo suscripción a Supabase Realtime (RF-20, RF-22)
    this.subscribeToRealtime(showtimeId);
  }

  // RF-22: Verifica si alguna de las butacas seleccionadas ya fue confirmada en la BD por otro cliente
  async checkSeatsOccupiedInDb(showtimeId: string, seatList: Seat[]): Promise<string[]> {
    await this.refreshOccupiedSeats(showtimeId);
    const occupiedNames: string[] = [];
    for (const s of seatList) {
      const updated = this.seats().find(item => item.id === s.id);
      if (updated && (updated.status === 'ocupada' || updated.status === 'restringida')) {
        occupiedNames.push(`${s.row}-${s.number}`);
      }
    }
    return occupiedNames;
  }

  // selecciono o deselecciono una butaca
  toggleSeat(seatId: string): void {
    const target = this.seats().find(s => s.id === seatId);
    if (!target || target.status === 'ocupada' || target.status === 'restringida') {
      return;
    }

    const currentSelected = this.selectedSeatIds();
    if (currentSelected.includes(seatId)) {
      this.selectedSeatIds.set(currentSelected.filter(id => id !== seatId));
    } else {
      // maximo 10 entradas por compra
      if (currentSelected.length >= 10) {
        alert('Límite de 10 entradas por reserva alcanzado.');
        return;
      }
      this.selectedSeatIds.set([...currentSelected, seatId]);
    }
  }

  // limpio la seleccion
  clearSelection(): void {
    this.selectedSeatIds.set([]);
  }

  // genero el mapa completo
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

        generated.push({
          id: `${row}-${n}`,
          row,
          number: n,
          columnBlock: block,
          category,
          status: 'disponible',
          priceModifier
        });
      }
    });

    this.seats.set(generated);
  }

  // marco las butacas como ocupadas en la bd
  async markSeatsAsOccupiedInDb(showtimeId: string, seatList: any[]): Promise<void> {
    if (!seatList || seatList.length === 0) return;

    // busca el uuid si el id de funcion vino armado a mano
    let validShowtimeId = showtimeId;
    const uuidMatch = showtimeId.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
    if (uuidMatch) {
      validShowtimeId = uuidMatch[0];
    } else {
      try {
        const { data: stFirst } = await this.supabase.api
          .from('showtimes')
          .select('id')
          .limit(1)
          .maybeSingle();
        if (stFirst?.id) {
          validShowtimeId = stFirst.id;
        }
      } catch (e) {
        console.warn('Error resolviendo showtime_id:', e);
      }
    }

    try {
      const payloads: any[] = [];

      for (const s of seatList) {
        const rawStr = typeof s === 'string' ? s : (s.id || `${s.row}-${s.number}`);
        const match = rawStr.match(/([A-Z])-?(\d+)/i);

        let rowStr = '';
        let numVal = 0;

        if (match) {
          rowStr = match[1].toUpperCase();
          numVal = parseInt(match[2], 10);
        } else if (s.row && s.number) {
          rowStr = String(s.row).toUpperCase();
          numVal = parseInt(s.number, 10);
        }

        if (rowStr && numVal > 0) {
          const isVip = rowStr === 'R' || rowStr === 'S' || rowStr === 'T';
          const isAccessible = rowStr === 'J' || rowStr === 'K';
          const category = isVip ? 'vip' : (isAccessible ? 'accessible' : 'standard');
          
          let block = 2;
          if (numVal <= 4) block = 1;
          else if (numVal > 24) block = 3;

          payloads.push({
            showtime_id: validShowtimeId,
            seat_row: rowStr,
            number: numVal,
            column_block: block,
            category,
            status: 'ocupada',
            price_modifier: isVip ? 1.3 : 1.0
          });
        }
      }

      if (payloads.length > 0) {
        const { error } = await this.supabase.api
          .from('seats')
          .upsert(payloads, { onConflict: 'showtime_id, seat_row, number' });

        if (error) {
          console.warn('Error haciendo upsert en tabla seats:', error);
        } else {
          console.log('✅ Butacas marcadas correctamente como OCUPADAS en public.seats:', payloads);
        }
      }
    } catch (err) {
      console.warn('Excepción guardando butacas ocupadas en DB:', err);
    }
  }
}
