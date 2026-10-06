import { Component, inject, signal, WritableSignal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { LoadingSpinnerComponent } from '../../../shared/components/loading-spinner/loading-spinner.component';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, LoadingSpinnerComponent],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css'
})
export class LoginComponent {
  readonly authService = inject(AuthService);
  private router = inject(Router);

  readonly email: WritableSignal<string> = signal<string>('');
  readonly password: WritableSignal<string> = signal<string>('');
  readonly isSubmitting: WritableSignal<boolean> = signal<boolean>(false);
  readonly errorMessage: WritableSignal<string | null> = signal<string | null>(null);

  async onSubmit(): Promise<void> {
    this.errorMessage.set(null);
    if (!this.email().trim() || !this.password()) {
      this.errorMessage.set('POR FAVOR INGRESA EMAIL Y CONTRASEÑA.');
      return;
    }

    this.isSubmitting.set(true);
    try {
      await this.authService.signIn(this.email().trim(), this.password());
      if (this.authService.isAdmin()) {
        this.router.navigate(['/admin']);
      } else {
        this.router.navigate(['/movies']);
      }
    } catch (err: any) {
      console.error('Login error:', err);
      this.errorMessage.set(err?.message || 'CREDENCIALES INVÁLIDAS. VERIFICA TU EMAIL Y CONTRASEÑA.');
    } finally {
      this.isSubmitting.set(false);
    }
  }

  async loginWithOAuth(provider: 'google' | 'github'): Promise<void> {
    try {
      await this.authService.signInWithOAuth(provider);
    } catch (err: any) {
      this.errorMessage.set(`ERROR CON PROVEEDOR ${provider.toUpperCase()}: ` + err?.message);
    }
  }

  // Fast Demo Accounts Helper
  setDemoAccount(type: 'cliente' | 'empleado' | 'admin'): void {
    if (type === 'cliente') {
      this.email.set('ripley@weyland-yutani.com');
      this.password.set('Nostromo6000!');
    } else if (type === 'empleado') {
      this.email.set('bishop@weyland-yutani.com');
      this.password.set('Synthetic341!');
    } else if (type === 'admin') {
      this.email.set('weyland@weyland-yutani.com');
      this.password.set('BuildingBetterWorlds!');
    }
  }
}
