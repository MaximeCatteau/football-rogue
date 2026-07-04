import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { GameStateService } from '../../services/game-state.service';
import { DraftService } from '../../services/draft.service';
import { PlayerdexService } from '../../services/playerdex.service';
import { StarsPipe } from '../../shared/stars.pipe';
import {
  CHAMPIONSHIPS,
  Championship,
  previousChampionship,
} from '../../shared/championships';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, StarsPipe],
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.css'],
})
export class HomeComponent {
  public readonly championships = CHAMPIONSHIPS;

  constructor(
    private gameStateService: GameStateService,
    private draftService: DraftService,
    private playerdexService: PlayerdexService,
  ) {}

  /** Un championnat est débloqué si c'est le premier, ou si le précédent a été remporté. */
  public isUnlocked(champ: Championship): boolean {
    const previous = previousChampionship(champ);
    return previous === null || this.playerdexService.hasTrophy(previous.id);
  }

  /** Le championnat a-t-il déjà été remporté ? */
  public isWon(champ: Championship): boolean {
    return this.playerdexService.hasTrophy(champ.id);
  }

  /** Condition à remplir pour débloquer un championnat verrouillé. */
  public unlockCondition(champ: Championship): string {
    const previous = previousChampionship(champ);
    return previous ? `Gagner ${previous.name}` : '';
  }

  public startRun(champ: Championship): void {
    if (!this.isUnlocked(champ)) return;
    this.draftService.selectChampionship(champ);
    this.gameStateService.changeScreen('DRAFT');
  }
}
