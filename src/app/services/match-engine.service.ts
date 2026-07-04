import { Injectable } from '@angular/core';
import { SquadService } from './squad.service';

export interface Opponent {
  name: string;
  def: number;
  mid: number;
  att: number;
  gk: number;
  chemistry: number;
}

@Injectable({
  providedIn: 'root',
})
export class MatchEngineService {
  // Variables d'état du match en cours (Lues en direct par le HTML)
  public matchOpponent: Opponent | null = null;
  public matchTimer: number = 0;
  public myScore: number = 0;
  public opponentScore: number = 0;
  public matchLogs: string[] = [];
  public isMatchFinished: boolean = false;

  // Nombre de grosses occasions créées par notre équipe pendant le match
  public myBigChances: number = 0;

  private matchIntervalId: any = null;

  // On injecte le SquadService pour pouvoir lire nos statistiques réelles et notre collectif
  constructor(private squadService: SquadService) {}

  /**
   * ALGORITHME : Génère un adversaire équilibré selon l'étage de la case (A=1, B=2...)
   */
  public generateOpponent(nodeId: string): Opponent {
    const rowLetter = nodeId.charAt(0);
    const floor = rowLetter.charCodeAt(0) - 64; // A=1, B=2, C=3...

    let opponentName = '';
    let maxStat = 0;
    let chemistry = 0;

    if (nodeId === 'I3' || floor === 9) {
      opponentName = '👑 Real Madrid (BOSS)';
      maxStat = 20 + 9; // 69 max
      chemistry = 20; // 30% fixe
    } else {
      const names = [
        'FC Relégation',
        'Olympique Cyber',
        'Sporting Angular',
        'Red Star JS',
        'Union Standard CSS',
      ];
      opponentName =
        names[Math.floor(Math.random() * names.length)] + ` (Lvl ${floor})`;
      maxStat = 20 + floor;
      chemistry = 20 + floor;
    }

    const getRandomStat = (max: number) => max - Math.floor(Math.random() * 5);

    return {
      name: opponentName,
      def: getRandomStat(maxStat),
      mid: getRandomStat(maxStat),
      att: getRandomStat(maxStat),
      gk: getRandomStat(maxStat),
      chemistry: chemistry,
    };
  }

  /**
   * MOTEUR DE MATCH : Initialise et lance la simulation temporelle du match
   */
  public startMatchSimulation(opponent: Opponent): void {
    // 1. Initialisation / Reset des données du match
    this.matchOpponent = opponent;
    this.matchTimer = 0;
    this.myScore = 0;
    this.opponentScore = 0;
    this.myBigChances = 0;
    this.matchLogs = ["🎬 Le coup d'envoi vient d'être donné !"];
    this.isMatchFinished = false;

    if (this.matchIntervalId) clearInterval(this.matchIntervalId);

    // 2. Calcul de nos statistiques effectives (Formule Approche 1)
    const myCoeff = 0.5 + this.squadService.teamStats.chemistry / 100;
    const myEffectiveMid = this.squadService.teamStats.midfield * myCoeff;
    const myEffectiveAtt = this.squadService.teamStats.attack * myCoeff;
    const myEffectiveDef = this.squadService.teamStats.defense * myCoeff;
    const keeper = this.squadService.squad.find((p) => p.position === 'G');
    const myEffectiveGk = (keeper?.def ?? 75) * myCoeff;

    // 3. Calcul des statistiques effectives de l'adversaire
    const oppCoeff = 0.5 + this.matchOpponent.chemistry / 100;
    const oppEffectiveMid = this.matchOpponent.mid * oppCoeff;
    const oppEffectiveAtt = this.matchOpponent.att * oppCoeff;
    const oppEffectiveDef = this.matchOpponent.def * oppCoeff;
    const oppEffectiveGk = this.matchOpponent.gk * oppCoeff;

    // 4. Lancement de la boucle (Toutes les 400ms = saut dans le temps)
    this.matchIntervalId = setInterval(() => {
      const timeJump = Math.floor(Math.random() * 5) + 1;
      this.matchTimer += timeJump;

      // Condition de fin de match
      if (this.matchTimer >= 90) {
        this.matchTimer = 90;
        clearInterval(this.matchIntervalId);
        this.endMatchSimulation();
        return;
      }

      // --- LOGIQUE BRUTE DU MATCH ---
      // Filtre d'action dangereuse : 35% de chance qu'une vraie occasion se crée
      if (Math.random() > 0.35) {
        if (Math.random() > 0.7) {
          this.matchLogs.unshift(
            `⏳ [${this.matchTimer}e] Phase de possession stérile au milieu de terrain...`,
          );
        }
        return;
      }

      // Détermination de la possession (Milieu)
      const myMidRoll = myEffectiveMid + (Math.random() * 30 - 15);
      const oppMidRoll = oppEffectiveMid + (Math.random() * 30 - 15);

      if (myMidRoll > oppMidRoll) {
        // TU ATTAQUES
        const myAttRoll = myEffectiveAtt + (Math.random() * 30 - 15);
        const oppDefRoll = oppEffectiveDef + (Math.random() * 30 - 15);

        if (myAttRoll > oppDefRoll) {
          // On a créé une vraie occasion de but
          this.myBigChances++;

          const shotSuccess =
            myEffectiveAtt - oppEffectiveGk + (Math.random() * 40 - 20);
          if (shotSuccess > 0 && Math.random() > 0.5) {
            this.myScore++;
            this.matchLogs.unshift(
              `⚽ [${this.matchTimer}e] BUT POUR NOUS ! Magnifique frappe qui termine au fond !`,
            );
          } else {
            this.matchLogs.unshift(
              `🧤 [${this.matchTimer}e] Grosse occasion ! Mais le gardien adverse dévie en corner.`,
            );
          }
        }
      } else {
        // L'ADVERSAIRE ATTAQUE
        const oppAttRoll = oppEffectiveAtt + (Math.random() * 30 - 15);
        const myDefRoll = myEffectiveDef + (Math.random() * 30 - 15);

        if (oppAttRoll > myDefRoll) {
          const oppShotSuccess =
            oppEffectiveAtt - myEffectiveGk + (Math.random() * 40 - 20);
          if (oppShotSuccess > 0 && Math.random() > 0.5) {
            this.opponentScore++;
            this.matchLogs.unshift(
              `🚨 [${this.matchTimer}e] BUT... L'attaquant adverse ajuste notre gardien à bout portant.`,
            );
          } else {
            this.matchLogs.unshift(
              `🛡️ [${this.matchTimer}e] Parade décisive de notre gardien qui bloque le ballon !`,
            );
          }
        }
      }
    }, 400);
  }

