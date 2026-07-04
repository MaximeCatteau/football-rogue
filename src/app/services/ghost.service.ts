import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { AuthService } from './auth.service';

/** Équipe "fantôme" issue de la partie d'un joueur humain. */
export interface GhostTeam {
  owner_id: string;
  dungeon_level: string;
  club_name: string;
  prestige: number;
  att: number;
  mid: number;
  def: number;
  best_floor: number;
  completed: boolean;
}

export interface GhostResult {
  dungeonLevel: string;
  floor: number; // salle atteinte
  completed: boolean; // true = donjon terminé (devient un boss)
  prestige: number;
  att: number;
  mid: number;
  def: number;
}

/**
 * Gère les équipes "fantômes" : on enregistre l'équipe d'un joueur quand il
 * perd (équipe NORMALE) ou termine un donjon (BOSS), et on les ressert comme
 * adversaires dans les donjons.
 */
@Injectable({
  providedIn: 'root',
})
export class GhostService {
  constructor(
    private supabaseService: SupabaseService,
    private authService: AuthService,
  ) {}

  /** Identité du joueur humain = compte connecté (null si non connecté). */
  private get ownerId(): string | null {
    return this.authService.currentUser$.value?.id ?? null;
  }

  /** Nom du club (depuis profiles via AuthService, avec repli). */
  private get clubName(): string {
    return this.authService.clubName$.value ?? 'Mon Club';
  }

  /** "Rang" d'un résultat : un donjon terminé prime sur n'importe quelle défaite. */
  private rankOf(floor: number, completed: boolean): number {
    return completed ? Number.MAX_SAFE_INTEGER : floor;
  }

  /** Récupère tous les fantômes d'un donjon (tous joueurs confondus). */
  public async getGhostsForDungeon(level: string): Promise<GhostTeam[]> {
    const { data, error } = await this.supabaseService.client
      .from('ghost_teams')
      .select('*')
      .eq('dungeon_level', level);

    if (error || !data) {
      if (error) console.error('Ghost - chargement :', error);
      return [];
    }
    return data as GhostTeam[];
  }

  /**
   * Enregistre le résultat d'une partie. Met à jour l'entrée du donjon
   * uniquement si le joueur bat son précédent record de profondeur.
   */
  public async recordResult(result: GhostResult): Promise<void> {
    try {
      const ownerId = this.ownerId;
      if (!ownerId) return; // pas d'enregistrement sans compte connecté

      // Record existant pour ce (joueur, donjon)
      const { data: existing } = await this.supabaseService.client
        .from('ghost_teams')
        .select('*')
        .eq('owner_id', ownerId)
        .eq('dungeon_level', result.dungeonLevel)
        .maybeSingle();

      const newRank = this.rankOf(result.floor, result.completed);
      const oldRank = existing
        ? this.rankOf(existing.best_floor, existing.completed)
        : -1;

      // On n'écrase que si on fait mieux (plus profond, ou donjon terminé)
      if (existing && newRank <= oldRank) return;

      const { error } = await this.supabaseService.client
        .from('ghost_teams')
        .upsert(
          {
            owner_id: ownerId,
            dungeon_level: result.dungeonLevel,
            club_name: this.clubName,
            prestige: result.prestige,
            att: result.att,
            mid: result.mid,
            def: result.def,
            best_floor: result.floor,
            completed: result.completed,
          },
          { onConflict: 'owner_id,dungeon_level' },
        );

      if (error) console.error('Ghost - sauvegarde :', error);
    } catch (err) {
      console.error('Ghost - sauvegarde (exception) :', err);
    }
  }
}
