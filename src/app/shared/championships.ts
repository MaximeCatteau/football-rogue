/**
 * Définition des championnats (donjons) du jeu, dans leur ordre de progression.
 * `id` correspond au `dungeon_level` en base.
 */
export interface Championship {
  id: string; // dungeon_level (ex: 'NATIONAL_1')
  name: string; // nom court (ex: 'National 1')
  displayName: string; // titre affiché (ex: 'National 1 (France)')
  icon: string;
  description: string;
  prestige: number; // prestige de référence du championnat
  minDraftPrestige: number; // prestige min autorisé à la draft
  maxDraftPrestige: number; // prestige max autorisé à la draft
  difficulty: string;
  order: number; // position dans la progression (0 = premier)
}

export const CHAMPIONSHIPS: Championship[] = [
  {
    id: 'NATIONAL_1',
    name: 'National 1',
    displayName: 'National 1 (France)',
    icon: '⚽',
    description:
      'Idéal pour débuter. Vos adversaires ont un niveau local, mais attention aux pièges.',
    prestige: 0.5,
    minDraftPrestige: 0.5,
    maxDraftPrestige: 1.0,
    difficulty: 'Trivial',
    order: 0,
  },
  {
    id: 'LIGUE_2',
    name: 'Ligue 2 BKT',
    displayName: 'Ligue 2 BKT',
    icon: '🥈',
    description:
      "Le monde professionnel vous ouvre ses portes. Les tactiques de l'IA deviennent plus agressives.",
    prestige: 1,
    minDraftPrestige: 1,
    maxDraftPrestige: 1.5,
    difficulty: 'Facile',
    order: 1,
  },
  {
    id: 'LIGUE_1',
    name: "Ligue 1 McDonald's",
    displayName: "Ligue 1 McDonald's",
    icon: '🏆',
    description:
      "L'élite absolue. Affrontez les meilleurs clubs européens avec des effectifs légendaires.",
    prestige: 4,
    minDraftPrestige: 1.5,
    maxDraftPrestige: 5,
    difficulty: 'Difficile',
    order: 2,
  },
];

/** Le championnat qui précède celui-ci (null si c'est le premier). */
export function previousChampionship(
  champ: Championship,
): Championship | null {
  return CHAMPIONSHIPS.find((c) => c.order === champ.order - 1) ?? null;
}
