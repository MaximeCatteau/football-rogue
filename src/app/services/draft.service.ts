import { Injectable } from '@angular/core';
import { SquadService } from './squad.service';
import { SupabaseService } from './supabase.service';
import { PlayerdexService } from './playerdex.service';
import { Player } from '../models/player';
import { Championship, CHAMPIONSHIPS } from '../shared/championships';

@Injectable({
  providedIn: 'root',
})
export class DraftService {
  // États du tunnel de Draft
  public currentScreen:
    | 'CHAMPIONSHIP'
    | 'FORMATION'
    | 'CAPTAIN'
    | 'CARDS'
    | 'FINISHED' = 'CHAMPIONSHIP';
  public selectedChampionship: string = '';
  public selectedDungeonLevel: string = 'NATIONAL_1'; // dungeon_level du donjon en cours
  public minDraftPrestige: number = 0.5; // prestige min autorisé à la draft
  public maxDraftPrestige: number = 1.0; // prestige max autorisé à la draft
  public selectedFormation: string = '';

  public draftStep: number = 0; // De 0 à 10
  public positionsOrder: ('G' | 'DEF' | 'MIL' | 'ATT')[] = [];
  public currentOptions: Player[] = []; // Les 3 joueurs proposés au tour en cours
  public isLoadingCards: boolean = false;

  // Étape "capitaine" (débloquée si au moins un joueur capturé)
  public captainOptions: Player[] = [];
  public isLoadingCaptain: boolean = false;

  constructor(
    private squadService: SquadService,
    private supabaseService: SupabaseService,
    private playerdexService: PlayerdexService,
  ) {}

  /**
   * ÉTAPE 1 : Sélection du championnat
   */
  public selectChampionship(championship: Championship): void {
    this.selectedChampionship = championship.name;
    this.selectedDungeonLevel = championship.id;
    this.minDraftPrestige = championship.minDraftPrestige;
    this.maxDraftPrestige = championship.maxDraftPrestige;
    this.selectedFormation = ''; // on réaffiche le choix de formation
    this.currentScreen = 'FORMATION';
  }

  /**
   * ÉTAPE 2 : Sélection de la formation et génération de la feuille de route
   */
  public selectFormation(formation: string): void {
    this.selectedFormation = formation;
    this.draftStep = 0;
    this.squadService.squad = []; // On vide l'équipe active pour accueillir la draft

    this.positionsOrder = this.buildPositionsOrder(formation);

    // Si le joueur a débloqué le capitaine, on propose d'abord ce choix
    if (this.playerdexService.hasAnyCaptured()) {
      this.currentScreen = 'CAPTAIN';
      this.loadCaptainOptions();
    } else {
      this.currentScreen = 'CARDS';
      // On charge immédiatement les 3 premiers choix (les Gardiens)
      this.loadNextDraftOptions();
    }
  }

  /**
   * ÉTAPE 2bis : Charge la liste des joueurs capturés (options de capitaine).
   */
  private async loadCaptainOptions(): Promise<void> {
    this.isLoadingCaptain = true;
    this.captainOptions = [];

    const ids = this.playerdexService.getCapturedIds();
    if (ids.length === 0) {
      this.isLoadingCaptain = false;
      return;
    }

    const { data, error } = await this.supabaseService.client
      .from('players_database')
      .select('*')
      .in('id', ids);

    if (error || !data) {
      console.error('Erreur chargement capitaines:', error);
      this.isLoadingCaptain = false;
      return;
    }

    const players = data as Player[];
    // On applique les bonus permanents pour afficher/aligner les stats effectives
    players.forEach((p) => this.playerdexService.applyUpgrades(p));
    this.captainOptions = players.sort(
      (a, b) => (b.prestige ?? 0) - (a.prestige ?? 0),
    );

    this.isLoadingCaptain = false;
  }

