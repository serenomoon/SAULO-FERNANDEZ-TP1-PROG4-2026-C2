import { Injectable, inject, signal, computed, Injector } from '@angular/core';
import { Router } from '@angular/router';
import { SupabaseService } from './supabase.service';
import { UserProfile, UserRole, PointsRedemption } from '../models/user.model';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private supabase = inject(SupabaseService);
  private router = inject(Router);
  private injector = inject(Injector);

  // signals de estado del usuario
  readonly currentUser = signal<UserProfile | null>(null);
  readonly isLoading = signal<boolean>(true);
  readonly redemptions = signal<PointsRedemption[]>([]);

  // signals computados para roles
  readonly isAuthenticated = computed(() => !!this.currentUser());
  readonly isAdmin = computed(() => this.currentUser()?.role === 'admin');
  readonly isEmpleado = computed(() => 
    this.currentUser()?.role === 'empleado' || this.currentUser()?.role === 'admin'
  );

  private authInitPromise: Promise<void> | null = null;

  constructor() {
    this.authInitPromise = this.initAuth();
  }

  // garantizo que la inicializacion haya finalizado
  async ensureInitialized(): Promise<void> {
    if (this.authInitPromise) {
      await this.authInitPromise;
    }
  }

  // inicializo autenticacion
  private async initAuth(): Promise<void> {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const savedUserRaw = localStorage.getItem('cinevip_active_user');
        if (savedUserRaw) {
          try {
            const savedUser: UserProfile = JSON.parse(savedUserRaw);
            this.currentUser.set(savedUser);
            this.loadUserRedemptions(savedUser.id);
          } catch (e) {
            console.warn('Error al parsear usuario guardado en localStorage:', e);
          }
        }
      }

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

  // actualizo el usuario en memoria y localStorage
  setCurrentUser(profile: UserProfile | null): void {
    this.currentUser.set(profile);
    if (typeof window !== 'undefined' && window.localStorage) {
      if (profile) {
        localStorage.setItem('cinevip_active_user', JSON.stringify(profile));
        this.loadUserRedemptions(profile.id);
      } else {
        localStorage.removeItem('cinevip_active_user');
        this.redemptions.set([]);
      }
    }
  }

  // cargo el perfil desde la tabla profiles
  async loadUserProfile(userId: string): Promise<UserProfile | null> {
    try {
      this.isLoading.set(true);
      let { data, error } = await this.supabase.api
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (!data) {
        // intento obtener de metadatos de auth
        const { data: authUser } = await this.supabase.api.auth.getUser();
        if (authUser?.user && authUser.user.id === userId) {
          const meta: Record<string, any> = authUser.user.user_metadata || {};
          const metaEmail = authUser.user.email || '';
          const metaFirstName = meta['first_name'] || (metaEmail ? metaEmail.split('@')[0] : 'Cliente');
          const metaLastName = meta['last_name'] || '';

          const newProfilePayload: any = {
            id: userId,
            email: metaEmail,
            first_name: metaFirstName,
            last_name: metaLastName,
            birth_date: meta['birth_date'] || null,
            blood_type: meta['blood_type'] || null,
            eye_color: meta['eye_color'] || null,
            vacation_days_per_year: Number(meta['vacation_days_per_year']) || 14,
            role: meta['role'] || 'cliente',
            points: 500,
            wallet_balance: 25000
          };

          await this.supabase.api.from('profiles').upsert(newProfilePayload);
          data = newProfilePayload;
        }
      }

      if (data) {
        // si la tabla profiles tiene campos en NULL por el trigger inicial de la DB, sincronizamos desde auth.user_metadata
        if (!data.birth_date || !data.blood_type || !data.eye_color) {
          try {
            const { data: authUser } = await this.supabase.api.auth.getUser();
            if (authUser?.user && authUser.user.id === userId) {
              const meta: Record<string, any> = authUser.user.user_metadata || {};
              const updatePayload: any = {};

              if (!data.birth_date && meta['birth_date']) {
                data.birth_date = meta['birth_date'];
                updatePayload.birth_date = meta['birth_date'];
              }
              if (!data.blood_type && meta['blood_type']) {
                data.blood_type = meta['blood_type'];
                updatePayload.blood_type = meta['blood_type'];
              }
              if (!data.eye_color && meta['eye_color']) {
                data.eye_color = meta['eye_color'];
                updatePayload.eye_color = meta['eye_color'];
              }
              if (meta['vacation_days_per_year']) {
                data.vacation_days_per_year = Number(meta['vacation_days_per_year']);
                updatePayload.vacation_days_per_year = Number(meta['vacation_days_per_year']);
              }

              if (Object.keys(updatePayload).length > 0) {
                await this.supabase.api.from('profiles').update(updatePayload).eq('id', userId);
              }
            }
          } catch (e) {
            console.warn('Advertencia al sincronizar metadatos de perfil en DB:', e);
          }
        }
      }

      if (!data) {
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
        walletBalance: parseFloat(data.wallet_balance || '0'),
        avatarUrl: data.avatar_url,
        createdAt: data.created_at
      };

      this.setCurrentUser(profile);
      this.loadUserRedemptions(profile.id);
      return profile;
    } catch (err) {
      console.error('Excepción al cargar perfil:', err);
      return this.currentUser();
    } finally {
      this.isLoading.set(false);
    }
  }

  // actualizo billetera y puntos en supabase
  async updateWalletAndPoints(userId: string, newWalletBalance: number, newPoints?: number): Promise<boolean> {
    try {
      const payload: any = {
        wallet_balance: newWalletBalance
      };
      if (newPoints !== undefined) {
        payload.points = newPoints;
      }

      const { error } = await this.supabase.api
        .from('profiles')
        .update(payload)
        .eq('id', userId);

      if (error) {
        console.error('Error al actualizar billetera en Supabase DB:', error);
      }

      // actualizo la senial en memoria
      const current = this.currentUser();
      if (current && current.id === userId) {
        this.currentUser.set({
          ...current,
          walletBalance: newWalletBalance,
          points: newPoints !== undefined ? newPoints : current.points
        });
      }
      return !error;
    } catch (err) {
      console.error('Excepción actualizando billetera en Supabase DB:', err);
      return false;
    }
  }

  // registro nuevo cliente con todos los campos RF-07
  async signUp(
    email: string, 
    pass: string, 
    firstName: string, 
    lastName: string,
    birthDate: string,
    bloodType: string,
    eyeColor: string,
    vacationDaysPerYear: number = 14
  ) {
    const { data, error } = await this.supabase.api.auth.signUp({
      email,
      password: pass,
      options: {
        data: {
          first_name: firstName,
          last_name: lastName,
          birth_date: birthDate,
          blood_type: bloodType,
          eye_color: eyeColor,
          vacation_days_per_year: vacationDaysPerYear,
          role: 'cliente'
        }
      }
    });

    if (error) throw error;

    if (data.user) {
      try {
        const payload = {
          id: data.user.id,
          email,
          first_name: firstName,
          last_name: lastName,
          birth_date: birthDate,
          blood_type: bloodType,
          eye_color: eyeColor,
          vacation_days_per_year: Number(vacationDaysPerYear) || 14,
          role: 'cliente',
          points: 500,
          wallet_balance: 25000
        };

        const { error: upsertErr } = await this.supabase.api.from('profiles').upsert(payload);
        if (upsertErr) {
          await this.supabase.api.from('profiles').update({
            first_name: firstName,
            last_name: lastName,
            birth_date: birthDate,
            blood_type: bloodType,
            eye_color: eyeColor,
            vacation_days_per_year: Number(vacationDaysPerYear) || 14
          }).eq('id', data.user.id);
        }
      } catch (err) {
        console.warn('Advertencia al guardar perfil en public.profiles:', err);
      }
    }

    return data;
  }

  // inicio de sesion con email y password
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
      // si es cuenta demo y falla el login la creo por api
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
          // guardo perfil en tabla profiles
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

        // si falla asigno el perfil demo local en memoria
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

  // inicio de sesion con oauth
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

  // recuperacion de acceso mediante Supabase Auth (RF-10)
  async resetPassword(email: string): Promise<void> {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const { error } = await this.supabase.api.auth.resetPasswordForEmail(email, {
      redirectTo: `${origin}/auth/reset-password`
    });
    if (error) throw error;
  }

  // actualizacion efectiva de contraseña tras ingresar por link de recuperacion (RF-10)
  async updateUserPassword(newPassword: string): Promise<void> {
    const { error } = await this.supabase.api.auth.updateUser({
      password: newPassword
    });
    if (error) throw error;
  }

  // carga canjes persistidos en Supabase DB para el usuario
  async loadUserRedemptions(userId: string): Promise<void> {
    try {
      const { data, error } = await this.supabase.api
        .from('redemptions')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (!error && data) {
        const list: PointsRedemption[] = data.map((item: any) => ({
          id: item.id,
          userId: item.user_id,
          rewardName: item.reward_name,
          pointsSpent: item.points_spent,
          redeemedAt: item.redeemed_at,
          status: item.status as 'active' | 'used' | 'refunded'
        }));
        this.redemptions.set(list);
        this.saveUserRedemptionsLocal(userId, list);
        return;
      }
    } catch (e) {
      console.warn('Advertencia al cargar canjes de Supabase DB:', e);
    }

    this.loadUserRedemptionsLocal(userId);
  }

  private loadUserRedemptionsLocal(userId: string): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const raw = localStorage.getItem(`cinevip_redemptions_${userId}`);
        if (raw) {
          const list: PointsRedemption[] = JSON.parse(raw);
          this.redemptions.set(list);
        }
      } catch (e) {
        console.warn('Error al cargar canjes de localStorage:', e);
      }
    }
  }

  private saveUserRedemptionsLocal(userId: string, list: PointsRedemption[]): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        localStorage.setItem(`cinevip_redemptions_${userId}`, JSON.stringify(list));
      } catch (e) {
        console.warn('Error al guardar canjes en localStorage:', e);
      }
    }
  }

  // canje de puntos por recompensas (RF-34, RF-36, HU-06)
  async redeemPoints(rewardName: string, pointsCost: number): Promise<{ success: boolean; message: string }> {
    const user = this.currentUser();
    if (!user) {
      return { success: false, message: 'DEBES INICIAR SESIÓN PARA CANJEAR TUS PUNTOS.' };
    }

    const currentPoints = user.points || 0;
    if (currentPoints < pointsCost) {
      return { 
        success: false, 
        message: `PUNTOS INSUFICIENTES. REQUERÍS ${pointsCost} PTS Y TENÉS ${currentPoints} PTS.` 
      };
    }

    const newPoints = currentPoints - pointsCost;
    const ok = await this.updateWalletAndPoints(user.id, user.walletBalance, newPoints);

    if (ok) {
      const voucherId = 'VOUCHER-REWARD-' + Date.now();
      const redemption: PointsRedemption = {
        id: voucherId,
        userId: user.id,
        rewardName,
        pointsSpent: pointsCost,
        redeemedAt: new Date().toLocaleTimeString('es-AR') + ' ' + new Date().toLocaleDateString('es-AR'),
        status: 'active'
      };

      try {
        await this.supabase.api
          .from('redemptions')
          .insert([{
            id: redemption.id,
            user_id: redemption.userId,
            reward_name: redemption.rewardName,
            points_spent: redemption.pointsSpent,
            redeemed_at: redemption.redeemedAt,
            status: redemption.status
          }]);
      } catch (err) {
        console.warn('Advertencia al guardar en tabla redemptions de Supabase DB:', err);
      }

      const updatedList = [redemption, ...this.redemptions()];
      this.redemptions.set(updatedList);
      this.saveUserRedemptionsLocal(user.id, updatedList);

      // registro la accion en auditoria para la administración
      try {
        const { AdminService } = await import('./admin.service');
        const adminService = this.injector.get(AdminService, null);
        if (adminService) {
          await adminService.logAuditAction(
            'REWARD_REDEEM',
            `Canje de ${pointsCost} PTS por "${rewardName}" realizado por cliente ${user.email} (Voucher ID: ${voucherId})`
          );
        }
      } catch (err) {
        console.warn('Advertencia al registrar auditoria en AdminService:', err);
      }

      return { 
        success: true, 
        message: `¡CANJE EXITOSO! SE GENERÓ TU VOUCHER Y QUEDÓ HABILITADO EN TU PERFIL.` 
      };
    }

    return { success: false, message: 'ERROR AL PROCESAR EL CANJE EN SUPABASE.' };
  }

  // cancelacion y reembolso de un canje de puntos
  async refundRedemption(redemptionId: string): Promise<{ success: boolean; message: string }> {
    const user = this.currentUser();
    if (!user) {
      return { success: false, message: 'DEBES INICIAR SESIÓN PARA REEMBOLSAR UN CANJE.' };
    }

    const list = this.redemptions();
    const itemIndex = list.findIndex(r => r.id === redemptionId);
    if (itemIndex === -1) {
      return { success: false, message: 'VOUCHER NO ENCONTRADO EN TU HISTORIAL.' };
    }

    const redemption = list[itemIndex];
    if (redemption.status === 'refunded') {
      return { success: false, message: 'ESTE CANJE YA HA SIDO REEMBOLSADO ANTERIORMENTE.' };
    }

    if (redemption.status === 'used') {
      return { success: false, message: 'NO SE PUEDE REEMBOLSAR UN VOUCHER QUE YA FUE APLICADO Y USADO EN UNA COMPRA.' };
    }

    const refundedPoints = (user.points || 0) + redemption.pointsSpent;
    const ok = await this.updateWalletAndPoints(user.id, user.walletBalance, refundedPoints);

    if (ok) {
      try {
        await this.supabase.api
          .from('redemptions')
          .update({ status: 'refunded' })
          .eq('id', redemptionId);
      } catch (err) {
        console.warn('Advertencia al actualizar refund en tabla redemptions de Supabase DB:', err);
      }

      const updatedList = list.map(r => r.id === redemptionId ? { ...r, status: 'refunded' as const } : r);
      this.redemptions.set(updatedList);
      this.saveUserRedemptionsLocal(user.id, updatedList);

      try {
        const { AdminService } = await import('./admin.service');
        const adminService = this.injector.get(AdminService, null);
        if (adminService) {
          await adminService.logAuditAction(
            'REWARD_REFUND',
            `Reembolso de ${redemption.pointsSpent} PTS por "${redemption.rewardName}" devueltos a cliente ${user.email}`
          );
        }
      } catch (err) {
        console.warn('Advertencia en auditoria refund:', err);
      }

      return {
        success: true,
        message: `¡REEMBOLSO EXITOSO! SE DEVOLVIERON ${redemption.pointsSpent} PUNTOS A TU CUENTA.`
      };
    }

    return { success: false, message: 'ERROR AL PROCESAR EL REEMBOLSO.' };
  }

  // marca un voucher como usado al confirmar el pago en checkout
  async markRedemptionAsUsed(redemptionId: string): Promise<void> {
    const user = this.currentUser();
    if (!user) return;

    try {
      await this.supabase.api
        .from('redemptions')
        .update({ status: 'used' })
        .eq('id', redemptionId);
    } catch (err) {
      console.warn('Advertencia al marcar used en tabla redemptions de Supabase DB:', err);
    }

    const updatedList = this.redemptions().map(r => 
      r.id === redemptionId || redemptionId.includes(r.id) ? { ...r, status: 'used' as const } : r
    );
    this.redemptions.set(updatedList);
    this.saveUserRedemptionsLocal(user.id, updatedList);
  }
  }

  // cierro sesion
  async signOut(): Promise<void> {
    await this.supabase.api.auth.signOut();
    this.setCurrentUser(null);
    this.router.navigate(['/auth/login']);
  }
}
