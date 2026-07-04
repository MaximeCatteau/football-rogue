import { Injectable } from '@angular/core';
import { Player } from '../models/player';

export interface TeamStats {
  chemistry: number;
  defense: number;
  midfield: number;
  attack: number;
}

@Injectable({
  providedIn: 'root',
})
export class SquadService {
  // 1. Stockage brut des données de l'effectif (Onze de départ)
  public squad: Player[] = [
    {
      name: 'Lucas Chevalier',
      position: 'G',
      nationality: 'France',
      club: 'LOSC',
      prestige: 4,
      att: 10,
      mid: 15,
      def: 84,
    },
    {
      name: 'Bafodé Diakité',
      position: 'DEF',
      nationality: 'France',
      club: 'LOSC',
      prestige: 3,
      att: 42,
      mid: 58,
      def: 78,
    },
    {
      name: 'Alexsandro',
      position: 'DEF',
      nationality: 'Brésil',
      club: 'LOSC',
      prestige: 2.5,
      att: 30,
      mid: 45,
      def: 75,
    },
    {
      name: 'Jonathan Clauss',
      position: 'DEF',
      nationality: 'France',
      club: 'Nice',
      prestige: 3.5,
      att: 68,
      mid: 74,
      def: 76,
    },
    {
      name: 'Theo Hernandez',
      position: 'DEF',
      nationality: 'France',
      club: 'Milan',
      prestige: 4.5,
      att: 74,
      mid: 78,
      def: 81,
    },
    {
      name: 'Benjamin André',
      position: 'MIL',
      nationality: 'France',
      club: 'LOSC',
      prestige: 3,
      att: 55,
      mid: 79,
      def: 77,
    },
    {
      name: 'Zinedine Zidane',
      position: 'MIL',
      nationality: 'France',
      club: 'Légende',
      prestige: 5,
      att: 88,
      mid: 95,
      def: 65,
    },
    {
      name: 'Angel Gomes',
      position: 'MIL',
      nationality: 'Angleterre',
      club: 'LOSC',
      prestige: 4,
      att: 65,
      mid: 81,
      def: 52,
    },
    {
      name: 'Edon Zhegrova',
      position: 'MIL',
      nationality: 'Kosovo',
      club: 'LOSC',
      prestige: 4,
      att: 79,
      mid: 75,
      def: 35,
    },
    {
      name: 'Jonathan David',
      position: 'ATT',
      nationality: 'Canada',
      club: 'LOSC',
      prestige: 4.5,
      att: 83,
      mid: 62,
      def: 38,
    },
    {
      name: 'Kylian Mbappé',
      position: 'ATT',
      nationality: 'France',
      club: 'Real Madrid',
      prestige: 5,
      att: 95,
      mid: 78,
      def: 36,
    },
  ];

  // 2. Statistiques globales exposées à l'application
  public teamStats: TeamStats = {
    chemistry: 0,
    defense: 0,
    midfield: 0,
    attack: 0,
  };

  // 3. Bonus accumulés via les événements de la Map (Rogue-like)
  public trainingChemistryBonus: number = 0;

  // 4. Instantané de l'équipe au début de la run (restaurée en cas de défaite)
  private startingSquad: Player[] = [];

  // 5. Décalage qui annule l'impact des transferts sur le collectif (collectif figé)
  private transferChemistryOffset: number = 0;

  constructor() {
    // On initialise les calculs dès que le service est injecté
    this.recalculateAllStats();
  }

  /**
   * Centralise le déclenchement de tous les calculs algorithmiques
   */
  public recalculateAllStats(): void {
    this.recalculateTeamStats();
    this.recalculateChemistry();
  }

  /**
   * Calcule la part STRUCTURELLE du collectif (base 1%/joueur + synergies
   * nationalité/club), sans le bonus d'entraînement ni l'offset de transfert.
   */
  private computeStructuralChemistry(): number {
    const totalPlayers = this.squad.length;
    if (totalPlayers === 0) return 0;

    // Règle 1 : Base de 1% par joueur présent
    let chemistry = totalPlayers;

    const nationalityCounts: { [key: string]: number } = {};
    const clubCounts: { [key: string]: number } = {};

    this.squad.forEach((player) => {
      if (player.nationality) {
        nationalityCounts[player.nationality] =
          (nationalityCounts[player.nationality] || 0) + 1;
      }
      if (player.club) {
        clubCounts[player.club] = (clubCounts[player.club] || 0) + 1;
      }
    });

    // Règle 2 : Nationalités identiques (+1% par joueur supplémentaire : N - 1)
    Object.values(nationalityCounts).forEach((count) => {
      if (count >= 2) chemistry += count - 1;
    });

    // Règle 3 : Clubs identiques (+1% par joueur supplémentaire : N - 1)
    Object.values(clubCounts).forEach((count) => {
      if (count >= 2) chemistry += count - 1;
    });

    return chemistry;
  }

