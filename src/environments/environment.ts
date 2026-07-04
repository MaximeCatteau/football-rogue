// Configuration de développement (valeur par défaut).
// La version de production est substituée au build via "fileReplacements"
// dans angular.json (-> environment.prod.ts).
export const environment = {
  production: false,
  // Clé "publishable" (anon) Supabase : protégée par la RLS, donc exposable côté client.
  supabaseUrl: 'https://blgqbughfedtkiwqwxmh.supabase.co',
  supabaseKey: 'sb_publishable_34m0dUQooRhe-H-4LQw75g_qAo2fl8w',
};
