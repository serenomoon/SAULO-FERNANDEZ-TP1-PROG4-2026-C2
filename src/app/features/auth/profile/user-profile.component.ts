import { Component, inject, signal, WritableSignal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { TicketsService } from '../../../core/services/tickets.service';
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
  private router = inject(Router);

  readonly isTopUpOpen: WritableSignal<boolean> = signal<boolean>(false);
  readonly topUpAmount: WritableSignal<number> = signal<number>(5000);
  readonly notificationMsg: WritableSignal<string | null> = signal<string | null>(null);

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
    return this.ticketsService.tickets().filter(t => 
      t.customerName?.toLowerCase().includes(u.firstName.toLowerCase()) || 
      t.customerName?.toLowerCase().includes(u.email.toLowerCase())
    );
  }

  async logout(): Promise<void> {
    await this.authService.signOut();
  }

  addWalletCredit(amount: number): void {
    const u = this.user;
    if (u) {
      u.walletBalance = (u.walletBalance || 0) + amount;
      this.authService.currentUser.set({ ...u });
      this.notificationMsg.set(`¡RECARGA EXITOSA! SE AÑADIERON $${amount} ARS A TU BILLETERA VIRTUAL.`);
      setTimeout(() => this.notificationMsg.set(null), 3500);
    }
  }

  async cancelTicketAction(ticket: OrderTicket): Promise<void> {
    const u = this.user;
    if (!u) return;

    const res = await this.ticketsService.cancelTicket(ticket.id, u);
    if (res.success) {
      // Reembolsar saldo a la billetera en la sesión activa
      u.walletBalance = (u.walletBalance || 0) + res.refundedAmount;
      this.authService.currentUser.set({ ...u });
      this.notificationMsg.set(res.message);
    } else {
      this.notificationMsg.set(res.message);
    }

    setTimeout(() => this.notificationMsg.set(null), 4000);
  }
}
