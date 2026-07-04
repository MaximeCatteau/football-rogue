import { Injectable } from '@angular/core';
import { SupabaseClient, User } from '@supabase/supabase-js';
import { BehaviorSubject } from 'rxjs';
import { SupabaseService } from './supabase.service';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private supabase: SupabaseClient;

  // États observables pour notre application Angular
  public currentUser$ = new BehaviorSubject<User | null>(null);
  public clubName$ = new BehaviorSubject<string | null>(null);
  public loading$ = new BehaviorSubject<boolean>(true);

  constructor(private supabaseService: SupabaseService) {
    // Client Supabase partagé (instance unique de l'application)
    this.supabase = this.supabaseService.client;

    // onAuthStateChange émet un événement initial au démarrage (session persistée
    // ou non) puis à chaque connexion/déconnexion.
    // IMPORTANT : ne PAS appeler d'autre fonction Supabase directement dans ce
    // callback (deadlock du verrou d'auth). On diffère donc avec setTimeout.
    this.supabase.auth.onAuthStateChange((event, session) => {
      setTimeout(() => {
        if (session?.user) {
          this.currentUser$.next(session.user);
          this.fetchProfile(session.user.id);
        } else {
          this.currentUser$.next(null);
          this.clubName$.next(null);
          this.loading$.next(false);
        }
      }, 0);
    });
  }

  // Inscription
  async signUp(email: string, pisw: string) {
    const { data, error } = await this.supabase.auth.signUp({
      email,
      password: pisw,
    });
    if (error) throw error;
    return data;
  }

  // Connexion
  async signIn(email: string, pisw: string) {
    const { data, error } = await this.supabase.auth.signInWithPassword({
      email,
      password: pisw,
    });
    if (error) throw error;
    return data;
  }

  // Déconnexion
  async signOut() {
    await this.supabase.auth.signOut();
  }

  async fetchProfile(userId: string) {
    try {
      const { data, error } = await this.supabase
        .from('profiles')
        .select('club_name')
        .eq('id', userId)
        .maybeSingle();

      if (error) {
        console.error('Erreur chargement profil :', error);
        this.clubName$.next(null);
      } else {
        this.clubName$.next(data?.club_name ?? null);
      }
    } catch (err) {
      console.error('Erreur chargement profil (exception) :', err);
      this.clubName$.next(null);
    } finally {
      this.loading$.next(false);
    }
  }

  // Enregistrer le nom du club (Première connexion)
  async registerClub(clubName: string, userId?: string) {
    const id = userId ?? this.currentUser$.value?.id;
    if (!id) return;

    const { error } = await this.supabase
      .from('profiles')
      .upsert([{ id, club_name: clubName }], { onConflict: 'id' });

    if (error) throw error;
    this.clubName$.next(clubName);
  }
}
