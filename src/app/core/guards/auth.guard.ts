import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const adminGuard: CanActivateFn = async () => {
  // En SSR (Node.js backend) permitimos la carga para evitar que el servidor renderice el HTML de login
  if (typeof window === 'undefined') {
    return true;
  }

  const authService = inject(AuthService);
  const router = inject(Router);

  await authService.ensureInitialized();

  if (authService.isEmpleado()) {
    return true;
  }

  if (authService.isAuthenticated()) {
    router.navigate(['/movies']);
  } else {
    router.navigate(['/auth/login']);
  }
  return false;
};

export const authGuard: CanActivateFn = async () => {
  if (typeof window === 'undefined') {
    return true;
  }

  const authService = inject(AuthService);
  const router = inject(Router);

  await authService.ensureInitialized();

  if (authService.isAuthenticated()) {
    return true;
  }

  router.navigate(['/auth/login']);
  return false;
};

export const loginGuard: CanActivateFn = async () => {
  if (typeof window === 'undefined') {
    return true;
  }

  const authService = inject(AuthService);
  const router = inject(Router);

  await authService.ensureInitialized();

  if (authService.isAuthenticated()) {
    if (authService.isAdmin()) {
      router.navigate(['/admin']);
    } else {
      router.navigate(['/movies']);
    }
    return false;
  }

  return true;
};
