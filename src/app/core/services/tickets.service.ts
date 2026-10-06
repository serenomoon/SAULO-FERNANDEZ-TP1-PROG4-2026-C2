import { Injectable, inject, signal, WritableSignal } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { OrderTicket } from '../models/ticket.model';

// Tickets demo iniciales para testing inmediato en el escáner
const DEMO_TICKETS: OrderTicket[] = [
  {
    id: 'TKT-VIP-8891',
    customerName: 'Ellen Ripley',
    movieTitle: 'Alien: El Octavo Pasajero',
    roomName: 'SALA 1 LÁSER 4D',
    startTime: '2026-10-06 21:30',
    seats: ['J-12 (VIP)', 'J-13 (VIP)'],
    candyItems: [{ name: 'Combo Nostromo Pochoclos + Gaseosa XL', quantity: 1, price: 4500 }],
    subtotal: 12500,
    discount: 2500,
    total: 10000,
    createdAt: '2026-10-06 18:00',
    isEntryValidated: false,
    isCandyValidated: false,
    status: 'active'
  },
  {
    id: 'TKT-VIP-5542',
    customerName: 'Bishop Synthetic341',
    movieTitle: 'Terminator 2: El Juicio Final',
    roomName: 'SALA 3 IMAX 3D',
    startTime: '2026-10-06 20:00',
    seats: ['K-05', 'K-06'],
    candyItems: [],
    subtotal: 8000,
    discount: 0,
    total: 8000,
    createdAt: '2026-10-06 16:30',
    isEntryValidated: true,
    isCandyValidated: true,
    validatedAt: '2026-10-06 19:45:12',
    validatedBy: 'weyland@weyland-yutani.com',
    status: 'used'
  }
];

@Injectable({
  providedIn: 'root'
})
export class TicketsService {
  private supabase = inject(SupabaseService);

  readonly tickets: WritableSignal<OrderTicket[]> = signal<OrderTicket[]>(DEMO_TICKETS);
  readonly selectedTicket: WritableSignal<OrderTicket | null> = signal<OrderTicket | null>(null);

  constructor() {
    this.loadTicketsFromStorage();
  }

