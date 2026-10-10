import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, ActivatedRoute } from '@angular/router';
import { CandyService } from '../../../core/services/candy.service';
import { SeatsService } from '../../../core/services/seats.service';
import { CandyProduct } from '../../../core/models/candy.model';

@Component({
  selector: 'app-candy-bar-catalog',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './candy-bar-catalog.component.html',
  styleUrl: './candy-bar-catalog.component.css'
})
export class CandyBarCatalogComponent {
  readonly candyService = inject(CandyService);
  readonly seatsService = inject(SeatsService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  readonly fallbackImage = 'https://images.unsplash.com/photo-1585647347384-2593bc35786b?w=600&auto=format&fit=crop';

  readonly showChoiceModal = signal<boolean>(false);
  readonly notificationMsg = signal<string | null>(null);

  setCategory(category: string): void {
    this.candyService.selectedCategory.set(category);
  }

  increase(product: CandyProduct): void {
    this.candyService.increase(product);
  }

  decrease(product: CandyProduct): void {
    this.candyService.decrease(product);
  }

  getQuantity(productId: string): number {
    return this.candyService.getItemQuantity(productId);
  }

  proceedToCheckout(): void {
    const hasCandy = this.candyService.selectedItems().length > 0;
    const hasSeats = this.seatsService.selectedSeats().length > 0;
    const showtimeId = this.route.snapshot.queryParams['showtimeId'] || this.seatsService.showtimeId();

    if (!hasCandy && !hasSeats) {
      this.notificationMsg.set('POR FAVOR SELECCIONÁ AL MENOS UN PRODUCTO DE CANDY BAR O UNA FUNCIÓN EN CARTELERA.');
      setTimeout(() => this.notificationMsg.set(null), 3500);
      return;
    }

    // si tiene golosinas pero no eligio funcion ni entradas
    if (hasCandy && !hasSeats && !showtimeId) {
      this.showChoiceModal.set(true);
      return;
    }

    this.router.navigate(['/checkout'], { queryParams: { showtimeId: showtimeId || null } });
  }

  buyStandaloneCandy(): void {
    this.showChoiceModal.set(false);
    this.router.navigate(['/checkout']);
  }

  associateWithMovie(): void {
    this.showChoiceModal.set(false);
    this.router.navigate(['/movies']);
  }

  onImageError(event: Event): void {
    const img = event.target as HTMLImageElement;
    if (img && img.src !== this.fallbackImage) {
      img.src = this.fallbackImage;
    }
  }
}
