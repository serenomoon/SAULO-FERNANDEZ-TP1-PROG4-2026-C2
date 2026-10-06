export interface OrderTicket {
  id: string;
  customerName: string;
  customerDni?: string;
  movieTitle: string;
  roomName: string;
  startTime: string;
  seats: string[];
  candyItems: { name: string; quantity: number; price: number }[];
  subtotal: number;
  discount: number;
  total: number;
  qrCodeUrl?: string;
  createdAt: string;
  isEntryValidated?: boolean;
  isCandyValidated?: boolean;
  validatedAt?: string;
  validatedBy?: string;
  status?: 'active' | 'used' | 'cancelled';
}

