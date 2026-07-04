import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-auth',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './auth.component.html',
  styleUrls: ['./auth.component.css'],
})
export class AuthComponent {
  public mode: 'login' | 'signup' = 'login';
  public email = '';
  public password = '';
  public clubName = '';
  public error = '';
  public busy = false;

  constructor(private authService: AuthService) {}

  public setMode(mode: 'login' | 'signup'): void {
    this.mode = mode;
    this.error = '';
  }

  public async submit(): Promise<void> {
    this.error = '';

    if (!this.email || !this.password) {
      this.error = 'Email et mot de passe requis.';
      return;
    }
    if (this.mode === 'signup' && !this.clubName.trim()) {
      this.error = 'Choisissez un nom de club.';
      return;
    }

    this.busy = true;
    try {
      if (this.mode === 'login') {
        await this.authService.signIn(this.email, this.password);
      } else {
        const data = await this.authService.signUp(this.email, this.password);
        await this.authService.registerClub(
          this.clubName.trim(),
          data.user?.id,
        );
      }
      // En cas de succès, AppComponent bascule automatiquement sur le jeu.
    } catch (err: any) {
      this.error = err?.message ?? 'Une erreur est survenue.';
    } finally {
      this.busy = false;
    }
  }
}
