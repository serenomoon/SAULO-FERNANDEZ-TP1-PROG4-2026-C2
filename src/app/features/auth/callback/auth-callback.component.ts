import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { SupabaseService } from '../../../core/services/supabase.service';
import { LoadingSpinnerComponent } from '../../../shared/components/loading-spinner/loading-spinner.component';

@Component({
  selector: 'app-auth-callback',
  standalone: true,
  imports: [CommonModule, LoadingSpinnerComponent],
  template: `
    <div class="callback-container">
      <div class="callback-card" *ngIf="!error()">
        <app-loading-spinner 
          [message]="'VERIFICANDO AUTENTICACIÓN DE GOOGLE...'"
          [subMessage]="'SISTEMA DE AUTENTICACIÓN VIP // INICIALIZANDO PERFIL'">
        </app-loading-spinner>
      </div>

      <div class="error-card" *ngIf="error()">
        <div class="error-icon">⚠️</div>
        <h3>ERROR DE AUTENTICACIÓN</h3>
        <p>{{ error() }}</p>
        <button class="btn-retry" (click)="goToLogin()">VOLVER AL INICIO DE SESIÓN</button>
      </div>
    </div>
  `,
  styles: [`
    .callback-container {
      min-height: 80vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 2rem;
    }
    .callback-card, .error-card {
      background: rgba(18, 18, 24, 0.85);
      border: 1px solid rgba(229, 9, 20, 0.3);
      border-radius: 12px;
      padding: 3rem;
      text-align: center;
      max-width: 480px;
      width: 100%;
      box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5);
      backdrop-filter: blur(10px);
    }
    .error-icon {
      font-size: 3rem;
      margin-bottom: 1rem;
    }
    .error-card h3 {
      color: #e50914;
      font-size: 1.4rem;
      margin-bottom: 1rem;
      letter-spacing: 1px;
    }
    .error-card p {
      color: #cccccc;
      margin-bottom: 2rem;
      font-size: 0.95rem;
    }
    .btn-retry {
      background: #e50914;
      color: #ffffff;
      border: none;
      padding: 0.8rem 1.5rem;
      border-radius: 6px;
      font-weight: 600;
      cursor: pointer;
      transition: background 0.2s;
    }
    .btn-retry:hover {
      background: #b80710;
    }
  `]
})
export class AuthCallbackComponent implements OnInit {
  private authService = inject(AuthService);
  private supabase = inject(SupabaseService);
  private router = inject(Router);

  readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    try {
      await this.authService.ensureInitialized();
      
      const { data: { session }, error: sessionError } = await this.supabase.api.auth.getSession();
      
      if (sessionError) {
        throw sessionError;
      }

      if (session?.user) {
        const profile = await this.authService.loadUserProfile(session.user.id);
        if (profile) {
          this.redirectUser();
          return;
        }
      }

      // Si la sesión no estuvo lista inmediatamente (ej: parseando tokens hash de la URL)
      let sessionDetected = false;
      const { data: listener } = this.supabase.api.auth.onAuthStateChange(async (event, newSession) => {
        if (newSession?.user && !sessionDetected) {
          sessionDetected = true;
          await this.authService.loadUserProfile(newSession.user.id);
          this.redirectUser();
        }
      });

      // Timeout de respaldo
      setTimeout(() => {
        if (!sessionDetected && !this.authService.currentUser()) {
          this.error.set('No se pudo verificar la sesión de Google. Por favor intenta iniciar sesión nuevamente.');
        }
        listener?.subscription?.unsubscribe();
      }, 3500);

    } catch (err: any) {
      console.error('Error en callback de OAuth:', err);
      this.error.set(err?.message || 'Error inesperado procesando el inicio de sesión con Google.');
    }
  }

  private redirectUser(): void {
    if (this.authService.isAdmin()) {
      this.router.navigate(['/admin']);
    } else {
      this.router.navigate(['/movies']);
    }
  }

  goToLogin(): void {
    this.router.navigate(['/auth/login']);
  }
}
