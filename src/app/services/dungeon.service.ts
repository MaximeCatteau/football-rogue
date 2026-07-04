import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { GhostService, GhostTeam } from './ghost.service';

export interface EnemyTeam {
  id?: number;
  name: string;
  dungeon_level: string;
  type: 'NORMAL' | 'MID_BOSS' | 'FINAL_BOSS';
  base_att: number;
  base_mid: number;
  base_def: number;
}

export interface DungeonState {
  currentLevel: string; // Ex: 'NATIONAL_1'
  currentRoomNumber: number; // Salle actuelle (1, 2, 3...)
  totalRooms: number; // Calculé dynamiquement (Nb de boss total)
  normalPool: EnemyTeam[]; // Réservoir pour les étapes intermédiaires
  bossRoute: EnemyTeam[]; // Le boss attribué à chaque salle (Index 0 = Salle 1, etc.)
  isCompleted: boolean;
}

@Injectable({
  providedIn: 'root',
})
export class DungeonService {
  public state: DungeonState = {
    currentLevel: 'NATIONAL_1',
    currentRoomNumber: 1,
    totalRooms: 1,
    normalPool: [],
    bossRoute: [],
    isCompleted: false,
  };

  constructor(
    private supabaseService: SupabaseService,
    private ghostService: GhostService,
  ) {}

  /** Convertit un fantôme en équipe adverse exploitable par la map. */
  private ghostToEnemy(
    ghost: GhostTeam,
    type: EnemyTeam['type'],
    level: string,
  ): EnemyTeam {
    return {
      name: ghost.club_name,
      dungeon_level: level,
      type,
      base_att: ghost.att,
      base_mid: ghost.mid,
      base_def: ghost.def,
    };
  }

  private shuffle<T>(arr: T[]): T[] {
    return [...arr].sort(() => 0.5 - Math.random());
  }

  /**
   * Initialise le donjon en calculant dynamiquement les salles via les boss en BDD
   */
  public async startNewRun(level: string = 'NATIONAL_1'): Promise<void> {
    this.state.currentLevel = level;
    this.state.currentRoomNumber = 1;
    this.state.isCompleted = false;

    // 1. Récupération du pool complet depuis Supabase
    const { data: pool, error } = await this.supabaseService.client
      .from('teams_database')
      .select('*')
      .eq('dungeon_level', level);

    if (error || !pool || pool.length === 0) {
      console.error("Erreur lors de la récupération du pool d'équipes:", error);
      return;
    }

    // 2. Récupération des équipes "fantômes" des joueurs pour ce donjon
    const ghosts = await this.ghostService.getGhostsForDungeon(level);
    const normalGhosts = ghosts
      .filter((g) => !g.completed)
      .map((g) => this.ghostToEnemy(g, 'NORMAL', level));
    const bossGhosts = ghosts.filter((g) => g.completed);

    // 3. Réservoirs par défaut (BDD)
    const defaultNormals = pool.filter((t) => t.type === 'NORMAL');
    const defaultMids = pool.filter((t) => t.type === 'MID_BOSS');
    const defaultFinals = pool.filter((t) => t.type === 'FINAL_BOSS');

    // Le nombre de salles reste défini par les boss par défaut de la BDD
    const midSlots = defaultMids.length;
    const finalSlots = defaultFinals.length;

    // 4. Pool normal = équipes par défaut + fantômes ayant perdu (mélangés)
    this.state.normalPool = this.shuffle([...defaultNormals, ...normalGhosts]);

    // 5. Boss : les fantômes vainqueurs sont des CANDIDATS, sans changer le nombre de salles
    const midCandidates = this.shuffle([
      ...defaultMids,
      ...bossGhosts.map((g) => this.ghostToEnemy(g, 'MID_BOSS', level)),
    ]);
    const finalCandidates = this.shuffle([
      ...defaultFinals,
      ...bossGhosts.map((g) => this.ghostToEnemy(g, 'FINAL_BOSS', level)),
    ]);

    const midPicks = midCandidates.slice(0, midSlots);
    const finalPicks = finalCandidates.slice(0, finalSlots);

    // On met les MID_BOSS en premier, et on termine TOUJOURS par le FINAL_BOSS
    this.state.bossRoute = [...midPicks, ...finalPicks];
    this.state.totalRooms = this.state.bossRoute.length;
  }

  /**
   * Appelé par le MapComponent lorsque le joueur bat le Boss de la pièce actuelle (I3)
   */
  public nextRoom(): void {
    if (this.state.currentRoomNumber < this.state.totalRooms) {
      this.state.currentRoomNumber++;
    } else {
      this.state.isCompleted = true;
    }
  }
}
