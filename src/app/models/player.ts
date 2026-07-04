// Postes : Gardien, Défenseur, Milieu, Attaquant
export type PlayerPosition = 'G' | 'DEF' | 'MIL' | 'ATT';

export type PlayerRarity = 'common' | 'rare' | 'epic' | 'legendary';

/**
 * Modèle unique d'un joueur, partagé par toute l'application
 * (effectif, draft, base de données Supabase `players_database`).
 */
export interface Player {
  id?: number; // Présent sur les lignes issues de Supabase
  name: string;
  position: PlayerPosition;
  nationality: string;
  club: string;
  prestige: number; // Étoiles actuelles -> définit le plafond de stats (prestige × 20)
  potentiel?: number; // Prestige maximal atteignable (futur centre d'entraînement)
  att: number; // Note d'attaque
  mid: number; // Note de milieu
  def: number; // Note de défense (= note globale pour un gardien)
  rarity?: PlayerRarity;
}
