import { Routes } from '@angular/router';
import { adminGuard, authGuard, loginGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'movies',
    pathMatch: 'full'
  },
  {
    path: 'movies',
    loadComponent: () => import('./features/movies/movie-list/movie-list.component').then(m => m.MovieListComponent)
  },
  {
    path: 'movies/:id',
    loadComponent: () => import('./features/movies/movie-detail/movie-detail.component').then(m => m.MovieDetailComponent)
  },
  {
    path: 'seats/:showtimeId',
    loadComponent: () => import('./features/seats/seat-selection/seat-selection.component').then(m => m.SeatSelectionComponent)
  },
  {
    path: 'candy-bar',
    loadComponent: () => import('./features/candy-bar/candy-bar-catalog/candy-bar-catalog.component').then(m => m.CandyBarCatalogComponent)
  },
  {
    path: 'checkout',
    loadComponent: () => import('./features/checkout/checkout.component').then(m => m.CheckoutComponent)
  },
  {
    path: 'auth/login',
    canActivate: [loginGuard],
    loadComponent: () => import('./features/auth/login/login.component').then(m => m.LoginComponent)
  },
  {
    path: 'auth/register',
    canActivate: [loginGuard],
    loadComponent: () => import('./features/auth/register/register.component').then(m => m.RegisterComponent)
  },
  {
    path: 'auth/reset-password',
    loadComponent: () => import('./features/auth/reset-password/reset-password.component').then(m => m.ResetPasswordComponent)
  },
  {
    path: 'auth/callback',
    loadComponent: () => import('./features/auth/callback/auth-callback.component').then(m => m.AuthCallbackComponent)
  },
  {
    path: 'profile',
    canActivate: [authGuard],
    loadComponent: () => import('./features/auth/profile/user-profile.component').then(m => m.UserProfileComponent)
  },
  {
    path: 'my-movies',
    canActivate: [authGuard],
    loadComponent: () => import('./features/my-movies/my-movies.component').then(m => m.MyMoviesComponent)
  },
  {
    path: 'admin',
    canActivate: [adminGuard],
    loadComponent: () => import('./features/admin/admin-dashboard/admin-dashboard.component').then(m => m.AdminDashboardComponent)
  }
];
