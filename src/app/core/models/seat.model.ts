export type SeatRow = 
  | 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I'
  | 'J' | 'K'
  | 'L' | 'M' | 'N' | 'O' | 'P' | 'Q'
  | 'R' | 'S' | 'T';

export type SeatCategory = 'standard' | 'accessible' | 'vip';
export type SeatStatus = 'disponible' | 'seleccionada' | 'ocupada' | 'restringida';

export interface Seat {
  id: string;
  row: SeatRow;
  number: number;
  columnBlock: 1 | 2 | 3;
  category: SeatCategory;
  status: SeatStatus;
  priceModifier: number;
}