  /**
   * ÉTAPE 2bis : Le joueur nomme un capitaine parmi ses joueurs capturés.
   * Le capitaine occupe un poste de son secteur ; on drafte les 10 restants.
   */
  public selectCaptain(captain: Player): void {
    // Bonus déjà appliqués au chargement des options
    this.squadService.squad.push(captain);
    this.playerdexService.markEncountered(captain);

    // Le capitaine consomme un slot de son poste dans la feuille de route
    const idx = this.positionsOrder.indexOf(captain.position);
    if (idx !== -1) this.positionsOrder.splice(idx, 1);

    this.squadService.recalculateAllStats();
    this.draftStep = 0;
    this.currentScreen = 'CARDS';
    this.loadNextDraftOptions();
  }

  /** Le joueur renonce au capitaine : draft classique des 11 postes. */
  public skipCaptain(): void {
    this.draftStep = 0;
    this.currentScreen = 'CARDS';
    this.loadNextDraftOptions();
  }

  /**
   * Construit la feuille de route des 11 choix (G puis DEF/MIL/ATT)
   * en fonction de la formation choisie.
   */
  private buildPositionsOrder(
    formation: string,
  ): ('G' | 'DEF' | 'MIL' | 'ATT')[] {
    const order: ('G' | 'DEF' | 'MIL' | 'ATT')[] = ['G']; // Choix 1 toujours le Gardien

    if (formation === '4-3-3') {
      for (let i = 0; i < 4; i++) order.push('DEF');
      for (let i = 0; i < 3; i++) order.push('MIL');
      for (let i = 0; i < 3; i++) order.push('ATT');
    } else if (formation === '4-5-1') {
      for (let i = 0; i < 4; i++) order.push('DEF');
      for (let i = 0; i < 5; i++) order.push('MIL');
      for (let i = 0; i < 1; i++) order.push('ATT');
    } else {
      // 4-4-2 par défaut
      for (let i = 0; i < 4; i++) order.push('DEF');
      for (let i = 0; i < 4; i++) order.push('MIL');
      for (let i = 0; i < 2; i++) order.push('ATT');
    }

    return order;
  }

  public async loadNextDraftOptions(): Promise<void> {
    if (this.draftStep >= this.positionsOrder.length) {
      this.currentScreen = 'FINISHED';
      return;
    }

    this.isLoadingCards = true;
    this.currentOptions = [];

    const currentPositionNeeded = this.positionsOrder[this.draftStep];
    // Intervalle de prestige autorisé selon le championnat
    const minPrestigeAllowed = this.minDraftPrestige;
    const maxPrestigeAllowed = this.maxDraftPrestige;

    // 1. On récupère TOUS les joueurs de ce poste (sans filtrer sur le prestige côté BDD)
    const { data, error } = await this.supabaseService.client
      .from('players_database')
      .select('*')
      .eq('position', currentPositionNeeded);

    if (error) {
      console.error('Erreur draft:', error);
      this.isLoadingCards = false;
      return;
    }

    if (data && data.length > 0) {
      // 2. On lit le prestige directement depuis la base (valeur stockée)
      const players = data as Player[];

      // 3. FILTRE 1 : On ne garde que les joueurs dans l'intervalle de prestige du Championnat
      const regionalPool = players.filter((player) => {
        const p = player.prestige ?? 0;
        return p >= minPrestigeAllowed && p <= maxPrestigeAllowed;
      });

      // 4. FILTRE 2 : On retire les clones (ceux déjà recrutés dans l'équipe)
      const existingNames = this.squadService.squad.map((p) => p.name);
      const availablePool = regionalPool.filter(
        (player) => !existingNames.includes(player.name),
      );

      // 5. Mélange et sélection des 3 cartes
      const shuffled = availablePool.sort(() => 0.5 - Math.random());
      this.currentOptions = shuffled.slice(0, 3) as Player[];

      // Filet de sécurité si le réservoir est vide
      if (this.currentOptions.length === 0 && regionalPool.length > 0) {
        this.currentOptions = regionalPool
          .sort(() => 0.5 - Math.random())
          .slice(0, 3) as Player[];
      }
    }

    this.isLoadingCards = false;
  }

