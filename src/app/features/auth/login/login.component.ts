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

  // RF-10: Recuperación de contraseña con Supabase Auth
  readonly showResetModal = signal<boolean>(false);
  readonly resetEmail = signal<string>('');
  readonly resetSuccessMessage = signal<string | null>(null);
  readonly resetErrorMessage = signal<string | null>(null);
  readonly isResetting = signal<boolean>(false);

  openResetModal(): void {
    this.resetEmail.set(this.email());
    this.resetErrorMessage.set(null);
    this.resetSuccessMessage.set(null);
    this.showResetModal.set(true);
  }

  closeResetModal(): void {
    this.showResetModal.set(false);
  }

  async sendPasswordReset(): Promise<void> {
    this.resetErrorMessage.set(null);
    this.resetSuccessMessage.set(null);

    const targetEmail = this.resetEmail().trim();
    if (!targetEmail) {
      this.resetErrorMessage.set('POR FAVOR INGRESA TU CORREO ELECTRÓNICO REGISTRADO.');
      return;
    }

    this.isResetting.set(true);
    try {
      await this.authService.resetPassword(targetEmail);
      this.resetSuccessMessage.set(`✅ ENLACE ENVIADO: Se envió un correo a ${targetEmail} con instrucciones de restablecimiento de Supabase Auth (RF-10).`);
    } catch (err: any) {
      console.error('Error al solicitar reset de clave:', err);
      this.resetErrorMessage.set(err?.message || 'ERROR AL SOLICITAR RECUPERACIÓN. VERIFICA EL CORREO E INTENTA NUEVAMENTE.');
    } finally {
      this.isResetting.set(false);
    }
  }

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
      console.error(`OAuth error (${provider}):`, err);
      const msg = err?.message || err?.msg || String(err);
      if (msg.includes('not enabled') || msg.includes('validation_failed')) {
        this.errorMessage.set(`⚠️ PROVEEDOR ${provider.toUpperCase()} NO ACTIVADO EN SUPABASE: Para usar ${provider.toUpperCase()} OAuth debés habilitar el proveedor en el panel de Supabase (Authentication -> Providers -> ${provider.toUpperCase()}). Podés ingresar con los botones de Acceso Rápido Demo o Email/Contraseña.`);
      } else {
        this.errorMessage.set(`ERROR CON PROVEEDOR ${provider.toUpperCase()}: ` + msg);
      }
    }
  }

  // usuarios de prueba rapida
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
