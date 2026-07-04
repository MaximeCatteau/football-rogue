import { Component, OnInit, OnDestroy, HostListener } from '@angular/core';
import { SquadService } from '../../services/squad.service';
import {
  MatchEngineService,
  Opponent,
} from '../../services/match-engine.service';
import { CommonModule } from '@angular/common';
import { DraftService } from '../../services/draft.service';
import { DungeonService } from '../../services/dungeon.service';
import { PlayerdexService } from '../../services/playerdex.service';
import { GhostService } from '../../services/ghost.service';
import { StarsPipe } from '../../shared/stars.pipe';
import { Player } from '../../models/player';
import {
  CHAMPIONSHIPS,
  Championship,
} from '../../shared/championships';
import { environment } from '../../../environments/environment';

// Interface pour la structure de ta carte
export interface MapNode {
  id: string;
  type: string;
  label: string;
  accessibleFrom: string[];
  opponent?: Opponent;
}

@Component({
  selector: 'app-map',
  templateUrl: './map.component.html',
  styleUrls: ['./map.component.css'],
  standalone: true, // <-- Si cette ligne est présente
  imports: [
    CommonModule, // <-- AJOUTE CET IMPORT ICI (contient ngClass, ngIf, ngFor)
    StarsPipe,
  ],
})
export class MapComponent implements OnInit, OnDestroy {
  // 1. États liés à la navigation sur la Map
  public grid: MapNode[][] = [];
  public currentPosition: string = 'A3';
  public pathHistory: string[] = ['A3'];

  // 2. Gestion des Fenêtres Pop-up (Modals)
  public activeEvent: MapNode | null = null;
  public eventResolved: boolean = false;

  // 2bis. Fin de parcours : tout le donjon a été nettoyé (écran de victoire)
  public dungeonCompleted: boolean = false;

  // 2bis². Modale de récompense d'étage (attribution d'un point de stat)
  public showProgression: boolean = false;

  // Outils de test : visibles uniquement hors production
  public readonly showDebug = !environment.production;

  // 2ter. État de l'événement Transfert Premium
  public premiumPlayer: Player | null = null;
  public isLoadingTransfer: boolean = false;
  public transferReplacementMode: boolean = false;

  // 3. Injection des Services Métiers
  constructor(
    public squadService: SquadService,
    public matchService: MatchEngineService,
    public draftService: DraftService,
    public dungeonService: DungeonService,
    private playerdexService: PlayerdexService,
    private ghostService: GhostService,
  ) {}

  async ngOnInit(): Promise<void> {
    // On mémorise l'équipe draftée : elle sera restaurée si le joueur perd un match
    this.squadService.saveStartingSquad();
    // On charge les équipes du championnat sélectionné depuis Supabase
    await this.dungeonService.startNewRun(this.draftService.selectedDungeonLevel);
    // Une fois le pool dispo, on génère le visuel
    this.generateDynamicMap();
  }

  ngOnDestroy(): void {
    // Sécurité : On coupe le chronomètre si le joueur quitte le composant
    this.matchService.clearEngine();
  }

  /**
   * RACCOURCI CLAVIER : La touche "R" relance instantanément la run
   * (retour à la première case A3 du donjon, salle 1).
   */
  @HostListener('window:keydown', ['$event'])
  public handleKeyboard(event: KeyboardEvent): void {
    // On ignore si l'utilisateur tape dans un champ de saisie
    const target = event.target as HTMLElement;
    if (
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
    ) {
      return;
    }

    if (event.key === 'r' || event.key === 'R') {
      event.preventDefault();
      this.resetRun();
    }
  }

  /**
   * NAVIGATION : Gère le déplacement du joueur sur un nouveau nœud
   */
  public selectNode(node: MapNode): void {
    if (this.isNodeSelectable(node)) {
      this.currentPosition = node.id;
      this.pathHistory.push(node.id);
      this.eventResolved = false;

      // Si c'est un match, on prépare le terrain dans le moteur de simulation
      if (node.type === 'match' || node.type === 'boss') {
        this.matchService.clearEngine();
        this.matchService.matchOpponent =
          node.opponent || this.matchService.generateOpponent(node.id);
      }

      // Si c'est un transfert premium, on va chercher la recrue proposée
      if (node.type === 'transfer_premium') {
        this.loadPremiumPlayer();
      }

      // On ouvre la fenêtre correspondante
      this.activeEvent = node;
    }
  }

