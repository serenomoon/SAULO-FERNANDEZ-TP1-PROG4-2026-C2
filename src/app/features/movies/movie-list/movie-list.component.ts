import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MoviesService } from '../../../core/services/movies.service';
import { LoadingSpinnerComponent } from '../../../shared/components/loading-spinner/loading-spinner.component';

@Component({
  selector: 'app-movie-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, LoadingSpinnerComponent],
  templateUrl: './movie-list.component.html',
  styleUrl: './movie-list.component.css'
})
export class MovieListComponent {
  readonly moviesService = inject(MoviesService);
  readonly fallbackImage = 'https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=600&auto=format&fit=crop';

  onSearchChange(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.moviesService.searchTerm.set(value);
  }

  setGenre(genre: string): void {
    this.moviesService.selectedGenre.set(genre);
  }

  setRating(rating: number | 'todos'): void {
    this.moviesService.selectedRating.set(rating);
  }

  onImageError(event: Event): void {
    const img = event.target as HTMLImageElement;
    if (img && img.src !== this.fallbackImage) {
      img.src = this.fallbackImage;
    }
  }
}
