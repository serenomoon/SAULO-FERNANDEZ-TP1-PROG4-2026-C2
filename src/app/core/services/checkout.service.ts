import { Injectable, signal } from '@angular/core';
import { OrderTicket } from '../models/ticket.model';

@Injectable({
  providedIn: 'root'
})
export class CheckoutService {
  readonly currentOrder = signal<OrderTicket | null>(null);

  setOrder(order: OrderTicket): void {
    this.currentOrder.set(order);
  }

  clearOrder(): void {
    this.currentOrder.set(null);
  }
}
