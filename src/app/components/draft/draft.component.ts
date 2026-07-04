import { Component } from '@angular/core';
import { GameStateService } from '../../services/game-state.service';
import { DraftService } from '../../services/draft.service';
import { Player } from '../../models/player';
import { CommonModule } from '@angular/common';
import { StarsPipe } from '../../shared/stars.pipe';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-draft',
  templateUrl: './draft.component.html',
  standalone: true,
  imports: [CommonModule, StarsPipe],
  styleUrls: ['./draft.component.css'],
})
export class DraftComponent {
  // Outils de test : visibles uniquement hors production
  public readonly showDebug = !environment.production;

  constructor(
    public draftService: DraftService,
    private gameStateService: GameStateService,
  ) {}

  public onFormationSelected(formation: string): void {
    this.draftService.selectFormation(formation);
  }

  public onCaptainSelected(player: Player): void {
    this.draftService.selectCaptain(player);
  }

  public onSkipCaptain(): void {
    this.draftService.skipCaptain();
  }

  public onPlayerSelected(player: Player): void {
    this.draftService.selectPlayer(player);

    // Si la draft est validée au 11ème joueur, le service passe à 'FINISHED'
    if (this.draftService.currentScreen === 'FINISHED') {
      this.gameStateService.changeScreen('MAP');
    }
  }

  /**
   * Compose un Onze complet automatiquement (test) puis lance la run.
   */
  public async onAutoDraft(): Promise<void> {
    await this.draftService.autoDraft();

    if (this.draftService.currentScreen === 'FINISHED') {
      this.gameStateService.changeScreen('MAP');
    }
  }
}