  /**
   * TRANSFERT : Charge la recrue premium proposée pour cet événement.
   */
  private async loadPremiumPlayer(): Promise<void> {
    this.premiumPlayer = null;
    this.transferReplacementMode = false;
    this.isLoadingTransfer = true;
    this.premiumPlayer = await this.draftService.getPremiumTransferPlayer();
    this.isLoadingTransfer = false;
  }

  /**
   * TRANSFERT : Le joueur décide de recruter -> on passe au choix du remplaçant.
   */
  public recruitPremium(): void {
    if (!this.premiumPlayer) return;
    this.transferReplacementMode = true;
  }

  /**
   * TRANSFERT : Liste des joueurs de l'effectif au même poste que la recrue.
   */
  public replaceableSquadPlayers(): Player[] {
    if (!this.premiumPlayer) return [];
    return this.squadService.squad.filter(
      (p) => p.position === this.premiumPlayer!.position,
    );
  }

  /**
   * TRANSFERT : Confirme le remplacement d'un joueur par la recrue.
   * (Met à jour ATT/MIL/DEF mais pas le collectif, via SquadService.)
   */
  public confirmReplacement(playerOut: Player): void {
    if (!this.premiumPlayer) return;
    this.playerdexService.applyUpgrades(this.premiumPlayer); // base + progression
    this.playerdexService.markEncountered(this.premiumPlayer); // recruté = rencontré
    this.squadService.replacePlayer(playerOut, this.premiumPlayer);
    this.eventResolved = true;
    this.closeEventModal();
  }

  /**
   * TRANSFERT : Revient à l'écran de présentation de la recrue.
   */
  public cancelReplacement(): void {
    this.transferReplacementMode = false;
  }

  /**
   * TRANSFERT : Le joueur refuse la recrue -> on garde l'équipe et on poursuit.
   */
  public declineTransfer(): void {
    this.eventResolved = true;
    this.closeEventModal();
  }

  /**
   * NAVIGATION : Règles de déplacement (Le nœud est-il débloqué ?)
   */
  public isNodeSelectable(node: MapNode): boolean {
    if (this.currentPosition === node.id) return false;
    return node.accessibleFrom.includes(this.currentPosition);
  }

  public isNodeVisited(nodeId: string): boolean {
    return this.pathHistory.includes(nodeId);
  }

  /**
   * ACTION : Lance la boucle de match temporelle hébergée dans le service
   */
  public launchMatch(): void {
    if (this.matchService.matchOpponent) {
      this.matchService.startMatchSimulation(this.matchService.matchOpponent);
    }
  }

  /**
   * ACTION : Déclenche l'entraînement d'attaque (+1 ATT à tout le Onze)
   */
  public triggerExerciseFrappes(): void {
    if (this.eventResolved) return;
    this.squadService.boostSector('att');
    this.eventResolved = true;
  }

  /**
   * ACTION : Déclenche l'entraînement de possession (+1 MIL à tout le Onze)
   */
  public triggerExerciceMid(): void {
    if (this.eventResolved) return;
    this.squadService.boostSector('mid');
    this.eventResolved = true;
  }

  /**
   * ACTION : Déclenche l'entraînement de défense (+1 DEF à tout le Onze)
   */
  public triggerExerciceDef(): void {
    if (this.eventResolved) return;
    this.squadService.boostSector('def');
    this.eventResolved = true;
  }

  /**
   * ACTION : Déclenche l'entraînement collectif (+1% Collectif permanent)
   */
  public triggerEntrainementCollectif(): void {
    if (this.eventResolved) return;
    this.squadService.boostChemistryBonus(1);
    this.eventResolved = true;
  }

  /**
   * VICTOIRE : Appelé quand un match (ou un boss) est gagné/nul et que le
   * joueur valide. Pour un match normal on continue d'explorer la même salle ;
   * pour un boss on ouvre la modale de récompense (point de progression) avant
   * d'avancer dans le donjon.
   */
  public onMatchWon(): void {
    // Match classique : on reprend simplement la route sur la même carte
    if (this.activeEvent?.type !== 'boss') {
      this.closeEventModal();
      return;
    }

    // Boss battu : étage vaincu -> on ouvre la modale de progression.
    // La progression dans le donjon se fera après l'attribution du point.
    this.matchService.clearEngine();
    this.closeEventModal();
    this.showProgression = true;
  }

