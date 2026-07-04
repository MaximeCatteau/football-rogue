import { Pipe, PipeTransform } from '@angular/core';

/**
 * Convertit une note de prestige (0.5 à 5) en tableau de 5 symboles d'étoiles :
 *  '★' = étoile pleine, '½' = demi-étoile, '☆' = étoile vide.
 *
 * Utilisé partout où l'on affiche du prestige / une difficulté
 * (effectif, draft, championnats), avec un *ngFor + ngClass côté template.
 *
 * Exemple : {{ 4.5 | stars }} -> ['★','★','★','★','½']
 */
@Pipe({
  name: 'stars',
  standalone: true,
})
export class StarsPipe implements PipeTransform {
  transform(prestige: number | null | undefined): string[] {
    const value = prestige ?? 0;
    const stars: string[] = [];

    const fullStars = Math.floor(value);
    const hasHalf = value % 1 !== 0;

    for (let i = 0; i < fullStars; i++) stars.push('★');
    if (hasHalf) stars.push('½');
    while (stars.length < 5) stars.push('☆');

    return stars;
  }
}
