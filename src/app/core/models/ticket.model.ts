import { Seat } from './seat.model';
import { SelectedCandyItem } from './candy.model';

export type PaymentMethod = 'credit_card' | 'debit_card' | 'wallet_credit' | 'points' | 'combined';
export type TicketStatus = 'active' | 'used' | 'cancelled';

export interface Coupon {
  id: string;
  code: string;
  discountPercentage: number;
  minAgeRequired?: number;
  isWelcomeCoupon: boolean;
  isAvailable: boolean;
}

export interface Ticket {
  id: string;
  userId?: string;
  userEmail: string;
  showtimeId: string;
  movieTitle: string;
  roomName: string;
  startTime: string;
  seats: Seat[];
  candyItems: SelectedCandyItem[];
  couponCode?: string;
  discountAmount: number;
  walletCreditUsed: number;
  pointsEarned: number;
  totalPaid: number;
  paymentMethod: PaymentMethod;
  qrCode: string;
  isEntryValidated: boolean;
  isCandyValidated: boolean;
  status: TicketStatus;
  createdAt: string;
}