  /**
   * PROGRESSION : Attribue +1 point de stat à un joueur de l'effectif, puis
   * poursuit la progression du donjon (salle suivante ou victoire finale).
   */
  public applyProgression(player: Player, stat: 'att' | 'mid' | 'def'): void {
    // Bonus permanent (persisté pour les prochaines runs), dans la limite du cap
    const applied = this.playerdexService.addPlayerUpgrade(player, stat);
    if (!applied) return; // joueur déjà au plafond

    // Effet immédiat sur l'effectif courant (et l'instantané de départ)
    this.squadService.applyPermanentStat(player, stat);

    this.showProgression = false;
    this.advanceAfterBoss();
  }

  /** Améliorations encore attribuables à ce joueur (budget = prestige × 10). */
  public remainingPoints(player: Player): number {
    return this.playerdexService.getRemainingUpgradePoints(player);
  }

  /** Vrai si au moins un joueur de l'effectif a encore du budget. */
  public get canAllocateAny(): boolean {
    return this.squadService.squad.some((p) => this.remainingPoints(p) > 0);
  }

  /** Championnat en cours (d'après le donjon chargé). */
  public get currentChampionship(): Championship | undefined {
    return CHAMPIONSHIPS.find(
      (c) => c.id === this.dungeonService.state.currentLevel,
    );
  }

  /** Championnat débloqué par la victoire (le suivant), s'il existe. */
  public get nextChampionship(): Championship | null {
    const current = this.currentChampionship;
    if (!current) return null;
    return CHAMPIONSHIPS.find((c) => c.order === current.order + 1) ?? null;
  }

  /** Aucun joueur ne peut plus progresser : on passe la récompense. */
  public skipProgression(): void {
    this.showProgression = false;
    this.advanceAfterBoss();
  }

  /**
   * Fait avancer le donjon après un boss : salle suivante (carte fraîche)
   * ou écran de victoire si le donjon est terminé.
   */
  /**
   * DEBUG/TEST : Gagne instantanément le donjon (saute toutes les salles).
   * Déclenche la même logique que battre le boss final (trophée, capture, fantôme).
   */
  public debugWinDungeon(): void {
    this.matchService.clearEngine();
    this.closeEventModal();
    // On se place sur la dernière salle pour que advanceAfterBoss marque le donjon terminé
    this.dungeonService.state.currentRoomNumber =
      this.dungeonService.state.totalRooms;
    this.advanceAfterBoss();
  }

  private advanceAfterBoss(): void {
    this.dungeonService.nextRoom();

    if (this.dungeonService.state.isCompleted) {
      // Trophée : le championnat est remporté (débloque le niveau suivant)
      this.playerdexService.addTrophy(this.dungeonService.state.currentLevel);
      // Playerdex : tout l'effectif vainqueur est désormais "capturé"
      this.playerdexService.markSquadCaptured(this.squadService.squad);
      // Fantôme : l'équipe gagnante devient un boss candidat pour ce donjon
      this.recordGhostResult(true);
      this.dungeonCompleted = true;
      return;
    }

    // Salle suivante : on repart du départ avec une carte fraîche
    // (generateDynamicMap lit currentRoomNumber pour piocher le bon boss)
    this.currentPosition = 'A3';
    this.pathHistory = ['A3'];
    this.eventResolved = false;
    this.generateDynamicMap();
  }

  /**
   * DÉFAITE : Le joueur a perdu un match. On enregistre son équipe comme
   * fantôme "normal" à la salle atteinte, puis on relance la run.
   */
  public onMatchLost(): void {
    this.recordGhostResult(false);
    this.resetRun();
  }

  /**
   * Enregistre l'équipe courante comme fantôme pour ce donjon.
   * completed=false -> équipe normale (défaite) ; true -> boss (donjon terminé).
   */
  private recordGhostResult(completed: boolean): void {
    const squad = this.squadService.squad;
    if (squad.length === 0) return;

    const avgPrestige =
      Math.round(
        (squad.reduce((sum, p) => sum + (p.prestige ?? 0), 0) / squad.length) *
          2,
      ) / 2;

    this.ghostService.recordResult({
      dungeonLevel: this.dungeonService.state.currentLevel,
      floor: this.dungeonService.state.currentRoomNumber,
      completed,
      prestige: avgPrestige,
      att: this.squadService.teamStats.attack,
      mid: this.squadService.teamStats.midfield,
      def: this.squadService.teamStats.defense,
    });
  }

