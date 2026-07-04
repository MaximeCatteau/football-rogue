import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../../environments/environment';

/**
 * Point d'accès unique à Supabase pour toute l'application.
 * Une seule instance du client est créée et partagée par injection,
 * au lieu de la dupliquer dans chaque service.
 */
@Injectable({
  providedIn: 'root',
})
export class SupabaseService {
  public readonly client: SupabaseClient;

  constructor() {
    this.client = createClient(
      environment.supabaseUrl,
      environment.supabaseKey,
    );
  }
}
