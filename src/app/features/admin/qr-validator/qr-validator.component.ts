import { Component, inject, signal, WritableSignal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TicketsService } from '../../../core/services/tickets.service';
import { AuthService } from '../../../core/services/auth.service';
import { OrderTicket } from '../../../core/models/ticket.model';

@Component({
  selector: 'app-qr-validator',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './qr-validator.component.html',
  styleUrl: './qr-validator.component.css'
})
export class QrValidatorComponent {
  readonly ticketsService = inject(TicketsService);
  readonly authService = inject(AuthService);

  readonly searchInput: WritableSignal<string> = signal<string>('TKT-VIP-8891');
  readonly isSearching: WritableSignal<boolean> = signal<boolean>(false);
  readonly isScanningSim: WritableSignal<boolean> = signal<boolean>(false);
  readonly foundTicket: WritableSignal<OrderTicket | null> = signal<OrderTicket | null>(null);
  readonly validationResultMsg: WritableSignal<{ success: boolean; text: string } | null> = signal<{ success: boolean; text: string } | null>(null);

  get currentOperatorEmail(): string {
    return this.authService.currentUser()?.email || 'operador@weyland-yutani.com';
  }

  async searchTicket(): Promise<void> {
    const code = this.searchInput().trim();
    if (!code) return;

    this.isSearching.set(true);
    this.validationResultMsg.set(null);

    const ticket = await this.ticketsService.findTicketByQrOrId(code);
    this.foundTicket.set(ticket);
    this.isSearching.set(false);

    if (!ticket) {
      this.validationResultMsg.set({
        success: false,
        text: `NO SE ENCONTRÓ NINGÚN TICKET CON EL CÓDIGO O ID "${code}".`
      });
    }
  }

  simulateScanner(): void {
    this.isScanningSim.set(true);
    this.validationResultMsg.set(null);
    this.foundTicket.set(null);

    setTimeout(async () => {
      this.isScanningSim.set(false);
      // Auto-selecciona ticket demo para prueba
      this.searchInput.set('TKT-VIP-8891');
      await this.searchTicket();
    }, 1500);
  }

  selectQuickTicket(ticketId: string): void {
    this.searchInput.set(ticketId);
    this.searchTicket();
  }

  async validateEntry(): Promise<void> {
    const t = this.foundTicket();
    if (!t) return;

    const res = await this.ticketsService.validateEntry(t.id, this.currentOperatorEmail);
    this.validationResultMsg.set({
      success: res.success,
      text: res.message
    });

    if (res.ticket) {
      this.foundTicket.set({ ...res.ticket });
    }
  }

  async validateCandy(): Promise<void> {
    const t = this.foundTicket();
    if (!t) return;

    const res = await this.ticketsService.validateCandy(t.id, this.currentOperatorEmail);
    this.validationResultMsg.set({
      success: res.success,
      text: res.message
    });

    if (res.ticket) {
      this.foundTicket.set({ ...res.ticket });
    }
  }
}