  /**
   * ACTION ROGUE-LIKE : Game Over ! Remise à zéro totale de la run
   */
  public async resetRun(): Promise<void> {
    this.currentPosition = 'A3';
    this.pathHistory = ['A3'];
    this.dungeonCompleted = false;
    this.showProgression = false;

    // On nettoie les deux services métiers
    this.squadService.resetSquadToDefault();
    this.matchService.clearEngine();

    // On relance entièrement le donjon (retour salle 1 + nouveau tirage des boss)
    await this.dungeonService.startNewRun(this.draftService.selectedDungeonLevel);

    // On recrée un univers tout neuf
    this.generateDynamicMap();
    this.closeEventModal();
  }

  /**
   * MODAL : Fermeture et retour au jeu sur la carte
   */
  public closeEventModal(): void {
    this.activeEvent = null;
    // Nettoyage de l'état du transfert premium
    this.premiumPlayer = null;
    this.isLoadingTransfer = false;
    this.transferReplacementMode = false;
  }

  /**
   * UTILITAIRE : Tirage au sort d'un événement de case
   */
  private getRandomEvent(): { type: string; label: string } {
    const events = [
      { type: 'match', label: '⚽ Match de Ligue' },
      { type: 'train_att', label: '🎯 Exercice Frappes' },
      { type: 'train_mid', label: '📍 Exercices de possession' },
      { type: 'train_def', label: '💪 Exercices de défense' },
      { type: 'train_team', label: "🤝 Cohésion d'Équipe" },
      { type: 'transfer_premium', label: '💎 Transfert Premium' },
    ];
    return events[Math.floor(Math.random() * events.length)];
  }

