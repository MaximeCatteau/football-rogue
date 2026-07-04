import { Injectable } from '@angular/core';

export type GameScreen =
  | 'HOME'
  | 'DRAFT'
  | 'MAP'
  | 'PLAYERDEX'
  | 'TROPHIES';

@Injectable({
  providedIn: 'root',
})
export class GameStateService {
  // L'application démarre toujours sur l'écran d'accueil
  public currentScreen: GameScreen = 'HOME';

  public changeScreen(screen: GameScreen): void {
    this.currentScreen = screen;
  }
}
