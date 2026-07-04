import { Component } from '@angular/core';
import { GameStateService, GameScreen } from './services/game-state.service';
import { AuthService } from './services/auth.service';
import { MapComponent } from './components/map/map.component';
import { DraftComponent } from './components/draft/draft.component';
import { HomeComponent } from './components/home/home.component';
import { PlayerdexComponent } from './components/playerdex/playerdex.component';
import { TrophiesComponent } from './components/trophies/trophies.component';
import { AuthComponent } from './components/auth/auth.component';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    CommonModule,
    HomeComponent,
    DraftComponent,
    MapComponent,
    PlayerdexComponent,
    TrophiesComponent,
    AuthComponent,
  ],
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css'],
})
export class AppComponent {
  public menuOpen = false;

  constructor(
    public gameStateService: GameStateService,
    public authService: AuthService,
  ) {}

  public async logout(): Promise<void> {
    this.menuOpen = false;
    await this.authService.signOut();
    this.gameStateService.changeScreen('HOME');
  }

  /**
   * Le menu burger n'est proposé que sur les écrans "hors run"
   * (accueil, catalogue) pour ne pas interrompre une partie en cours.
   */
  public get isMenuAvailable(): boolean {
    const screen = this.gameStateService.currentScreen;
    return screen === 'HOME' || screen === 'PLAYERDEX' || screen === 'TROPHIES';
  }

  public toggleMenu(): void {
    this.menuOpen = !this.menuOpen;
  }

  public navigate(screen: GameScreen): void {
    this.gameStateService.changeScreen(screen);
    this.menuOpen = false;
  }
}
