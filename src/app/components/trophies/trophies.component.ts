import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { PlayerdexService } from '../../services/playerdex.service';
import { GameStateService } from '../../services/game-state.service';
import { CHAMPIONSHIPS, Championship } from '../../shared/championships';

@Component({
  selector: 'app-trophies',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './trophies.component.html',
  styleUrls: ['./trophies.component.css'],
})
export class TrophiesComponent {
  public readonly championships = CHAMPIONSHIPS;

  constructor(
    private playerdexService: PlayerdexService,
    private gameStateService: GameStateService,
  ) {}

  public count(champ: Championship): number {
    return this.playerdexService.getTrophyCount(champ.id);
  }

  /** Nombre total de titres remportés, tous championnats confondus. */
  public get totalTitles(): number {
    return this.championships.reduce((sum, c) => sum + this.count(c), 0);
  }

  public goHome(): void {
    this.gameStateService.changeScreen('HOME');
  }
}