  /**
   * ARBITRAGE : Clôture le match et distribue les bonus/malus au SquadService
   */
  private endMatchSimulation(): void {
    this.isMatchFinished = true;

    if (this.myScore > this.opponentScore) {
      this.squadService.boostChemistryBonus(2); // +2% Collectif via le SquadService
      this.matchLogs.unshift(
        `🎉 [90e] FIN DU MATCH ! Victoire éclatante ! Vos joueurs gagnent en confiance (+2% Collectif).`,
      );
    } else if (this.myScore === this.opponentScore) {
      this.squadService.boostChemistryBonus(1); // +1% Collectif
      this.matchLogs.unshift(
        `🤝 [90e] FIN DU MATCH ! Score de parité. L'équipe progresse un peu (+1% Collectif).`,
      );
    } else {
      this.matchLogs.unshift(
        `💥 [90e] DÉFAITE CRITIQUE... Votre équipe est éliminée du tournoi. La run s'arrête ici.`,
      );
    }

    // --- BONUS DE PERFORMANCE (cumulables, indépendants du résultat) ---

    // Plus de 3 buts marqués -> +1 ATT à tout l'effectif
    if (this.myScore > 3) {
      this.squadService.boostSector('att');
      this.matchLogs.unshift(
        `🎯 [Bonus] Festival offensif (${this.myScore} buts) ! Tout l'effectif gagne +1 ATT.`,
      );
    }

    // Aucun but encaissé -> +1 DEF à tout l'effectif
    if (this.opponentScore === 0) {
      this.squadService.boostSector('def');
      this.matchLogs.unshift(
        `🛡️ [Bonus] Clean sheet ! Tout l'effectif gagne +1 DEF.`,
      );
    }

    // Au moins 3 grosses occasions créées -> +1 MIL à tout l'effectif
    if (this.myBigChances >= 3) {
      this.squadService.boostSector('mid');
      this.matchLogs.unshift(
        `📍 [Bonus] Maîtrise du jeu (${this.myBigChances} grosses occasions) ! Tout l'effectif gagne +1 MIL.`,
      );
    }
  }

  /**
   * SÉCURITÉ : Permet de couper le chrono si le composant est détruit ou fermé brutalement
   */
  public clearEngine(): void {
    if (this.matchIntervalId) {
      clearInterval(this.matchIntervalId);
    }
    this.matchOpponent = null;
    this.matchTimer = 0;
    this.myScore = 0;
    this.opponentScore = 0;
    this.myBigChances = 0;
    this.matchLogs = [];
    this.isMatchFinished = false;
  }
}
