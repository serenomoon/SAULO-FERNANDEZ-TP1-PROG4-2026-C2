import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../../../environments/environment';

// parche para evitar errores de websocket en ssr con node
if (typeof window === 'undefined' && typeof globalThis !== 'undefined' && (globalThis as any).WebSocket) {
  try {
    const wsProto = (globalThis as any).WebSocket.prototype;
    if (wsProto && wsProto.dispatchEvent) {
      const origDispatch = wsProto.dispatchEvent;
      wsProto.dispatchEvent = function(evt: any) {
        try {
          return origDispatch.call(this, evt);
        } catch (e) {
          return true;
        }
      };
    }
  } catch (e) {}
}

@Injectable({
  providedIn: 'root'
})
export class SupabaseService {
  private client: SupabaseClient;

  constructor() {
    const isBrowser = typeof window !== 'undefined';

    this.client = createClient(
      environment.supabaseUrl,
      environment.supabaseKey,
      {
        auth: {
          persistSession: isBrowser,
          autoRefreshToken: isBrowser,
          detectSessionInUrl: isBrowser
        }
      }
    );
  }

  get supabase(): SupabaseClient {
    return this.client;
  }

  get api(): SupabaseClient {
    return this.client;
  }
}
