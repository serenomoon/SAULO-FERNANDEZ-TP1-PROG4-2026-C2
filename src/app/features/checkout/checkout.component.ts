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

  // inputs del formulario
  readonly customerName: WritableSignal<string> = signal<string>('');
  readonly customerEmail: WritableSignal<string> = signal<string>('');
  readonly customerDni: WritableSignal<string> = signal<string>('');
  readonly couponCode: WritableSignal<string> = signal<string>('');
  readonly appliedCoupon: WritableSignal<string | null> = signal<string | null>(null);
  readonly discountRate: WritableSignal<number> = signal<number>(0);
  readonly fixedDiscountAmount: WritableSignal<number> = signal<number>(0);

  readonly paymentMethod: WritableSignal<'wallet' | 'card' | 'points'> = signal<'wallet' | 'card' | 'points'>('wallet');
  readonly isProcessing: WritableSignal<boolean> = signal<boolean>(false);
  readonly errorMessage: WritableSignal<string | null> = signal<string | null>(null);

  // orden completada
  readonly completedOrder: WritableSignal<OrderTicket | null> = signal<OrderTicket | null>(null);
  readonly qrDataUrl: WritableSignal<string | null> = signal<string | null>(null);

  // getters de totales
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
    if (this.fixedDiscountAmount() > 0) {
      return Math.min(this.subtotal, this.fixedDiscountAmount());
    }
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
    const ticketIdParam = this.route.snapshot.queryParams['ticketId'];
    if (ticketIdParam) {
      const foundTicket = await this.ticketsService.findTicketByQrOrId(ticketIdParam);
      if (foundTicket) {
        if (!foundTicket.qrCodeUrl) {
          const qrPayload = JSON.stringify({
            ticketId: foundTicket.id,
            movie: foundTicket.movieTitle,
            room: foundTicket.roomName,
            time: foundTicket.startTime,
            seats: foundTicket.seats,
            candyCount: foundTicket.candyItems.length,
            totalPaid: foundTicket.total
          });
          foundTicket.qrCodeUrl = await generateQrCodeUrl(qrPayload);
        }
        this.completedOrder.set(foundTicket);
        return;
      }
    }

    const hasSeats = this.seatsService.selectedSeats().length > 0;
    const hasCandy = this.candyService.selectedItems().length > 0;
    const showtimeId = this.route.snapshot.queryParams['showtimeId'] || this.seatsService.showtimeId();

    // si el usuario esta haciendo una compra nueva, resetea la orden anterior
    if (hasSeats || hasCandy || showtimeId) {
      this.completedOrder.set(null);
      this.checkoutService.clearOrder();
    } else {
      // si entra sin nada seleccionado, se fija si hay una orden previa
      const previousOrder = this.checkoutService.currentOrder();
      if (previousOrder) {
        this.completedOrder.set(previousOrder);
        return;
      }
    }

    if (showtimeId) {
      const st = await this.showtimesService.getShowtimeById(showtimeId);
      if (st) {
        this.showtime.set(st);
        const mov = await this.moviesService.getMovieById(st.movieId);
        if (mov) this.movie.set(mov);
      }
    }

    // autocompleta los datos si inicio sesion
    const user = this.authService.currentUser();
    if (user) {
      this.customerName.set(`${user.firstName} ${user.lastName}`);
      this.customerEmail.set(user.email);

      // si no hay nada en el carrito, muestra el ultimo ticket
      if (!this.seatsService.selectedSeats().length && !this.candyService.selectedItems().length && !showtimeId) {
        const userTickets = this.ticketsService.tickets().filter(t => {
          const cName = (t.customerName || '').toLowerCase();
          return Boolean((user.email && cName.includes(user.email.toLowerCase())) ||
                         (user.firstName && user.firstName.length > 1 && cName.includes(user.firstName.toLowerCase())));
        });

        if (userTickets.length > 0) {
          const latest = userTickets[0];
          if (!latest.qrCodeUrl) {
            const qrPayload = JSON.stringify({
              ticketId: latest.id,
              movie: latest.movieTitle,
              room: latest.roomName,
              time: latest.startTime,
              seats: latest.seats,
              candyCount: latest.candyItems.length,
              totalPaid: latest.total
            });
            latest.qrCodeUrl = await generateQrCodeUrl(qrPayload);
          }
          this.completedOrder.set(latest);
        }
      }
    }
  }

  readonly appliedVoucherId: WritableSignal<string | null> = signal<string | null>(null);
  readonly appliedVouchersMap = signal<Map<string, { id: string; name: string; discount: number; type: 'entry' | 'candy' }>>(new Map());

  get allActiveUserRedemptions(): { id: string; name: string; type: 'entry' | 'candy' }[] {
    const user = this.authService.currentUser();
    if (!user) return [];

    const redemptions = this.authService.redemptions();

    return redemptions
      .filter(r => !r.status || r.status === 'active')
      .map(r => {
        const name = r.rewardName;
        const nameLower = name.toLowerCase();
        const isCandy = nameLower.includes('gaseosa') || nameLower.includes('pochoclos') || nameLower.includes('nacho') || nameLower.includes('combo') || nameLower.includes('dip') || nameLower.includes('fideos') || nameLower.includes('candy');
        return {
          id: r.id,
          name,
          type: isCandy ? ('candy' as const) : ('entry' as const)
        };
      });
  }

  get activeEntryVouchers() {
    return this.allActiveUserRedemptions.filter(v => v.type === 'entry');
  }

  get activeCandyVouchers() {
    return this.allActiveUserRedemptions.filter(v => v.type === 'candy');
  }

  isVoucherApplied(voucherId: string): boolean {
    return this.appliedVouchersMap().has(voucherId);
  }

  toggleVoucher(voucher: { id: string; name: string; type: 'entry' | 'candy' }): void {
    const currentMap = new Map(this.appliedVouchersMap());

    if (currentMap.has(voucher.id)) {
      currentMap.delete(voucher.id);
      this.appliedVouchersMap.set(currentMap);
      this.recalculateDiscounts();
      return;
    }

    const calculated = this.calculateDiscountForNewVoucher(voucher, currentMap);
    if (calculated <= 0) {
      this.errorMessage.set(`NO HAY PRODUCTOS EN TU CARRITO QUE CORRESPONDAN AL VOUCHER "${voucher.name.toUpperCase()}". AGREGÁ EL PRODUCTO AL CARRITO DE CANDY BAR PARA APLICAR EL DESCUENTO.`);
      return;
    }

    currentMap.set(voucher.id, {
      id: voucher.id,
      name: voucher.name,
      discount: calculated,
      type: voucher.type
    });

    this.appliedVouchersMap.set(currentMap);
    this.errorMessage.set(null);
    this.recalculateDiscounts();
  }

  private calculateDiscountForNewVoucher(
    voucher: { id: string; name: string; type: 'entry' | 'candy' }, 
    existingMap: Map<string, { id: string; name: string; discount: number; type: 'entry' | 'candy' }>
  ): number {
    const nameUpper = voucher.name.toUpperCase();
    if (voucher.type === 'candy') {
      const selectedCandy = this.candyService.selectedItems();
      if (selectedCandy.length === 0) return 0;

      const candyAppliedCount = Array.from(existingMap.values()).filter(v => v.type === 'candy').length;
      const totalCandyQuantity = selectedCandy.reduce((acc, item) => acc + item.quantity, 0);

      if (candyAppliedCount >= totalCandyQuantity) {
        return 0;
      }

      // 1. Coincidencia directa por título
      const directMatch = selectedCandy.find(item => {
        const pNameUpper = item.product.name.toUpperCase();
        return pNameUpper.includes(nameUpper) || nameUpper.includes(pNameUpper);
      });

      if (directMatch) {
        return directMatch.product.price;
      }

      // 2. Coincidencia por palabras clave si no hay coincidencia directa de título
      const keyWords = ['GASEOSA', 'POCHOCLOS', 'NACHO', 'CERVEZA', 'CHOCOLATE', 'GOMITAS', 'FIDEOS', 'DIP'];
      const keywordMatches = selectedCandy.filter(item => {
        const pNameUpper = item.product.name.toUpperCase();
        const matchingKeywords = keyWords.filter(kw => nameUpper.includes(kw) && pNameUpper.includes(kw));
        return matchingKeywords.length > 0;
      });

      if (keywordMatches.length > 0) {
        return Math.max(...keywordMatches.map(i => i.product.price));
      }

      return 0;
    } else {
      const seats = this.seatsService.selectedSeats();
      const seatCount = seats.length;
      const entryAppliedCount = Array.from(existingMap.values()).filter(v => v.type === 'entry').length;

      if (seatCount > 0 && entryAppliedCount >= seatCount) {
        return 0;
      }

      const is4dVoucher = nameUpper.includes('4D');
      const currentFormat = (this.showtime()?.format || '2D').toUpperCase();

      if (is4dVoucher && !currentFormat.includes('4D')) {
        return 0;
      }

      const seatPrices = seats.map(s => this.getSeatPrice(s));
      if (is4dVoucher) {
        return seatPrices.length > 0 ? Math.max(...seatPrices) : (this.showtime()?.baseTicketPrice ? Math.round(this.showtime()!.baseTicketPrice * 1.3) : 9360);
      } else {
        const standardSeatPrices = seats.filter(s => s.category !== 'vip').map(s => this.getSeatPrice(s));
        if (standardSeatPrices.length > 0) return standardSeatPrices[0];
        if (seatPrices.length > 0) return this.seatsService.basePrice() || 6000;
        return this.showtime()?.baseTicketPrice || 6000;
      }
    }
  }

  private recalculateDiscounts(): void {
    const map = this.appliedVouchersMap();
    let total = 0;
    map.forEach(v => total += v.discount);

    if (map.size === 0) {
      if (this.couponCode() === 'BIENVENIDO20') {
        this.discountRate.set(0.20);
        this.fixedDiscountAmount.set(0);
      } else {
        this.appliedCoupon.set(null);
        this.fixedDiscountAmount.set(0);
        this.discountRate.set(0);
      }
      return;
    }

    this.discountRate.set(0);
    this.fixedDiscountAmount.set(total);
    const count = map.size;
    this.appliedCoupon.set(`${count} VOUCHER${count > 1 ? 'S' : ''} DE PUNTOS APLICADO${count > 1 ? 'S' : ''}`);
  }

  applyVoucherCode(voucherId: string): void {
    const target = this.allActiveUserRedemptions.find(v => v.id === voucherId || v.id.toUpperCase() === voucherId.toUpperCase());
    if (target) {
      this.toggleVoucher(target);
      return;
    }
=======
    const inMemory = this.authService.redemptions()
      .filter(r => {
        const name = r.rewardName.toLowerCase();
        const isEntry = name.includes('entrada') || name.includes('2d') || name.includes('3d') || name.includes('4d') || name.includes('ticket');
        const isCandy = name.includes('gaseosa') || name.includes('pochoclos') || name.includes('nacho') || name.includes('combo') || name.includes('dip') || name.includes('fideos');
        const isActive = !r.status || r.status === 'active';
        return isEntry && !isCandy && isActive;
      })
      .map(r => ({ id: r.id, name: r.rewardName }));

    const fromTickets = this.ticketsService.tickets()
      .filter(t => {
        const isOwner = userEmail ? (t.customerName && t.customerName.toLowerCase().includes(userEmail)) : true;
        const title = (t.movieTitle || '').toLowerCase();
        const isVoucher = (t.id && t.id.toUpperCase().startsWith('VOUCHER')) || title.includes('recompensa') || title.includes('entrada');
        const isEntry = title.includes('entrada') || title.includes('2d') || title.includes('3d') || title.includes('4d') || title.includes('ticket');
        const isCandy = title.includes('gaseosa') || title.includes('pochoclos') || title.includes('nacho') || title.includes('combo') || title.includes('dip') || title.includes('fideos');
        const isUnused = t.status !== 'cancelled' && t.status !== 'used' && !t.isEntryValidated;
        return isOwner && isVoucher && isEntry && !isCandy && isUnused;
      })
      .map(t => ({ id: t.id, name: t.movieTitle.replace(/^RECOMPENSA CANJEADA:\s*/i, '') }));

    const combined = [...inMemory, ...fromTickets];
    const uniqueMap = new Map<string, { id: string; name: string }>();
    combined.forEach(item => uniqueMap.set(item.id, item));

    return Array.from(uniqueMap.values());
  }

  get activeCandyVouchers(): { id: string; name: string }[] {
    const user = this.authService.currentUser();
    const userEmail = user?.email?.toLowerCase().trim();

    const inMemory = this.authService.redemptions()
      .filter(r => {
        const name = r.rewardName.toLowerCase();
        const isCandy = name.includes('gaseosa') || name.includes('pochoclos') || name.includes('nacho') || name.includes('combo') || name.includes('dip') || name.includes('fideos') || name.includes('candy');
        const isActive = !r.status || r.status === 'active';
        return isCandy && isActive;
      })
      .map(r => ({ id: r.id, name: r.rewardName }));

    const fromTickets = this.ticketsService.tickets()
      .filter(t => {
        const isOwner = userEmail ? (t.customerName && t.customerName.toLowerCase().includes(userEmail)) : true;
        const title = (t.movieTitle || '').toLowerCase();
        const isCandy = title.includes('gaseosa') || title.includes('pochoclos') || title.includes('nacho') || title.includes('combo') || title.includes('dip') || title.includes('fideos') || title.includes('candy');
        const isUnused = t.status !== 'cancelled' && t.status !== 'used' && !t.isCandyValidated;
        return isOwner && isCandy && isUnused;
      })
      .map(t => ({ id: t.id, name: t.movieTitle.replace(/^RECOMPENSA CANJEADA:\s*/i, '') }));

    const combined = [...inMemory, ...fromTickets];
    const uniqueMap = new Map<string, { id: string; name: string }>();
    combined.forEach(item => uniqueMap.set(item.id, item));

    return Array.from(uniqueMap.values());
  }

  applyVoucherCode(voucherId: string): void {
    const allVouchers = [...this.activeEntryVouchers, ...this.activeCandyVouchers];
    const target = allVouchers.find(v => v.id === voucherId || v.id.toUpperCase() === voucherId.toUpperCase());

    if (target) {
      this.appliedVoucherId.set(target.id);
      this.couponCode.set(target.id);
      this.applySpecificVoucher(target.id, target.name);
      return;
    }

>>>>>>> 9676d71a483f8bb47ce66d53d878de593111b8ef
    this.couponCode.set(voucherId);
    this.applyCoupon();
  }

  private applySpecificVoucher(voucherId: string, voucherName: string): void {
    const nameUpper = voucherName.toUpperCase();
    const isCandy = nameUpper.includes('GASEOSA') || nameUpper.includes('POCHOCLOS') || nameUpper.includes('NACHO') || nameUpper.includes('COMBO') || nameUpper.includes('DIP') || nameUpper.includes('FIDEOS');

    if (isCandy) {
      const selectedCandy = this.candyService.selectedItems();
      if (selectedCandy.length === 0) {
        this.errorMessage.set(`AGREGÁ EL PRODUCTO "${voucherName}" O CUALQUIER ITEM DE CANDY BAR AL CARRITO PARA APLICAR TU DESCUENTO.`);
        return;
      }

      const matchingItem = selectedCandy.find(item => 
        item.product.name.toUpperCase().includes(nameUpper) || nameUpper.includes(item.product.name.toUpperCase())
      );

      const discountItemPrice = matchingItem ? matchingItem.product.price : Math.max(...selectedCandy.map(i => i.product.price));

      this.appliedCoupon.set(`VOUCHER CANDY: ${voucherName} (100% OFF)`);
      this.discountRate.set(0);
      this.fixedDiscountAmount.set(discountItemPrice);
      this.errorMessage.set(null);
      return;
    }

    const is4dVoucher = nameUpper.includes('4D');
    const currentFormat = (this.showtime()?.format || '2D').toUpperCase();

    if (is4dVoucher && !currentFormat.includes('4D')) {
      this.errorMessage.set('ESTE VOUCHER DE PUNTOS ES VÁLIDO ÚNICAMENTE PARA FUNCIONES EN FORMATO 4D.');
      return;
    }

    const seats = this.seatsService.selectedSeats();
    const seatPrices = seats.map(s => this.getSeatPrice(s));

    let discountAmount = 0;
    if (is4dVoucher) {
      discountAmount = seatPrices.length > 0 
        ? Math.max(...seatPrices) 
        : (this.showtime()?.baseTicketPrice ? Math.round(this.showtime()!.baseTicketPrice * 1.3) : 9360);
    } else {
      const standardSeatPrices = seats.filter(s => s.category !== 'vip').map(s => this.getSeatPrice(s));
      if (standardSeatPrices.length > 0) {
        discountAmount = standardSeatPrices[0];
      } else if (seatPrices.length > 0) {
        discountAmount = this.seatsService.basePrice() || 6000;
      } else {
        discountAmount = this.showtime()?.baseTicketPrice || 6000;
      }
    }

    const label = is4dVoucher ? `VOUCHER: ${voucherName} (1 ENTRADA VIP 4D 100% OFF)` : `VOUCHER: ${voucherName} (1 ENTRADA GENERAL 2D/3D 100% OFF)`;
    this.appliedCoupon.set(label);
    this.discountRate.set(0);
    this.fixedDiscountAmount.set(discountAmount);
    this.errorMessage.set(null);
  }

  applyCoupon(): void {
    const code = this.couponCode().trim().toUpperCase();
    if (!code) return;

    if (code === 'BIENVENIDO20') {
      this.appliedCoupon.set(code);
      this.appliedVoucherId.set(null);
      this.discountRate.set(0.20);
      this.fixedDiscountAmount.set(0);
      this.errorMessage.set(null);
      return;
    }

    this.applyVoucherCode(code);
  }

  removeCoupon(): void {
    this.appliedVouchersMap.set(new Map());
    this.appliedCoupon.set(null);
    this.appliedVoucherId.set(null);
    this.discountRate.set(0);
    this.fixedDiscountAmount.set(0);
    this.couponCode.set('');
  }

  async processCheckout(): Promise<void> {
    this.errorMessage.set(null);

    // validaciones
    if (!this.customerName().trim() || !this.customerEmail().trim()) {
      this.errorMessage.set('POR FAVOR COMPLETA NOMBRE Y EMAIL DE CONTACTO.');
      return;
    }

    if (this.isAgeCheckRequired && !this.customerDni().trim()) {
      this.errorMessage.set(`RN-01: PELÍCULA CLASIFICADA (+${this.movie()?.ageRating}). ES OBLIGATORIO INGRESAR DNI.`);
      return;
    }

    if (!this.authService.isAuthenticated()) {
      // si es invitado y tenia billetera, pasa a tarjeta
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

    if (this.paymentMethod() === 'points') {
      const user = this.authService.currentUser();
      if (!user) {
        this.errorMessage.set('LOS CLIENTES INVITADOS NO PUEDEN CANJEAR PUNTOS. INICIÁ SESIÓN O SELECCIONÁ OTRO MÉTODO DE PAGO.');
        return;
      }

      const pointsNeeded = Math.floor(this.finalTotal);
      if ((user.points || 0) < pointsNeeded) {
        this.errorMessage.set(`PUNTOS INSUFICIENTES. DISPONÉS DE ${user.points || 0} PTS Y NECESITÁS ${pointsNeeded} PTS PARA CUBRIR ESTA COMPRA.`);
        return;
      }
    }

    this.isProcessing.set(true);

    try {
      // actualiza el saldo o puntos en supabase
      const user = this.authService.currentUser();
      if (user) {
        if (this.paymentMethod() === 'wallet') {
          const newBalance = (user.walletBalance || 0) - this.finalTotal;
          // suma 1 punto por cada $1
          const pointsEarned = Math.floor(this.finalTotal);
          const newPoints = (user.points || 0) + pointsEarned;
          await this.authService.updateWalletAndPoints(user.id, newBalance, newPoints);
        } else if (this.paymentMethod() === 'points') {
          const pointsUsed = Math.floor(this.finalTotal);
          const newPoints = Math.max(0, (user.points || 0) - pointsUsed);
          await this.authService.updateWalletAndPoints(user.id, user.walletBalance || 0, newPoints);
        } else if (this.paymentMethod() === 'card') {
          // pago con tarjeta: suma puntos vip
          const pointsEarned = Math.floor(this.finalTotal);
          const newPoints = (user.points || 0) + pointsEarned;
          await this.authService.updateWalletAndPoints(user.id, user.walletBalance || 0, newPoints);
        }
      }

      const orderId = 'TKT-' + Math.random().toString(36).substring(2, 9).toUpperCase();
      const formattedSeats = this.seatsService.selectedSeats().map(s => `${s.row}-${s.number}${s.category === 'vip' ? ' (VIP)' : ''}`);
      const candySummary = this.candyService.selectedItems().map(item => ({
        name: item.product.name,
        quantity: item.quantity,
        price: item.product.price
      }));

      let name = this.customerName();
      let dni = this.customerDni().trim();
      let mov = this.movie();
      let st = this.showtime();

      const activeShowtimeId = (st ? st.id : null) || this.route.snapshot.queryParams['showtimeId'] || this.seatsService.showtimeId();

      // RF-22: Validación estricta en DB antes de procesar el pago
      const selectedSeatsList = this.seatsService.selectedSeats();
      if (selectedSeatsList.length > 0 && activeShowtimeId) {
        const takenSeats = await this.seatsService.checkSeatsOccupiedInDb(activeShowtimeId, selectedSeatsList);
        if (takenSeats.length > 0) {
          this.errorMessage.set(`¡REGLA RF-22: LAS BUTACAS [${takenSeats.join(', ')}] FUERON CONFIRMADAS HACE UN MOMENTO POR OTRO CLIENTE! POR FAVOR SELECCIONÁ OTRAS BUTACAS.`);
          this.isProcessing.set(false);
          return;
        }
      }

      if (!st && activeShowtimeId) {
        st = await this.showtimesService.getShowtimeById(activeShowtimeId);
        if (st) this.showtime.set(st);
      }

      if (!mov && st) {
        mov = await this.moviesService.getMovieById(st.movieId);
        if (mov) this.movie.set(mov);
      }

      let movieTitle = mov ? mov.title : '';
      if (!movieTitle && st) {
        const found = await this.moviesService.getMovieById(st.movieId);
        if (found) movieTitle = found.title;
      }

      if (!movieTitle && formattedSeats.length === 0 && candySummary.length > 0) {
        movieTitle = 'CANDY BAR & CONFITERÍA VIP';
      }

      const roomName = (formattedSeats.length === 0 && candySummary.length > 0 && !st) 
        ? 'BAR / RETIRO EN MOSTRADOR' 
        : ((st && st.roomName) ? st.roomName : 'SALA PRINCIPAL');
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
      (orderData as any).showtimeId = st ? st.id : undefined;

      // payload para el qr
      const qrPayload = JSON.stringify({
        ticketId: orderData.id,
        movie: orderData.movieTitle,
        room: orderData.roomName,
        time: orderData.startTime,
        seats: orderData.seats,
        candyCount: orderData.candyItems.length,
        totalPaid: orderData.total
      });

      // genera el qr
      const qrUrl = await generateQrCodeUrl(qrPayload);

      orderData.qrCodeUrl = qrUrl;
      this.completedOrder.set(orderData);
      this.checkoutService.setOrder(orderData);

      // guarda el ticket en supabase
      await this.ticketsService.registerTicket(orderData);

      // RF-20 / RF-22: guarda las butacas ocupadas en la tabla publica seats
      if (activeShowtimeId && selectedSeatsList.length > 0) {
        await this.seatsService.markSeatsAsOccupiedInDb(activeShowtimeId, selectedSeatsList);
      }

      // si se aplicaron vouchers de puntos, los inhabilitamos al confirmar la compra
      const appliedMap = this.appliedVouchersMap();
      if (appliedMap.size > 0) {
        for (const vId of appliedMap.keys()) {
          this.authService.markRedemptionAsUsed(vId);
          try {
            await this.ticketsService.validateEntry(vId, 'CANJEADO_EN_CHECKOUT');
          } catch (e) {
            console.warn('Advertencia al validar voucher en Supabase tickets:', e);
          }
        }
      }
      const singleVId = this.appliedVoucherId() || this.couponCode().trim();
      if (singleVId && !appliedMap.has(singleVId)) {
        this.authService.markRedemptionAsUsed(singleVId);
        try {
          await this.ticketsService.validateEntry(singleVId, 'CANJEADO_EN_CHECKOUT');
        } catch (e) {
          console.warn('Advertencia al validar voucher en Supabase tickets:', e);
        }
      }
      await this.ticketsService.fetchTicketsFromSupabase();

      // limpia la seleccion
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
