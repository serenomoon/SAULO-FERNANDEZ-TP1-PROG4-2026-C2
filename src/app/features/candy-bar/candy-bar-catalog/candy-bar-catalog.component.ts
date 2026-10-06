import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, Router, ActivatedRoute } from '@angular/router';
import { CandyService } from '../../../core/services/candy.service';
import { SeatsService } from '../../../core/services/seats.service';
import { CandyProduct } from '../../../core/models/candy.model';

@Component({
  selector: 'app-candy-bar-catalog',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './candy-bar-catalog.component.html',
  styleUrl: './candy-bar-catalog.component.css'
})
export class CandyBarCatalogComponent {
  readonly candyService = inject(CandyService);
  readonly seatsService = inject(SeatsService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  readonly fallbackImage = 'https://images.unsplash.com/photo-1585647347384-2593bc35786b?w=600&auto=format&fit=crop';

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
    const showtimeId = this.route.snapshot.queryParams['showtimeId'] || this.seatsService.showtimeId();
    this.router.navigate(['/checkout'], { queryParams: { showtimeId } });
  }

  onImageError(event: Event): void {
    const img = event.target as HTMLImageElement;
    if (img && img.src !== this.fallbackImage) {
      img.src = this.fallbackImage;
    }
  }
}
