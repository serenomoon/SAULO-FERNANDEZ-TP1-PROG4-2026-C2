import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { LoadingSpinnerComponent } from '../../../shared/components/loading-spinner/loading-spinner.component';

@Component({
  selector: 'app-reset-password',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, LoadingSpinnerComponent],
  templateUrl: './reset-password.component.html',
  styleUrl: './reset-password.component.css'
})
export class ResetPasswordComponent {
  private authService = inject(AuthService);
  private router = inject(Router);

  readonly newPassword = signal<string>('');
  readonly confirmPassword = signal<string>('');
  readonly isSubmitting = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);

  async onSubmit(): Promise<void> {
    this.errorMessage.set(null);
    this.successMessage.set(null);

    const pass = this.newPassword().trim();
    const confirmPass = this.confirmPassword().trim();

    if (!pass || !confirmPass) {
      this.errorMessage.set('POR FAVOR INGRESA Y CONFIRMA TU NUEVA CONTRASEÑA.');
      return;
    }

    if (pass.length < 6) {
      this.errorMessage.set('LA CONTRASEÑA DEBE TENER AL MENOS 6 CARACTERES.');
      return;
    }

    if (pass !== confirmPass) {
      this.errorMessage.set('LAS CONTRASEÑAS NO COINCIDEN. REVISÁ AMBOS CAMPOS.');
      return;
    }

    this.isSubmitting.set(true);
    try {
      await this.authService.updateUserPassword(pass);
      this.successMessage.set('¡CONTRASEÑA ACTUALIZADA CON ÉXITO! REDIRIGIENDO AL INICIO...');
      setTimeout(() => {
        this.router.navigate(['/movies']);
      }, 2000);
    } catch (err: any) {
      console.error('Error al actualizar contraseña:', err);
      this.errorMessage.set(err?.message || 'NO SE PUDO ACTUALIZAR LA CONTRASEÑA. EL ENLACE PUDO HABER EXPIRADO.');
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
