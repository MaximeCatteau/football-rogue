import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { AuthService } from './auth.service';
import { Player } from '../models/player';

export type DexStatus = 'unknown' | 'encountered' | 'captured';

/** Points de progression permanents accumulés sur un joueur. */
export interface StatUpgrade {
  att: number;
  mid: number;
  def: number;
}

/**
 * Suivi de la progression "Playerdex" du joueur humain.
 *  - encountered : joueur recruté au moins une fois (draft ou transfert accepté)
 *  - captured    : joueur présent dans un effectif ayant vaincu un donjon
 *
 * La progression est sauvegardée dans Supabase (table `playerdex_saves`),
 * indexée par l'identifiant du compte connecté (auth.uid()).
 */
@Injectable({
  providedIn: 'root',
})
export class PlayerdexService {
  private encountered = new Set<number>();
  private captured = new Set<number>();
  // Bonus permanents par id de joueur (progression de donjon)
  private upgrades = new Map<number, StatUpgrade>();
  // Trophées remportés : nombre de titres par donjon (dungeon_level -> compte)
  private trophies = new Map<string, number>();

  // Dernier compte pour lequel la progression a été chargée
  private loadedOwnerId: string | null = null;

  constructor(
    private supabaseService: SupabaseService,
    private authService: AuthService,
  ) {
    // La progression suit le compte connecté : on (re)charge UNIQUEMENT quand
    // l'utilisateur change réellement (les événements de refresh de token
    // ré-émettent le même utilisateur et ne doivent pas vider l'état en mémoire).
    this.authService.currentUser$.subscribe((user) => {
      const id = user?.id ?? null;
      if (id === this.loadedOwnerId) return;
      this.loadedOwnerId = id;
      this.clearState();
      if (id) this.load();
    });
  }

  /** Identifiant du joueur humain = compte connecté (null si non connecté). */
  private get ownerId(): string | null {
    return this.authService.currentUser$.value?.id ?? null;
  }

  private clearState(): void {
    this.encountered.clear();
    this.captured.clear();
    this.upgrades.clear();
    this.trophies.clear();
  }

  /** État du joueur dans le Playerdex. */
  public getStatus(player: Player): DexStatus {
    if (player.id == null) return 'unknown';
    if (this.captured.has(player.id)) return 'captured';
    if (this.encountered.has(player.id)) return 'encountered';
    return 'unknown';
  }

  /** Marque un joueur comme recruté (rencontré). */
  public markEncountered(player: Player): void {
    if (player.id == null || this.encountered.has(player.id)) return;
    this.encountered.add(player.id);
    this.save();
  }

  /** Ids des joueurs capturés (pour le choix du capitaine). */
  public getCapturedIds(): number[] {
    return Array.from(this.captured);
  }

  /** Le joueur a-t-il capturé au moins un joueur ? (débloque le capitaine) */
  public hasAnyCaptured(): boolean {
    return this.captured.size > 0;
  }

  /** Enregistre un trophée (donjon terminé) : incrémente le nombre de titres. */
  public addTrophy(dungeonLevel: string): void {
    this.trophies.set(dungeonLevel, this.getTrophyCount(dungeonLevel) + 1);
    this.save();
  }

  /** Le joueur a-t-il remporté ce donjon au moins une fois ? */
  public hasTrophy(dungeonLevel: string): boolean {
    return this.getTrophyCount(dungeonLevel) > 0;
  }

  /** Nombre de titres remportés sur ce donjon. */
  public getTrophyCount(dungeonLevel: string): number {
    return this.trophies.get(dungeonLevel) ?? 0;
  }

  /** Marque tout un effectif comme capturé (donjon vaincu). */
  public markSquadCaptured(squad: Player[]): void {
    let changed = false;
    squad.forEach((p) => {
      if (p.id == null) return;
      if (!this.captured.has(p.id)) {
        this.captured.add(p.id);
        changed = true;
      }
      if (!this.encountered.has(p.id)) {
        this.encountered.add(p.id);
        changed = true;
      }
    });
    if (changed) this.save();
  }

  /** Bonus permanents accumulés sur un joueur (0 partout si aucun). */
  public getUpgrade(playerId: number | undefined): StatUpgrade {
    if (playerId == null) return { att: 0, mid: 0, def: 0 };
    return this.upgrades.get(playerId) ?? { att: 0, mid: 0, def: 0 };
  }