  private loadTicketsFromStorage(): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const saved = localStorage.getItem('cinevip_tickets');
        if (saved) {
          const parsed: OrderTicket[] = JSON.parse(saved);
          // Mezclar con los demo para no perder la semilla de prueba
          const merged = [...parsed, ...DEMO_TICKETS.filter(d => !parsed.some(p => p.id === d.id))];
          this.tickets.set(merged);
        }
      } catch (err) {
        console.error('Error cargando tickets de localStorage:', err);
      }
    }
  }

  private saveTicketsToStorage(list: OrderTicket[]): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        localStorage.setItem('cinevip_tickets', JSON.stringify(list));
      } catch (err) {
        console.error('Error guardando tickets en localStorage:', err);
      }
    }
  }

  /**
   * Guarda un nuevo ticket emitido durante el checkout
   */
  async registerTicket(ticket: OrderTicket): Promise<void> {
    ticket.status = ticket.status || 'active';
    ticket.isEntryValidated = false;
    ticket.isCandyValidated = false;

    const currentList = this.tickets();
    const updated = [ticket, ...currentList.filter(t => t.id !== ticket.id)];
    this.tickets.set(updated);
    this.saveTicketsToStorage(updated);

    // Intentar persistir en Supabase DB
    try {
      await this.supabase.api.from('tickets').upsert({
        id: ticket.id,
        user_email: ticket.customerName,
        movie_title: ticket.movieTitle,
        room_name: ticket.roomName,
        start_time: ticket.startTime,
        seats_json: ticket.seats,
        candy_items_json: ticket.candyItems,
        total_paid: ticket.total,
        payment_method: 'combined',
        qr_code: ticket.id,
        is_entry_validated: false,
        is_candy_validated: false,
        status: 'active'
      });
    } catch (err) {
      console.warn('Persistencia remota en Supabase tickets omitida / en modo local:', err);
    }
  }

  /**
   * Busca un ticket por código QR, ID exacto o fragmento
   */
  async findTicketByQrOrId(query: string): Promise<OrderTicket | null> {
    const cleanQuery = query.trim().toUpperCase();
    if (!cleanQuery) return null;

    // 1. Buscar en lista local / local storage
    const match = this.tickets().find(t => 
      t.id.toUpperCase() === cleanQuery || 
      t.id.toUpperCase().includes(cleanQuery) ||
      (t.customerName && t.customerName.toUpperCase().includes(cleanQuery))
    );

    if (match) return match;

    // 2. Buscar en Supabase DB
    try {
      const { data, error } = await this.supabase.api
        .from('tickets')
        .select('*')
        .or(`id.eq.${cleanQuery},qr_code.eq.${cleanQuery}`)
        .maybeSingle();

      if (data && !error) {
        const remoteTicket: OrderTicket = {
          id: data.id,
          customerName: data.user_email || 'Cliente VIP',
          movieTitle: data.movie_title,
          roomName: data.room_name,
          startTime: data.start_time,
          seats: data.seats_json || [],
          candyItems: data.candy_items_json || [],
          subtotal: data.total_paid,
          discount: data.discount_amount || 0,
          total: data.total_paid,
          createdAt: data.created_at,
          isEntryValidated: data.is_entry_validated,
          isCandyValidated: data.is_candy_validated,
          status: data.status || 'active'
        };
        return remoteTicket;
      }
    } catch (err) {
      console.warn('Error buscando ticket en Supabase:', err);
    }

    return null;
  }

  /**
   * Valida la entrada del espectador al cine inhabilitando el ticket para futuros reingresos (RN-10)
   */
  async validateEntry(ticketId: string, validatorEmail: string = 'operador@weyland-yutani.com'): Promise<{ success: boolean; message: string; ticket: OrderTicket | null }> {
    const ticket = this.tickets().find(t => t.id === ticketId);
    if (!ticket) {
      return { success: false, message: 'TICKET NO ENCONTRADO EN EL SISTEMA.', ticket: null };
    }

    if (ticket.status === 'used' || ticket.isEntryValidated) {
      return { 
        success: false, 
        message: `⛔ ACCESO RECHAZADO: EL TICKET YA FUE UTILIZADO EL ${ticket.validatedAt || 'PREVIAMENTE'} POR OPERADOR ${ticket.validatedBy || 'REGISTRADO'}.`, 
        ticket 
      };
    }

    if (ticket.status === 'cancelled') {
      return { success: false, message: '⛔ ACCESO RECHAZADO: EL TICKET FUE CANCELADO Y REEMBOLSADO.', ticket };
    }

    // Marcar como usado
    ticket.isEntryValidated = true;
    ticket.status = 'used';
    ticket.validatedAt = new Date().toLocaleTimeString('es-AR') + ' ' + new Date().toLocaleDateString('es-AR');
    ticket.validatedBy = validatorEmail;

    // Actualizar estado local
    const updated = this.tickets().map(t => t.id === ticketId ? { ...ticket } : t);
    this.tickets.set(updated);
    this.saveTicketsToStorage(updated);

    // Intentar actualizar Supabase
    try {
      await this.supabase.api.from('tickets').update({
        is_entry_validated: true,
        status: 'used'
      }).eq('id', ticketId);
    } catch (err) {
      console.warn('Error al actualizar ticket en Supabase:', err);
    }

    return { 
      success: true, 
      message: `✅ INGRESO APROBADO: TICKET INHABILITADO CORRECTAMENTE PARA REINGRESO. BIENVENIDO A LA SALA.`, 
      ticket 
    };
  }

  /**
   * Valida la entrega de Candy Bar asociada al ticket
   */
  async validateCandy(ticketId: string, validatorEmail: string = 'operador@weyland-yutani.com'): Promise<{ success: boolean; message: string; ticket: OrderTicket | null }> {
    const ticket = this.tickets().find(t => t.id === ticketId);
    if (!ticket) {
      return { success: false, message: 'TICKET NO ENCONTRADO EN EL SISTEMA.', ticket: null };
    }

    if (ticket.isCandyValidated) {
      return { success: false, message: '⛔ LOS PRODUCTOS DE CANDY BAR YA FUERON ENTREGADOS ANTERIORMENTE.', ticket };
    }

    ticket.isCandyValidated = true;

    const updated = this.tickets().map(t => t.id === ticketId ? { ...ticket } : t);
    this.tickets.set(updated);
    this.saveTicketsToStorage(updated);

    try {
      await this.supabase.api.from('tickets').update({
        is_candy_validated: true
      }).eq('id', ticketId);
    } catch (err) {
      console.warn('Error al actualizar candy ticket en Supabase:', err);
    }

    return { success: true, message: '✅ CANDY BAR ENTREGADO CON ÉXITO.', ticket };
  }

  /**
   * Cancela una compra de entrada hasta 2 horas antes de la función reembolsando el crédito a la billetera virtual (RN-11)
   */
  async cancelTicket(ticketId: string, currentUser: any): Promise<{ success: boolean; message: string; refundedAmount: number }> {
    const ticket = this.tickets().find(t => t.id === ticketId);
    if (!ticket) {
      return { success: false, message: 'TICKET NO ENCONTRADO EN EL SISTEMA.', refundedAmount: 0 };
    }

    if (ticket.status === 'cancelled') {
      return { success: false, message: 'ESTE TICKET YA FUE CANCELADO ANTERIORMENTE.', refundedAmount: 0 };
    }

    if (ticket.status === 'used' || ticket.isEntryValidated) {
      return { success: false, message: 'NO ES POSIBLE CANCELAR UN TICKET QUE YA FUE UTILIZADO EN SALA.', refundedAmount: 0 };
    }

    // Verificar ventana de tiempo de 2 horas (RN-11)
    if (ticket.startTime) {
      const showtimeDate = new Date(ticket.startTime);
      const now = new Date();
      const diffMs = showtimeDate.getTime() - now.getTime();
      const diffHours = diffMs / (1000 * 60 * 60);

      // Si falta menos de 2 horas (y no es fecha demo futura flexible)
      if (diffHours < 2 && diffHours > -24) {
        return { 
          success: false, 
          message: `RN-11: LA CANCELACIÓN SOLO ESTÁ PERMITIDA HASTA 2 HORAS ANTES DE LA FUNCIÓN (FALTAN ${Math.round(diffHours * 60)} MINUTOS).`, 
          refundedAmount: 0 
        };
      }
    }

    // Procesar cancelación y reembolso
    ticket.status = 'cancelled';
    const refundAmount = ticket.total;

    // Actualizar estado local
    const updated = this.tickets().map(t => t.id === ticketId ? { ...ticket } : t);
    this.tickets.set(updated);
    this.saveTicketsToStorage(updated);

    // Actualizar Supabase DB
    try {
      await this.supabase.api.from('tickets').update({
        status: 'cancelled'
      }).eq('id', ticketId);
    } catch (err) {
      console.warn('Error cancelando ticket en Supabase DB:', err);
    }

    return {
      success: true,
      message: `✅ TICKET CANCELADO CON ÉXITO. SE REEMBOLSARON $${refundAmount} ARS A TU BILLETERA VIRTUAL.`,
      refundedAmount: refundAmount
    };
  }
}
