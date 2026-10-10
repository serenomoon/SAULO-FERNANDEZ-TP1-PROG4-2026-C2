import { Component, inject, signal, WritableSignal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { TicketsService } from '../../../core/services/tickets.service';
import { CandyService } from '../../../core/services/candy.service';
import { OrderTicket } from '../../../core/models/ticket.model';

@Component({
  selector: 'app-user-profile',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './user-profile.component.html',
  styleUrl: './user-profile.component.css'
})
export class UserProfileComponent {
  readonly authService = inject(AuthService);
  readonly ticketsService = inject(TicketsService);
  readonly candyService = inject(CandyService);
  private router = inject(Router);

  readonly isTopUpOpen: WritableSignal<boolean> = signal<boolean>(false);
  readonly topUpAmount: WritableSignal<number> = signal<number>(5000);
  readonly notificationMsg: WritableSignal<string | null> = signal<string | null>(null);
  readonly activeRedemptionTab: WritableSignal<'active' | 'used' | 'refunded'> = signal<'active' | 'used' | 'refunded'>('active');

  get activeRedemptions() {
    return this.authService.redemptions().filter(r => !r.status || r.status === 'active');
  }

  get usedRedemptions() {
    return this.authService.redemptions().filter(r => r.status === 'used');
  }

  get refundedRedemptions() {
    return this.authService.redemptions().filter(r => r.status === 'refunded');
  }

  get currentTabRedemptions() {
    const tab = this.activeRedemptionTab();
    if (tab === 'active') return this.activeRedemptions;
    if (tab === 'used') return this.usedRedemptions;
    return this.refundedRedemptions;
  }

  get user() {
    return this.authService.currentUser();
  }

  get userRoleLabel(): string {
    const role = this.user?.role;
    if (role === 'admin') return 'ADMINISTRADOR DEL SISTEMA';
    if (role === 'empleado') return 'EMPLEADO / OPERADOR';
    return 'CLIENTE VIP';
  }

  get clientTickets(): OrderTicket[] {
    const u = this.user;
    if (!u) return [];
    const email = u.email?.trim().toLowerCase();
    const firstName = u.firstName?.trim().toLowerCase();
    const lastName = u.lastName?.trim().toLowerCase();
    return this.ticketsService.tickets().filter(t => {
      if (t.id && t.id.toUpperCase().startsWith('VOUCHER-REWARD-')) return false;
      const c = (t.customerName || '').toLowerCase();
      return Boolean((email && c.includes(email)) ||
                     (firstName && firstName.length > 1 && c.includes(firstName)) ||
                     (lastName && lastName.length > 1 && c.includes(lastName)));
    });
  }

  isTicketExpired(t: OrderTicket): boolean {
    if (t.isEntryValidated || t.status === 'used' || t.status === 'cancelled') return false;
    if (!t.startTime) return false;
    const stTime = new Date(t.startTime).getTime();
    if (isNaN(stTime)) return false;
    // si la funcion ya arranco hace 2.5 hs y no la validaron en puerta, ya vencio
    return stTime < (Date.now() - 2.5 * 60 * 60 * 1000);
  }

  get activeTickets(): OrderTicket[] {
    return this.clientTickets.filter(t => 
      t.status !== 'cancelled' && 
      !t.isEntryValidated && 
      t.status !== 'used' && 
      !this.isTicketExpired(t) &&
      !t.movieTitle?.toUpperCase().includes('CANDY BAR')
    ).sort((a, b) => new Date(a.startTime || a.createdAt).getTime() - new Date(b.startTime || b.createdAt).getTime());
  }

  get usedTickets(): OrderTicket[] {
    return this.clientTickets.filter(t => t.isEntryValidated || t.status === 'used');
  }

  get expiredTickets(): OrderTicket[] {
    return this.clientTickets.filter(t => this.isTicketExpired(t));
  }

  get nextActiveTicket(): OrderTicket | null {
    const active = this.activeTickets;
    return active.length > 0 ? active[0] : null;
  }

  get latestTicket(): OrderTicket | null {
    return this.nextActiveTicket || (this.clientTickets.length > 0 ? this.clientTickets[0] : null);
  }

  async logout(): Promise<void> {
    await this.authService.signOut();
  }

  async addWalletCredit(amount: number): Promise<void> {
    const u = this.user;
    if (u) {
      const newBalance = (u.walletBalance || 0) + amount;
      await this.authService.updateWalletAndPoints(u.id, newBalance);
      this.notificationMsg.set(`¡RECARGA EXITOSA! SE AÑADIERON $${amount} ARS A TU BILLETERA VIRTUAL EN SUPABASE DB.`);
      setTimeout(() => this.notificationMsg.set(null), 3500);
    }
  }

  get availableRewards() {
    const candyRewards = this.candyService.products().map(p => ({
      name: p.name,
      pointsCost: p.pointsCost || 300,
      icon: p.category === 'combos' ? 'fa-box-open' : (p.category === 'bebidas' ? 'fa-glass-cheers' : (p.category === 'pochoclos' ? 'fa-box' : 'fa-cookie-bite'))
    }));

    // agregamos recompensas de entradas VIP
    const ticketRewards = [
      { name: 'Entrada General 2D / 3D', pointsCost: 600, icon: 'fa-ticket-alt' },
      { name: 'Entrada VIP Experience 4D', pointsCost: 950, icon: 'fa-crown' }
    ];

    return candyRewards.length > 0 ? [...candyRewards, ...ticketRewards] : [
      { name: 'Combo VIP Pochoclos + Gaseosa 1L', pointsCost: 500, icon: 'fa-box-open' },
      { name: 'Nacho Dip Supreme Combo', pointsCost: 450, icon: 'fa-utensils' },
      { name: 'Entrada General 2D / 3D', pointsCost: 600, icon: 'fa-ticket-alt' },
      { name: 'Entrada VIP Experience 4D', pointsCost: 950, icon: 'fa-crown' }
    ];
  }

  async redeemRewardAction(rewardName: string, pointsCost: number): Promise<void> {
    const res = await this.authService.redeemPoints(rewardName, pointsCost);
    this.notificationMsg.set(res.message);
    setTimeout(() => this.notificationMsg.set(null), 4500);
  }

  async refundRedemptionAction(redemptionId: string): Promise<void> {
    const res = await this.authService.refundRedemption(redemptionId);
    this.notificationMsg.set(res.message);
    setTimeout(() => this.notificationMsg.set(null), 4000);
  }

  async cancelTicketAction(ticket: OrderTicket): Promise<void> {
    const u = this.user;
    if (!u) return;

    const res = await this.ticketsService.cancelTicket(ticket.id, u);
    if (res.success) {
      // devuelve la plata a la billetera en supabase
      const newBalance = (u.walletBalance || 0) + res.refundedAmount;
      await this.authService.updateWalletAndPoints(u.id, newBalance);
      this.notificationMsg.set(res.message);
    } else {
      this.notificationMsg.set(res.message);
    }

    setTimeout(() => this.notificationMsg.set(null), 4000);
  }
}
