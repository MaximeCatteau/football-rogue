import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SupabaseService } from '../../services/supabase.service';
import {
  PlayerdexService,
  DexStatus,
  StatUpgrade,
} from '../../services/playerdex.service';
import { GameStateService } from '../../services/game-state.service';
import { StarsPipe } from '../../shared/stars.pipe';
import { Player } from '../../models/player';

export type DexFilter = 'all' | 'unknown' | 'encountered' | 'captured';

@Component({
  selector: 'app-playerdex',
  standalone: true,
  imports: [CommonModule, StarsPipe],
  templateUrl: './playerdex.component.html',
  styleUrls: ['./playerdex.component.css'],
})
export class PlayerdexComponent implements OnInit {
  public players: Player[] = [];
  public isLoading = true;
  public filter: DexFilter = 'all';

  constructor(
    private supabaseService: SupabaseService,
    private playerdexService: PlayerdexService,
    private gameStateService: GameStateService,
  ) {}

  async ngOnInit(): Promise<void> {
    this.isLoading = true;
    const { data, error } = await this.supabaseService.client
      .from('players_database')
      .select('*');

    if (error) {
      console.error('Playerdex - chargement des joueurs :', error);
      this.players = [];
    } else {
      // Tri par poste (G, DEF, MIL, ATT) puis par prestige décroissant
      const order = ['G', 'DEF', 'MIL', 'ATT'];
      this.players = (data as Player[]).sort(
        (a, b) =>
          order.indexOf(a.position) - order.indexOf(b.position) ||
          (b.prestige ?? 0) - (a.prestige ?? 0),
      );
    }
    this.isLoading = false;
  }

  public getStatus(player: Player): DexStatus {
    return this.playerdexService.getStatus(player);
  }

  /** Bonus de progression permanents accumulés sur ce joueur. */
  public getUpgrade(player: Player): StatUpgrade {
    return this.playerdexService.getUpgrade(player.id);
  }

  /** Joueurs affichés selon le filtre actif. */
  public get filteredPlayers(): Player[] {
    if (this.filter === 'all') return this.players;
    return this.players.filter((p) => this.getStatus(p) === this.filter);
  }

  public setFilter(filter: DexFilter): void {
    this.filter = filter;
  }

  /** Nombre de joueurs dans un état donné (pour les compteurs des filtres). */
  public countOf(status: DexStatus): number {
    return this.players.filter((p) => this.getStatus(p) === status).length;
  }

  public get capturedCount(): number {
    return this.countOf('captured');
  }

  public goHome(): void {
    this.gameStateService.changeScreen('HOME');
  }
}