  /**
   * Budget total d'améliorations attribuables à un joueur sur sa carrière.
   * Règle : 10 améliorations par niveau de prestige (prestige × 10).
   * Ex. prestige 0,5 -> 5 points, prestige 1 -> 10, prestige 5 -> 50.
   */
  public getUpgradeCap(player: Player): number {
    return Math.round((player.prestige ?? 0) * 10);
  }

  /** Améliorations encore attribuables = budget − points déjà alloués (tous secteurs). */
  public getRemainingUpgradePoints(player: Player): number {
    const up = this.getUpgrade(player.id);
    const used = up.att + up.mid + up.def;
    return Math.max(0, this.getUpgradeCap(player) - used);
  }

  /**
   * Ajoute +1 point permanent sur un secteur, dans la limite du budget (prestige × 10).
   * Renvoie true si le point a bien été attribué, false si le budget est épuisé.
   */
  public addPlayerUpgrade(player: Player, stat: 'att' | 'mid' | 'def'): boolean {
    if (player.id == null) return false;
    if (this.getRemainingUpgradePoints(player) <= 0) return false;

    const current = this.upgrades.get(player.id) ?? { att: 0, mid: 0, def: 0 };
    current[stat] += 1;
    this.upgrades.set(player.id, current);
    this.save();
    return true;
  }

  /**
   * Applique les bonus permanents d'un joueur à ses statistiques.
   * À appeler au recrutement (le joueur entre dans l'effectif avec base + bonus).
   */
  public applyUpgrades(player: Player): void {
    if (player.id == null) return;
    const up = this.upgrades.get(player.id);
    if (!up) return;
    player.att += up.att;
    player.mid += up.mid;
    player.def += up.def;
  }

  /** Charge la progression depuis Supabase. */
  private async load(): Promise<void> {
    const ownerId = this.ownerId;
    if (!ownerId) return; // pas de sauvegarde sans compte connecté
    try {
      const { data, error } = await this.supabaseService.client
        .from('playerdex_saves')
        .select('data')
        .eq('owner_id', ownerId)
        .maybeSingle();

      if (error) {
        console.error('Playerdex - chargement :', error);
        return;
      }
      if (data?.data) {
        this.encountered = new Set<number>(data.data.encountered ?? []);
        this.captured = new Set<number>(data.data.captured ?? []);
        this.upgrades = new Map<number, StatUpgrade>(
          Object.entries(data.data.upgrades ?? {}).map(([id, up]) => [
            Number(id),
            up as StatUpgrade,
          ]),
        );
        // Rétrocompatible : ancien format = tableau (1 titre chacun), nouveau = objet {level: nb}
        const rawTrophies = data.data.trophies;
        if (Array.isArray(rawTrophies)) {
          this.trophies = new Map<string, number>(
            rawTrophies.map((lvl: string) => [lvl, 1]),
          );
        } else {
          this.trophies = new Map<string, number>(
            Object.entries(rawTrophies ?? {}).map(([lvl, n]) => [
              lvl,
              Number(n),
            ]),
          );
        }
      }
    } catch (err) {
      console.error('Playerdex - chargement (exception) :', err);
    }
  }

  // File d'attente de sauvegarde : évite les upserts concurrents qui s'écrasent.
  private saveQueued = false;
  private saving = false;

  /**
   * Demande une sauvegarde. Les appels rapprochés sont coalescés et sérialisés :
   * une seule écriture à la fois, toujours avec l'état en mémoire le plus récent.
   */
  private save(): void {
    this.saveQueued = true;
    void this.processSaveQueue();
  }

  private async processSaveQueue(): Promise<void> {
    if (this.saving) return;
    this.saving = true;
    while (this.saveQueued) {
      this.saveQueued = false;
      await this.flush();
    }
    this.saving = false;
  }

  /** Écrit l'état complet courant dans Supabase. */
  private async flush(): Promise<void> {
    const ownerId = this.ownerId;
    if (!ownerId) return; // pas de sauvegarde sans compte connecté
    try {
      const { error } = await this.supabaseService.client
        .from('playerdex_saves')
        .upsert(
          {
            owner_id: ownerId,
            data: {
              encountered: Array.from(this.encountered),
              captured: Array.from(this.captured),
              upgrades: Object.fromEntries(this.upgrades),
              trophies: Object.fromEntries(this.trophies),
            },
          },
          { onConflict: 'owner_id' },
        );

      if (error) console.error('Playerdex - sauvegarde :', error);
    } catch (err) {
      console.error('Playerdex - sauvegarde (exception) :', err);
    }
  }
}
