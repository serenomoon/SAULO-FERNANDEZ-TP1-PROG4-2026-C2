export interface MovieReview {
  id: string;
  movieId: string;
  movieTitle: string;
  posterUrl: string;
  userId: string;
  userName?: string;
  userEmail: string;
  rating: number; // 1 a 5 estrellas
  comment: string;
  createdAt: string;
}
