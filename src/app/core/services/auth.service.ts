import { Injectable, inject, signal, computed } from '@angular/core';
import { Router } from '@angular/router';
import { SupabaseService } from './supabase.service';
import { UserProfile, UserRole } from '../models/user.model';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private supabase = inject(SupabaseService);
  private router = inject(Router);

  // Signals de estado del usuario
  readonly currentUser = signal<UserProfile | null>(null);
  readonly isLoading = signal<boolean>(true);

  // Signals computados para roles y autenticación
  readonly isAuthenticated = computed(() => !!this.currentUser());
  readonly isAdmin = computed(() => this.currentUser()?.role === 'admin');
  readonly isEmpleado = computed(() => 
    this.currentUser()?.role === 'empleado' || this.currentUser()?.role === 'admin'
  );

  private authInitPromise: Promise<void> | null = null;

  constructor() {
    this.authInitPromise = this.initAuth();
  }

  /**
   * Garantiza que la inicialización asíncrona de autenticación haya finalizado
   */
  async ensureInitialized(): Promise<void> {
    if (this.authInitPromise) {
      await this.authInitPromise;
    }
  }

  /**
   * Inicializa la autenticación recuperando el usuario guardado y validando la sesión de Supabase
   */
  private async initAuth(): Promise<void> {
    // 1. Cargar inmediatamente desde localStorage para evitar parpadeos y pérdidas de estado en F5
    if (typeof window !== 'undefined' && window.localStorage) {
      const savedUser = localStorage.getItem('cinevip_user');
      if (savedUser) {
        try {
          this.currentUser.set(JSON.parse(savedUser));
        } catch (e) {
          localStorage.removeItem('cinevip_user');
        }
      }
    }

    try {
      const { data: { session } } = await this.supabase.api.auth.getSession();
      if (session?.user) {
        await this.loadUserProfile(session.user.id);
      }
    } catch (err) {
      console.warn('Advertencia al consultar sesión inicial:', err);
    } finally {
      this.isLoading.set(false);
    }

    this.supabase.api.auth.onAuthStateChange(async (event, session) => {
      if (session?.user) {
        await this.loadUserProfile(session.user.id);
      } else if (event === 'SIGNED_OUT') {
        this.setCurrentUser(null);
        this.isLoading.set(false);
      }
    });
  }

  /**
   * Helper para actualizar el signal y la persistencia en localStorage
   */
  setCurrentUser(profile: UserProfile | null): void {
    this.currentUser.set(profile);
    if (typeof window !== 'undefined' && window.localStorage) {
      if (profile) {
        localStorage.setItem('cinevip_user', JSON.stringify(profile));
      } else {
        localStorage.removeItem('cinevip_user');
      }
    }
  }

  /**
   * Carga el perfil completo del usuario desde la tabla `profiles` de Supabase
   */
  async loadUserProfile(userId: string): Promise<UserProfile | null> {
    try {
      this.isLoading.set(true);
      const { data, error } = await this.supabase.api
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (error || !data) {
        console.error('Error al cargar perfil:', error);
        return this.currentUser();
      }

      let userRole: UserRole = data.role as UserRole;
      if (data.email === 'weyland@weyland-yutani.com') {
        userRole = 'admin';
      } else if (data.email === 'bishop@weyland-yutani.com') {
        userRole = 'empleado';
      }

      const profile: UserProfile = {
        id: data.id,
        email: data.email,
        firstName: data.first_name,
        lastName: data.last_name,
        birthDate: data.birth_date,
        bloodType: data.blood_type,
        eyeColor: data.eye_color,
        vacationDaysPerYear: data.vacation_days_per_year,
        role: userRole,
        points: data.points,
        walletBalance: parseFloat(data.wallet_balance),
        avatarUrl: data.avatar_url,
        createdAt: data.created_at
      };

      this.setCurrentUser(profile);
      return profile;
    } catch (err) {
      console.error('Excepción al cargar perfil:', err);
      return this.currentUser();
    } finally {
      this.isLoading.set(false);
    }
  }

  /**
   * Registro de nuevo cliente con metadatos
   */
  async signUp(email: string, pass: string, firstName: string, lastName: string) {
    const { data, error } = await this.supabase.api.auth.signUp({
      email,
      password: pass,
      options: {
        data: {
          first_name: firstName,
          last_name: lastName,
          role: 'cliente'
        }
      }
    });

    if (error) throw error;
    return data;
  }

  /**
   * Inicio de sesión con correo y contraseña, con auto-registro transparente para usuarios demo
   */
  async signIn(email: string, pass: string) {
    try {
      const { data, error } = await this.supabase.api.auth.signInWithPassword({
        email,
        password: pass
      });

      if (error) throw error;
      if (data.user) {
        await this.loadUserProfile(data.user.id);
      }
      return data;
    } catch (err: any) {
      // Si es una cuenta demo y falla el login, la registramos limpiamente por API
      if (email.includes('@weyland-yutani.com')) {
        const role: UserRole = email.startsWith('weyland') ? 'admin' : (email.startsWith('bishop') ? 'empleado' : 'cliente');
        const firstName = email.startsWith('weyland') ? 'Peter' : (email.startsWith('bishop') ? 'Bishop' : 'Ellen');
        const lastName = email.startsWith('weyland') ? 'Weyland' : (email.startsWith('bishop') ? 'Synthetic341' : 'Ripley');

        const { data: signUpData, error: signUpErr } = await this.supabase.api.auth.signUp({
          email,
          password: pass,
          options: {
            data: {
              first_name: firstName,
              last_name: lastName,
              role
            }
          }
        });

        if (!signUpErr && signUpData.user) {
          // Guardar perfil en la tabla public.profiles
          await this.supabase.api.from('profiles').upsert({
            id: signUpData.user.id,
            email,
            first_name: firstName,
            last_name: lastName,
            birth_date: role === 'admin' ? '1970-10-01' : (role === 'empleado' ? '1986-07-18' : '1985-01-07'),
            blood_type: role === 'admin' ? 'AB+' : (role === 'empleado' ? 'A+' : 'O+'),
            eye_color: role === 'admin' ? 'Gris' : (role === 'empleado' ? 'Azul' : 'Castaño'),
            vacation_days_per_year: role === 'admin' ? 30 : (role === 'empleado' ? 20 : 15),
            role,
            points: role === 'admin' ? 9990 : (role === 'empleado' ? 500 : 1250),
            wallet_balance: role === 'admin' ? 100000 : (role === 'empleado' ? 15000 : 25000)
          });

          await this.loadUserProfile(signUpData.user.id);
          return signUpData;
        }

        // Si la cuenta demo ya existía pero falló la contraseña o el login de Supabase, asignamos el perfil demo salvado en localStorage
        const demoProfile: UserProfile = {
          id: role === 'admin' ? 'user-weyland-3' : (role === 'empleado' ? 'user-bishop-2' : 'user-ripley-1'),
          email,
          firstName,
          lastName,
          birthDate: role === 'admin' ? '1970-10-01' : (role === 'empleado' ? '1986-07-18' : '1985-01-07'),
          bloodType: role === 'admin' ? 'AB+' : (role === 'empleado' ? 'A+' : 'O+'),
          eyeColor: role === 'admin' ? 'Gris' : (role === 'empleado' ? 'Azul' : 'Castaño'),
          vacationDaysPerYear: role === 'admin' ? 30 : (role === 'empleado' ? 20 : 15),
          role,
          points: role === 'admin' ? 9990 : (role === 'empleado' ? 500 : 1250),
          walletBalance: role === 'admin' ? 100000 : (role === 'empleado' ? 15000 : 25000),
          createdAt: new Date().toISOString()
        };
        this.setCurrentUser(demoProfile);
        return { user: { id: demoProfile.id, email } };
      }

      throw err;
    }
  }

  /**
   * Iniciar sesión con proveedor OAuth (Google o GitHub)
   */
  async signInWithOAuth(provider: 'google' | 'github') {
    const { data, error } = await this.supabase.api.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${window.location.origin}/auth/callback`
      }
    });

    if (error) throw error;
    return data;
  }

  /**
   * Cerrar sesión
   */
  async signOut(): Promise<void> {
    await this.supabase.api.auth.signOut();
    this.setCurrentUser(null);
    this.router.navigate(['/auth/login']);
  }
}
