import { Component, inject, signal, WritableSignal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { generateQrCodeUrl } from '../../core/utils/qr.util';

import { SeatsService } from '../../core/services/seats.service';
import { CandyService } from '../../core/services/candy.service';
import { AuthService } from '../../core/services/auth.service';
import { MoviesService } from '../../core/services/movies.service';
import { ShowtimesService } from '../../core/services/showtimes.service';
import { CheckoutService } from '../../core/services/checkout.service';
import { TicketsService } from '../../core/services/tickets.service';
import { OrderTicket } from '../../core/models/ticket.model';
import { Movie } from '../../core/models/movie.model';
import { Showtime } from '../../core/models/showtime.model';
import { Seat } from '../../core/models/seat.model';

@Component({
  selector: 'app-checkout',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './checkout.component.html',
  styleUrl: './checkout.component.css'
})
export class CheckoutComponent implements OnInit {
  readonly seatsService = inject(SeatsService);
  readonly candyService = inject(CandyService);
  readonly authService = inject(AuthService);
  readonly moviesService = inject(MoviesService);
  readonly showtimesService = inject(ShowtimesService);
  readonly checkoutService = inject(CheckoutService);
  readonly ticketsService = inject(TicketsService);
  readonly router = inject(Router);
  readonly route = inject(ActivatedRoute);

  readonly movie: WritableSignal<Movie | null> = signal<Movie | null>(null);
  readonly showtime: WritableSignal<Showtime | null> = signal<Showtime | null>(null);

  // Form Signals / Fields
  readonly customerName: WritableSignal<string> = signal<string>('');
  readonly customerEmail: WritableSignal<string> = signal<string>('');
  readonly customerDni: WritableSignal<string> = signal<string>('');
  readonly couponCode: WritableSignal<string> = signal<string>('');
  readonly appliedCoupon: WritableSignal<string | null> = signal<string | null>(null);
  readonly discountRate: WritableSignal<number> = signal<number>(0);

  readonly paymentMethod: WritableSignal<'wallet' | 'card'> = signal<'wallet' | 'card'>('wallet');
  readonly isProcessing: WritableSignal<boolean> = signal<boolean>(false);
  readonly errorMessage: WritableSignal<string | null> = signal<string | null>(null);

  // Completed Order Signal
  readonly completedOrder: WritableSignal<OrderTicket | null> = signal<OrderTicket | null>(null);
  readonly qrDataUrl: WritableSignal<string | null> = signal<string | null>(null);

  // Getters para montos y totalizaciones
  get seatsTotal(): number {
    return this.seatsService.totalAmount();
  }

  get candyTotal(): number {
    return this.candyService.candyTotal();
  }

  get subtotal(): number {
    return this.seatsTotal + this.candyTotal;
  }
  
  get discountAmount(): number {
    return Math.round(this.subtotal * this.discountRate());
  }

  get finalTotal(): number {
    return Math.max(0, this.subtotal - this.discountAmount);
  }

  get isAgeCheckRequired(): boolean {
    const age = this.movie()?.ageRating;
    return age ? age > 0 : false;
  }

  getSeatPrice(seat: Seat): number {
    return Math.round(this.seatsService.basePrice() * seat.priceModifier);
  }

  async ngOnInit(): Promise<void> {
    const showtimeId = this.route.snapshot.queryParams['showtimeId'] || this.seatsService.showtimeId();
    if (showtimeId) {
      const st = await this.showtimesService.getShowtimeById(showtimeId);
      if (st) {
        this.showtime.set(st);
        const mov = await this.moviesService.getMovieById(st.movieId);
        if (mov) this.movie.set(mov);
      }
    }

    // Auto-fill user data if logged in
    const user = this.authService.currentUser();
    if (user) {
      this.customerName.set(`${user.firstName} ${user.lastName}`);
      this.customerEmail.set(user.email);
    }
  }

  applyCoupon(): void {
    const code = this.couponCode().trim().toUpperCase();
    if (code === 'BIENVENIDO20') {
      this.appliedCoupon.set(code);
      this.discountRate.set(0.20); // 20% OFF (RN-04)
      this.errorMessage.set(null);
    } else {
      this.errorMessage.set('CÓDIGO DE CUPÓN INVÁLIDO O EXPIRADO.');
    }
  }

  removeCoupon(): void {
    this.appliedCoupon.set(null);
    this.discountRate.set(0);
    this.couponCode.set('');
  }

  async processCheckout(): Promise<void> {
    this.errorMessage.set(null);

    // Validation
    if (!this.customerName().trim() || !this.customerEmail().trim()) {
      this.errorMessage.set('POR FAVOR COMPLETA NOMBRE Y EMAIL DE CONTACTO.');
      return;
    }

    if (this.isAgeCheckRequired && !this.customerDni().trim()) {
      this.errorMessage.set(`RN-01: PELÍCULA CLASIFICADA (+${this.movie()?.ageRating}). ES OBLIGATORIO INGRESAR DNI.`);
      return;
    }

    if (!this.authService.isAuthenticated()) {
      // Si es invitado y tiene seleccionada billetera, cambiar automáticamente a tarjeta
      if (this.paymentMethod() === 'wallet') {
        this.paymentMethod.set('card');
      }
    }

    if (this.paymentMethod() === 'wallet') {
      const user = this.authService.currentUser();
      if (!user) {
        this.errorMessage.set('LOS CLIENTES INVITADOS NO PUEDEN USAR BILLETERA VIRTUAL. SELECCIONÁ PAGO CON TARJETA DE CRÉDITO/DÉBITO.');
        return;
      }

      if ((user.walletBalance || 0) < this.finalTotal) {
        this.errorMessage.set(`SALDO INSUFICIENTE EN BILLETERA VIRTUAL ($${user.walletBalance || 0} ARS). NECESITÁS $${this.finalTotal} ARS.`);
        return;
      }
    }

    this.isProcessing.set(true);

    try {
      // Si el pago es con billetera virtual, descontar del usuario
      const user = this.authService.currentUser();
      if (user && this.paymentMethod() === 'wallet') {
        user.walletBalance = (user.walletBalance || 0) - this.finalTotal;
        // RN-07: Acumular 1 punto por cada $1 gastado
        const pointsEarned = Math.floor(this.finalTotal);
        user.points = (user.points || 0) + pointsEarned;
        this.authService.currentUser.set({ ...user });
      }

      const orderId = 'TKT-' + Math.random().toString(36).substring(2, 9).toUpperCase();
      const formattedSeats = this.seatsService.selectedSeats().map(s => `${s.row}-${s.number}${s.category === 'vip' ? ' (VIP)' : ''}`);
      const candySummary = this.candyService.selectedItems().map(item => ({
        name: item.product.name,
        quantity: item.quantity,
        price: item.product.price
      }));

      const name = this.customerName();
      const dni = this.customerDni().trim();
      const mov = this.movie();
      const st = this.showtime();

      const movieTitle = mov ? mov.title : 'PELÍCULA CINE VIP';
      const roomName = (st && st.roomName) ? st.roomName : 'SALA PRINCIPAL';
      const startTime = st ? st.startTime : new Date().toISOString();

      const orderData: OrderTicket = {
        id: orderId,
        customerName: name,
        customerDni: dni ? dni : undefined,
        movieTitle: movieTitle,
        roomName: roomName,
        startTime: startTime,
        seats: formattedSeats,
        candyItems: candySummary,
        subtotal: this.subtotal,
        discount: this.discountAmount,
        total: this.finalTotal,
        createdAt: new Date().toLocaleDateString('es-AR')
      };

      // Payload unificado para Código QR (RN-09)
      const qrPayload = JSON.stringify({
        ticketId: orderData.id,
        movie: orderData.movieTitle,
        room: orderData.roomName,
        time: orderData.startTime,
        seats: orderData.seats,
        candyCount: orderData.candyItems.length,
        totalPaid: orderData.total
      });

      // Generate QR Code data URL
      const qrUrl = await generateQrCodeUrl(qrPayload);

      orderData.qrCodeUrl = qrUrl;
      this.completedOrder.set(orderData);
      this.checkoutService.setOrder(orderData);

      // Registrar ticket en la lista global de tickets / Supabase
      await this.ticketsService.registerTicket(orderData);

      // Reset selection state
      this.seatsService.clearSelection();
      this.candyService.clearCart();

    } catch (err) {
      console.error('Error procesando checkout:', err);
      this.errorMessage.set('ERROR AL PROCESAR EL PAGO. INTENTA NUEVAMENTE.');
    } finally {
      this.isProcessing.set(false);
    }
  }

  printTicket(): void {
    window.print();
  }
}
