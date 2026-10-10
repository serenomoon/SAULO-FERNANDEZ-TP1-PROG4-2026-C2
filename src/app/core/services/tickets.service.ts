import { Injectable, inject, signal, WritableSignal } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { AuthService } from './auth.service';
import { SeatsService } from './seats.service';
import { AdminService } from './admin.service';
import { OrderTicket } from '../models/ticket.model';

function extractUuid(str?: string): string | null {
  if (!str) return null;
  const match = str.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  return match ? match[0] : null;
}

@Injectable({
  providedIn: 'root'
})
export class TicketsService {
  private supabase = inject(SupabaseService);
  private authService = inject(AuthService);
  private seatsService = inject(SeatsService);
  private adminService = inject(AdminService);

  readonly tickets: WritableSignal<OrderTicket[]> = signal<OrderTicket[]>([]);
  readonly selectedTicket: WritableSignal<OrderTicket | null> = signal<OrderTicket | null>(null);

  constructor() {
    // limpio residuos previos en localstorage
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        Object.keys(localStorage).forEach(key => {
          if (key.startsWith('cinevip_')) {
            localStorage.removeItem(key);
          }
        });
      } catch (e) {
        console.warn('Error al limpiar localStorage en TicketsService:', e);
      }
    }
    this.fetchTicketsFromSupabase();
  }

  // consulto tickets en supabase
  async fetchTicketsFromSupabase(): Promise<OrderTicket[]> {
    try {
      const { data, error } = await this.supabase.api
        .from('tickets')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && data) {
        const remoteTickets: OrderTicket[] = data.map((item: any) => ({
          id: item.qr_code || item.id,
          customerName: item.user_email || 'Cliente VIP',
          movieTitle: item.movie_title,
          roomName: item.room_name,
          startTime: item.start_time,
          seats: item.seats_json || [],
          candyItems: item.candy_items_json || [],
          subtotal: item.total_paid,
          discount: item.discount_amount || 0,
          total: item.total_paid,
          createdAt: item.created_at,
          isEntryValidated: item.is_entry_validated,
          isCandyValidated: item.is_candy_validated,
          status: item.status || 'active'
        }));

        this.tickets.set(remoteTickets);
        return remoteTickets;
      }
    } catch (err) {
      console.warn('Error al consultar tickets en Supabase DB:', err);
    }
    return this.tickets();
  }

  // registro un ticket en supabase
  async registerTicket(ticket: OrderTicket): Promise<void> {
    ticket.status = ticket.status || 'active';
    ticket.isEntryValidated = false;
    ticket.isCandyValidated = false;

    // 1. resuelvo showtime_id
    let validShowtimeId: string | null = extractUuid((ticket as any).showtimeId);

    try {
      if (validShowtimeId) {
        const { data: stCheck } = await this.supabase.api
          .from('showtimes')
          .select('id')
          .eq('id', validShowtimeId)
          .maybeSingle();
        if (!stCheck) validShowtimeId = null;
      }

      if (!validShowtimeId) {
        const { data: stFirst } = await this.supabase.api
          .from('showtimes')
          .select('id')
          .limit(1)
          .maybeSingle();
        if (stFirst && extractUuid(stFirst.id)) {
          validShowtimeId = stFirst.id;
        }
      }
    } catch (e) {
      console.warn('Error buscando showtime_id en DB:', e);
    }

    if (!validShowtimeId) {
      console.error('No se encontró ningún showtime_id válido en public.showtimes.');
      return;
    }

    // 2. resuelvo user_id
    const GUEST_ID = '00000000-0000-0000-0000-000000000000';
    const currentUser = this.authService.currentUser();
    const userIdUuid = currentUser && extractUuid(currentUser.id) ? currentUser.id : GUEST_ID;

    // 3. inserto en supabase
    try {
      const guestInfo = ticket.customerDni 
        ? `${ticket.customerName || 'Invitado VIP'} (DNI: ${ticket.customerDni})`
        : (ticket.customerName || 'cliente@cinevip.com');

      const payload = {
        user_id: userIdUuid,
        user_email: currentUser?.email || guestInfo,
        showtime_id: validShowtimeId,
        movie_title: ticket.movieTitle || 'Película Cine VIP',
        room_name: ticket.roomName || 'Sala Principal',
        start_time: ticket.startTime ? new Date(ticket.startTime).toISOString() : new Date().toISOString(),
        seats_json: ticket.seats || [],
        candy_items_json: ticket.candyItems || [],
        coupon_code: (ticket as any).couponCode || null,
        discount_amount: ticket.discount || 0,
        wallet_credit_used: (ticket as any).walletCreditUsed || 0,
        points_earned: Math.floor(ticket.total || 0),
        total_paid: ticket.total || 0,
        payment_method: 'combined',
        qr_code: ticket.id,
        is_entry_validated: false,
        is_candy_validated: false,
        status: 'active'
      };

      const { data, error } = await this.supabase.api
        .from('tickets')
        .insert([payload])
        .select();

      if (error) {
        console.error('Error al insertar ticket:', error);
      } else {
        // marco las butacas como ocupadas
        if (validShowtimeId && ticket.seats && ticket.seats.length > 0) {
          await this.seatsService.markSeatsAsOccupiedInDb(validShowtimeId, ticket.seats);
        }
        await this.adminService.logAuditAction(
          'TICKET_PURCHASE', 
          `Compra de ticket efectuada por ${ticket.customerName || 'Invitado'} (${ticket.seats?.length || 0} butacas) - Película: ${ticket.movieTitle || 'Cine VIP'}`
        );
      }
    } catch (err) {
      console.error('Excepción al registrar ticket en Supabase DB:', err);
    }

    // refresco la lista desde la bd
    await this.fetchTicketsFromSupabase();
  }

  // busco un ticket por qr o id
  async findTicketByQrOrId(query: string): Promise<OrderTicket | null> {
    const cleanQuery = query.trim().toUpperCase();
    if (!cleanQuery) return null;

    // 1. consulta directa a supabase
    try {
      const uuidCandidate = extractUuid(cleanQuery);
      let queryBuilder = this.supabase.api.from('tickets').select('*');

      if (uuidCandidate && uuidCandidate.toUpperCase() === cleanQuery) {
        queryBuilder = queryBuilder.or(`id.eq.${uuidCandidate},qr_code.ilike.${cleanQuery}`);
      } else {
        queryBuilder = queryBuilder.ilike('qr_code', cleanQuery);
      }

      const { data, error } = await queryBuilder.maybeSingle();

      if (data && !error) {
        const remoteTicket: OrderTicket = {
          id: data.qr_code || data.id,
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
      console.warn('Error buscando ticket en Supabase DB:', err);
    }

    // 2. re-consulto tickets
    const updatedList = await this.fetchTicketsFromSupabase();
    const match = updatedList.find(t => 
      t.id.toUpperCase() === cleanQuery || 
      t.id.toUpperCase().includes(cleanQuery) ||
      (t.customerName && t.customerName.toUpperCase().includes(cleanQuery))
    );

    return match || null;
  }

  // valido la entrada a la sala
  async validateEntry(ticketId: string, validatorEmail: string = 'operador@weyland-yutani.com'): Promise<{ success: boolean; message: string; ticket: OrderTicket | null }> {
    let ticket = await this.findTicketByQrOrId(ticketId);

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

    // actualizo directo en la bd
    try {
      const uuidCandidate = extractUuid(ticketId);
      let updateQuery = this.supabase.api.from('tickets').update({
        is_entry_validated: true,
        status: 'used'
      });

      if (uuidCandidate && uuidCandidate === ticketId) {
        updateQuery = updateQuery.eq('id', ticketId);
      } else {
        updateQuery = updateQuery.eq('qr_code', ticketId);
      }

      const { error } = await updateQuery.select();
      if (error) {
        console.error('Error actualizando ingreso en Supabase DB:', error);
      }
    } catch (err) {
      console.warn('Excepción actualizando ingreso en Supabase DB:', err);
    }

    // refresco desde la bd
    const list = await this.fetchTicketsFromSupabase();
    const updatedTicket = list.find(t => t.id.toUpperCase() === ticketId.trim().toUpperCase()) || {
      ...ticket,
      isEntryValidated: true,
      status: 'used'
    };

    await this.adminService.logAuditAction(
      'TICKET_VALIDATE_ENTRY',
      `Ingreso a sala validado para Ticket QR/ID [${ticket.id}] por el operador ${validatorEmail}`
    );

    return { 
      success: true, 
      message: `✅ INGRESO APROBADO: TICKET INHABILITADO CORRECTAMENTE PARA REINGRESO. BIENVENIDO A LA SALA.`, 
      ticket: updatedTicket 
    };
  }

  // valido la entrega del candy bar
  async validateCandy(ticketId: string, validatorEmail: string = 'operador@weyland-yutani.com'): Promise<{ success: boolean; message: string; ticket: OrderTicket | null }> {
    let ticket = await this.findTicketByQrOrId(ticketId);

    if (!ticket) {
      return { success: false, message: 'TICKET NO ENCONTRADO EN EL SISTEMA.', ticket: null };
    }

    if (ticket.isCandyValidated) {
      return { success: false, message: '⛔ LOS PRODUCTOS DE CANDY BAR YA FUERON ENTREGADOS ANTERIORMENTE.', ticket };
    }

    try {
      const uuidCandidate = extractUuid(ticketId);
      let updateQuery = this.supabase.api.from('tickets').update({
        is_candy_validated: true
      });

      if (uuidCandidate && uuidCandidate === ticketId) {
        updateQuery = updateQuery.eq('id', ticketId);
      } else {
        updateQuery = updateQuery.eq('qr_code', ticketId);
      }

      const { error } = await updateQuery.select();
      if (error) {
        console.error('Error actualizando candy en Supabase DB:', error);
      }
    } catch (err) {
      console.warn('Excepción actualizando candy en Supabase DB:', err);
    }

    const list = await this.fetchTicketsFromSupabase();
    const updatedTicket = list.find(t => t.id.toUpperCase() === ticketId.trim().toUpperCase()) || {
      ...ticket,
      isCandyValidated: true
    };

    await this.adminService.logAuditAction(
      'TICKET_VALIDATE_CANDY',
      `Entrega de productos de Candy Bar efectuada para Ticket QR/ID [${ticket.id}] por operador ${validatorEmail}`
    );

    return { success: true, message: '✅ CANDY BAR ENTREGADO CON ÉXITO.', ticket: updatedTicket };
  }

  // me fijo si se puede cancelar el ticket
  async cancelTicket(ticketId: string, currentUser: any): Promise<{ success: boolean; message: string; refundedAmount: number }> {
    const ticket = await this.findTicketByQrOrId(ticketId);
    if (!ticket) {
      return { success: false, message: 'TICKET NO ENCONTRADO EN EL SISTEMA.', refundedAmount: 0 };
    }

    if (ticket.status === 'cancelled') {
      return { success: false, message: 'ESTE TICKET YA FUE CANCELADO ANTERIORMENTE.', refundedAmount: 0 };
    }

    if (ticket.status === 'used' || ticket.isEntryValidated) {
      return { success: false, message: 'NO ES POSIBLE CANCELAR UN TICKET QUE YA FUE UTILIZADO EN SALA.', refundedAmount: 0 };
    }

    // se fija si faltan mas de 2 horas para cancelar
    if (ticket.startTime) {
      const showtimeDate = new Date(ticket.startTime);
      const now = new Date();
      const diffMs = showtimeDate.getTime() - now.getTime();
      const diffHours = diffMs / (1000 * 60 * 60);

      if (diffHours < 2 && diffHours > -24) {
        return { 
          success: false, 
          message: `RN-11: LA CANCELACIÓN SOLO ESTÁ PERMITIDA HASTA 2 HORAS ANTES DE LA FUNCIÓN (FALTAN ${Math.round(diffHours * 60)} MINUTOS).`, 
          refundedAmount: 0 
        };
      }
    }

    const refundAmount = ticket.total;

    try {
      const uuidCandidate = extractUuid(ticketId);
      let updateQuery = this.supabase.api.from('tickets').update({
        status: 'cancelled'
      });

      if (uuidCandidate && uuidCandidate === ticketId) {
        updateQuery = updateQuery.eq('id', ticketId);
      } else {
        updateQuery = updateQuery.eq('qr_code', ticketId);
      }

      await updateQuery;
    } catch (err) {
      console.warn('Error cancelando ticket en Supabase DB:', err);
    }

    await this.fetchTicketsFromSupabase();

    return {
      success: true,
      message: `✅ TICKET CANCELADO CON ÉXITO. SE REEMBOLSARON $${refundAmount} ARS A TU BILLETERA VIRTUAL.`,
      refundedAmount: refundAmount
    };
  }
}

