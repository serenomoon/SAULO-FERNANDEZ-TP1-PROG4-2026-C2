import { Component, inject, signal, WritableSignal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './register.component.html',
  styleUrl: './register.component.css'
})
export class RegisterComponent {
  readonly authService = inject(AuthService);
  private router = inject(Router);

  readonly firstName: WritableSignal<string> = signal<string>('');
  readonly lastName: WritableSignal<string> = signal<string>('');
  readonly email: WritableSignal<string> = signal<string>('');
  readonly password: WritableSignal<string> = signal<string>('');
  readonly confirmPassword: WritableSignal<string> = signal<string>('');

  // RF-07: Datos adicionales requeridos por la especificación del TP1
  readonly birthDate: WritableSignal<string> = signal<string>('1998-05-15');
  readonly bloodType: WritableSignal<string> = signal<string>('O+');
  readonly eyeColor: WritableSignal<string> = signal<string>('Castaño');
  readonly vacationDaysPerYear: WritableSignal<number> = signal<number>(14);

  readonly availableBloodTypes: string[] = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
  readonly availableEyeColors: string[] = ['Castaño', 'Azul', 'Verde', 'Gris', 'Negro'];

  readonly isSubmitting: WritableSignal<boolean> = signal<boolean>(false);
  readonly errorMessage: WritableSignal<string | null> = signal<string | null>(null);
  readonly successMessage: WritableSignal<string | null> = signal<string | null>(null);

  async onSubmit(): Promise<void> {
    this.errorMessage.set(null);
    this.successMessage.set(null);

    if (
      !this.firstName().trim() || 
      !this.lastName().trim() || 
      !this.email().trim() || 
      !this.password() ||
      !this.birthDate().trim() ||
      !this.bloodType().trim() ||
      !this.eyeColor().trim()
    ) {
      this.errorMessage.set('POR FAVOR COMPLETA TODOS LOS CAMPOS OBLIGATORIOS (RF-07).');
      return;
    }

    if (this.password() !== this.confirmPassword()) {
      this.errorMessage.set('LAS CONTRASEÑAS NO COINCIDEN.');
      return;
    }

    if (this.password().length < 6) {
      this.errorMessage.set('LA CONTRASEÑA DEBE TENER AL MENOS 6 CARACTERES.');
      return;
    }

    this.isSubmitting.set(true);
    try {
      await this.authService.signUp(
        this.email().trim(),
        this.password(),
        this.firstName().trim(),
        this.lastName().trim(),
        this.birthDate().trim(),
        this.bloodType().trim(),
        this.eyeColor().trim(),
        this.vacationDaysPerYear()
      );

      this.successMessage.set('REGISTRO EXITOSO (RF-07 COMPLETO). ¡BIENVENIDO A CINE VIP! UTILIZÁ EL CUPÓN BIENVENIDO20 EN TU PRIMERA COMPRA.');
      setTimeout(() => {
        this.router.navigate(['/movies']);
      }, 2500);

    } catch (err: any) {
      console.error('Register error:', err);
      this.errorMessage.set(err?.message || 'ERROR AL REGISTRAR USUARIO. INTENTA NUEVAMENTE.');
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