  /**
   * ALGORITHME : Calcule le collectif (Chemistry).
   * = structurel + bonus d'entraînement + offset de transfert (qui gèle l'impact
   * des transferts), borné entre 0 et 100 %.
   */
  private recalculateChemistry(): void {
    if (this.squad.length === 0) {
      this.teamStats.chemistry = 0;
      return;
    }

    const chemistry =
      this.computeStructuralChemistry() +
      this.trainingChemistryBonus +
      this.transferChemistryOffset;

    this.teamStats.chemistry = Math.max(0, Math.min(chemistry, 100));
  }

  /**
   * ALGORITHME : Calcule les moyennes de niveaux de l'équipe (DEF, MIL, ATT)
   */
  private recalculateTeamStats(): void {
    const totalPlayers = this.squad.length;
    if (totalPlayers === 0) return;

    const totalAttack = this.squad.reduce((sum, p) => sum + p.att, 0);
    const totalMid = this.squad.reduce((sum, p) => sum + p.mid, 0);
    const totalDef = this.squad.reduce((sum, p) => sum + p.def, 0);

    this.teamStats.attack = Math.round(totalAttack / totalPlayers);
    this.teamStats.midfield = Math.round(totalMid / totalPlayers);
    this.teamStats.defense = Math.round(totalDef / totalPlayers);
  }

  /**
   * EFFET DE CASE : Applique un boost d'entraînement sur un secteur spécifique
   */
  public boostSector(sector: 'att' | 'mid' | 'def'): void {
    this.squad.forEach((player) => {
      player[sector] += 1;
    });
    this.recalculateAllStats();
  }

  /**
   * TRANSFERT : Remplace un joueur de l'effectif par une recrue.
   * Met à jour ATT/MIL/DEF mais NE touche PAS au collectif (volontairement).
   */
  public replacePlayer(playerOut: Player, playerIn: Player): void {
    const index = this.squad.indexOf(playerOut);
    if (index === -1) return;

    // On gèle le collectif : on mesure l'impact structurel du transfert et on
    // l'annule via l'offset, pour que le collectif ne bouge pas d'un pouce.
    const before = this.computeStructuralChemistry();
    this.squad[index] = playerIn;
    const after = this.computeStructuralChemistry();
    this.transferChemistryOffset += before - after;

    // Seules les moyennes de secteur sont mises à jour
    this.recalculateTeamStats();
  }

  /**
   * PROGRESSION : Applique +1 point permanent sur un secteur d'un joueur.
   * Met à jour le joueur dans l'effectif courant ET dans l'instantané de départ
   * (pour que le point soit conservé même après une défaite/restauration).
   */
  public applyPermanentStat(player: Player, sector: 'att' | 'mid' | 'def'): void {
    player[sector] += 1;

    if (player.id != null) {
      const snapshot = this.startingSquad.find((p) => p.id === player.id);
      if (snapshot) snapshot[sector] += 1;
    }

    this.recalculateTeamStats();
  }

  /**
   * EFFET DE CASE : Augmente le bonus de collectif permanent
   */
  public boostChemistryBonus(amount: number = 1): void {
    this.trainingChemistryBonus += amount;
    this.recalculateChemistry();
  }

  /**
   * Mémorise l'équipe de départ de la run (à appeler une fois la draft terminée).
   * On clone chaque joueur pour que les boosts/transferts ultérieurs n'altèrent
   * pas l'instantané.
   */
  public saveStartingSquad(): void {
    this.startingSquad = this.squad.map((player) => ({ ...player }));
  }

  /**
   * RESET DU SQUELETTE (En cas de défaite / Game Over)
   * Restaure l'équipe de départ mémorisée et remet les bonus à zéro.
   */
  public resetSquadToDefault(): void {
    if (this.startingSquad.length > 0) {
      this.squad = this.startingSquad.map((player) => ({ ...player }));
    }
    this.trainingChemistryBonus = 0;
    this.transferChemistryOffset = 0; // les transferts de la run précédente sont annulés
    this.recalculateAllStats();
  }
}