  /**
   * CARTE : Générateur du squelette en Losange (9 étages) lié au pool de données Supabase
   */
  private generateDynamicMap(): void {
    const template = [
      [{ id: 'A3', type: 'start', label: '🏁 Départ', accessibleFrom: [] }],
      [
        { id: 'B2', type: '', label: '', accessibleFrom: ['A3'] },
        { id: 'B4', type: '', label: '', accessibleFrom: ['A3'] },
      ],
      [
        { id: 'C1', type: '', label: '', accessibleFrom: ['B2'] },
        { id: 'C3', type: '', label: '', accessibleFrom: ['B2', 'B4'] },
        { id: 'C5', type: '', label: '', accessibleFrom: ['B4'] },
      ],
      [
        { id: 'D1', type: '', label: '', accessibleFrom: ['C1'] },
        { id: 'D2', type: '', label: '', accessibleFrom: ['C1', 'C3'] },
        { id: 'D4', type: '', label: '', accessibleFrom: ['C3', 'C5'] },
        { id: 'D5', type: '', label: '', accessibleFrom: ['C5'] },
      ],
      [
        { id: 'E1', type: '', label: '', accessibleFrom: ['D1', 'D2'] },
        { id: 'E3', type: '', label: '', accessibleFrom: ['D2', 'D4'] },
        { id: 'E5', type: '', label: '', accessibleFrom: ['D4', 'D5'] },
      ],
      [
        { id: 'F1', type: '', label: '', accessibleFrom: ['E1'] },
        { id: 'F2', type: '', label: '', accessibleFrom: ['E1', 'E3'] },
        { id: 'F4', type: '', label: '', accessibleFrom: ['E3', 'E5'] },
        { id: 'F5', type: '', label: '', accessibleFrom: ['E5'] },
      ],
      [
        { id: 'G1', type: '', label: '', accessibleFrom: ['F1', 'F2'] },
        { id: 'G3', type: '', label: '', accessibleFrom: ['F2', 'F4'] },
        { id: 'G5', type: '', label: '', accessibleFrom: ['F4', 'F5'] },
      ],
      [
        { id: 'H2', type: '', label: '', accessibleFrom: ['G1', 'G3'] },
        { id: 'H4', type: '', label: '', accessibleFrom: ['G3', 'G5'] },
      ],
      [
        {
          id: 'I3',
          type: 'boss',
          label: '👑 BOSS DE SALLE',
          accessibleFrom: ['H2', 'H4'],
        },
      ],
    ];

    const totalMaxRows = template.length - 1;

    // 1. Extraction des sous-pools d'équipes chargés depuis Supabase par le DungeonService
    const normalTeams = this.dungeonService.state.normalPool.filter(
      (t) => t.type === 'NORMAL',
    );

    // 2. Reconstruction de la grille en associant les vrais clubs
    this.grid = template.map((row, idx) => {
      const totalRooms = this.dungeonService.state.totalRooms;
      const currentRoom = this.dungeonService.state.currentRoomNumber;

      // CAS MULTIPLE 1 : Étage Final -> Le Boss (Ligne index 8)
      if (idx === template.length - 1) {
        return row.map((node) => {
          // On récupère le boss pré-attribué à cette salle (indexé à 0, donc room - 1)
          const assignedBoss =
            this.dungeonService.state.bossRoute[currentRoom - 1];

          // Sécurité au cas où la BDD n'a pas de boss
          const bossTeam = assignedBoss || {
            name: 'Staff Technique',
            base_att: 40,
            base_mid: 40,
            base_def: 40,
            type: 'MID_BOSS',
          };

          // Formule exacte du collectif demandée : 100 / totalRooms * currentRoom
          const bossChemistryCap = Math.round((100 / totalRooms) * currentRoom);

          return {
            ...node,
            label:
              bossTeam.type === 'FINAL_BOSS'
                ? '👑 BOSS FINAL DU DONJON'
                : `👑 BOSS DE LA SALLE ${currentRoom}`,
            opponent: {
              name: bossTeam.name,
              att: Math.round(bossTeam.base_att),
              mid: Math.round(bossTeam.base_mid),
              def: Math.round(bossTeam.base_def),
              gk: Math.round(bossTeam.base_def),
              chemistry: bossChemistryCap, // Salle 1: 20% | Salle 2: 40% ... Salle 5: 100%
            },
          };
        }) as MapNode[];
      }

      // CAS MULTIPLE 2 : Étage Initial -> Le Départ (Ligne index 0)
      if (idx === 0) {
        return row as MapNode[];
      }

      // CAS MULTIPLE 3 : Les étages intermédiaires (Lignes index 1 à 7)
      return row.map((node) => {
        // On tire au sort l'événement de la case (Match, Entraînement Attaque, Cohésion)
        const randomEvt = this.getRandomEvent();

        const populatedNode: MapNode = {
          id: node.id,
          type: randomEvt.type,
          label: randomEvt.label,
          accessibleFrom: node.accessibleFrom,
        };

        // Si l'événement tiré au sort est un match, on injecte un club du pool
        if (randomEvt.type === 'match') {
          // On pioche un club normal au hasard (ex: Versailles, Orléans...)
          const randomTeam = normalTeams[
            Math.floor(Math.random() * normalTeams.length)
          ] || {
            name: 'Club Local',
            base_att: 33,
            base_mid: 33,
            base_def: 33,
          };

          // Collectif du boss de la salle (ex. salle 1/5 -> 20%, salle 5/5 -> 100%)
          const bossChemistry = Math.round((100 / totalRooms) * currentRoom);

          // Règle : collectif adverse = collectif du boss − nombre de lignes + ligne du nœud.
          // Les clubs intermédiaires sont donc toujours sous le boss, et plus on monte
          // dans l'arbre (idx faible) plus le collectif baisse.
          // Ex. boss salle 1 = 20%, nœud ligne F (idx 5) sur 8 lignes -> 20 − 8 + 5 = 17%.
          const finalChemistry = Math.max(
            5,
            bossChemistry - totalMaxRows + idx,
          );

          // Statistiques : on utilise directement les valeurs de la base (pas de calcul dynamique).
          populatedNode.opponent = {
            name: randomTeam.name,
            att: randomTeam.base_att,
            mid: randomTeam.base_mid,
            def: randomTeam.base_def,
            gk: randomTeam.base_def,
            chemistry: finalChemistry,
          };
        }

        return populatedNode;
      });
    });
  }
}
