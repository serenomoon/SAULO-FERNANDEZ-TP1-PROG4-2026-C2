import { Seat } from '../models/seat.model';

export interface ContiguousValidationResult {
  isValid: boolean;
  errorMessage?: string;
}

/**
 * Validador del Dominio (RF-21 / RN-05)
 * Comprueba que las butacas seleccionadas por el cliente sean contiguas (consecutivas)
 * dentro de cada fila, evitando selecciones desconectadas o huecos.
 */
export function validateContiguousSeats(selectedSeats: Seat[]): ContiguousValidationResult {
  if (!selectedSeats || selectedSeats.length <= 1) {
    return { isValid: true };
  }

  // Agrupar las butacas por fila
  const seatsByRow: Record<string, Seat[]> = {};
  for (const seat of selectedSeats) {
    if (!seatsByRow[seat.row]) {
      seatsByRow[seat.row] = [];
    }
    seatsByRow[seat.row].push(seat);
  }

  // Verificar contigüidad en cada fila con 2 o más butacas seleccionadas
  for (const [row, seatsInRow] of Object.entries(seatsByRow)) {
    if (seatsInRow.length > 1) {
      // Ordenar por número de asiento ascendente
      const sortedNumbers = seatsInRow.map(s => s.number).sort((a, b) => a - b);

      for (let i = 0; i < sortedNumbers.length - 1; i++) {
        const diff = sortedNumbers[i + 1] - sortedNumbers[i];
        if (diff !== 1) {
          return {
            isValid: false,
            errorMessage: `RN-05: REGLA DE BUTACAS CONTIGUAS - Las entradas seleccionadas en la Fila ${row} (asientos ${sortedNumbers.join(', ')}) no son consecutivas. Por favor selecciona butacas contiguas sin dejar asientos libres entre ellas.`
          };
        }
      }
    }
  }

  return { isValid: true };
}