  /**
   * ÉTAPE 5 : Le joueur clique sur une carte
   */
  public selectPlayer(player: Player): void {
    // Bonus permanents accumulés sur ce joueur (base + progression de donjon)
    this.playerdexService.applyUpgrades(player);
    // On pousse le joueur directement dans le SquadService
    this.squadService.squad.push(player);
    this.playerdexService.markEncountered(player); // Playerdex : recruté = rencontré
    this.squadService.recalculateAllStats(); // L'ATH se met à jour en temps réel

    this.draftStep++;

    if (this.draftStep < this.positionsOrder.length) {
      // On enchaîne sur le poste suivant
      this.loadNextDraftOptions();
    } else {
      // Draft terminée !
      this.currentScreen = 'FINISHED';
    }
  }

  /**
   * Réinitialise complètement l'état si on veut refaire une draft
   */
  public resetDraft(): void {
    this.currentScreen = 'CHAMPIONSHIP';
    this.selectedChampionship = '';
    this.selectedFormation = '';
    this.draftStep = 0;
    this.positionsOrder = [];
    this.currentOptions = [];
  }

  /**
   * SIMULATION DE TEST : Compose automatiquement un Onze complet en un clic.
   * Autonome : choisit une formation, vide l'effectif et tire 11 joueurs valides
   * sans dépendre d'une sélection préalable de formation.
   */
  public async autoDraft(formation: string = '4-4-2'): Promise<Player[]> {
    // 1. Mise en place d'un état de draft propre
    this.selectedFormation = formation;
    this.squadService.squad = []; // On repart d'un effectif vide
    this.positionsOrder = this.buildPositionsOrder(formation);
    this.currentScreen = 'CARDS';

    // 2. On parcourt chaque poste et on prend automatiquement la 1ère carte proposée
    for (
      this.draftStep = 0;
      this.draftStep < this.positionsOrder.length;
      this.draftStep++
    ) {
      await this.loadNextDraftOptions();

      if (this.currentOptions.length > 0) {
        const recruit = this.currentOptions[0];
        this.playerdexService.applyUpgrades(recruit);
        this.squadService.squad.push(recruit);
        this.playerdexService.markEncountered(recruit);
      }
    }

    // 3. Finalisation : stats globales + passage à l'état terminé
    this.squadService.recalculateAllStats();
    this.currentScreen = 'FINISHED';

    return this.squadService.squad;
  }

  /**
   * Prestige de référence du championnat en cours.
   */
  private getChampionshipPrestige(): number {
    return (
      CHAMPIONSHIPS.find((c) => c.id === this.selectedDungeonLevel)?.prestige ??
      0.5
    );
  }

  /**
   * TRANSFERT PREMIUM : Récupère un joueur de poste aléatoire dont le prestige
   * est supérieur d'un cran à celui du championnat (ou 5 si le championnat est
   * déjà à 4,5 ou plus). Renvoie null si la base ne renvoie rien.
   */
  public async getPremiumTransferPlayer(): Promise<Player | null> {
    // 1. Prestige cible
    const championshipPrestige = this.getChampionshipPrestige();
    const targetPrestige =
      championshipPrestige >= 4.5 ? 5 : championshipPrestige + 1;

    // 2. Poste tiré au hasard
    const positions: ('G' | 'DEF' | 'MIL' | 'ATT')[] = [
      'G',
      'DEF',
      'MIL',
      'ATT',
    ];
    const position = positions[Math.floor(Math.random() * positions.length)];

    // 3. Récupération de tous les joueurs de ce poste
    const { data, error } = await this.supabaseService.client
      .from('players_database')
      .select('*')
      .eq('position', position);

    if (error || !data || data.length === 0) {
      console.error('Erreur transfert premium:', error);
      return null;
    }

    // 4. On filtre sur la colonne "prestige" de la base
    const players = data as Player[];
    const exactPool = players.filter((p) => p.prestige === targetPrestige);

    if (exactPool.length > 0) {
      return exactPool[Math.floor(Math.random() * exactPool.length)];
    }

    // 5. Filet de sécurité : aucun joueur au prestige exact -> le plus proche
    return players.sort(
      (a, b) =>
        Math.abs(a.prestige - targetPrestige) -
        Math.abs(b.prestige - targetPrestige),
    )[0];
  }
}
