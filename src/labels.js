// Textes français pour les valeurs venues de l'API et de TVmaze. Une valeur inconnue
// s'affiche telle quelle (cf. `label`).
export const STATUS_LABELS = {
  watching: 'En cours',
  plan_to_watch: 'À voir',
  completed: 'Terminé',
  dropped: 'Abandonné',
}

export const STATUS_FILTERS = [
  ['watching', 'En cours'],
  ['plan_to_watch', 'À voir'],
  ['completed', 'Terminées'],
  ['dropped', 'Abandonnées'],
  ['all', 'Toutes'],
]

export const GENRES = {
  Action: 'action',
  Adult: 'adulte',
  Adventure: 'aventure',
  Anime: 'anime',
  Children: 'jeunesse',
  Comedy: 'comédie',
  Crime: 'policier',
  DIY: 'bricolage',
  Drama: 'drame',
  Espionage: 'espionnage',
  Family: 'famille',
  Fantasy: 'fantastique',
  Food: 'cuisine',
  History: 'histoire',
  Horror: 'horreur',
  Legal: 'judiciaire',
  Medical: 'médical',
  Music: 'musique',
  Mystery: 'mystère',
  Nature: 'nature',
  Romance: 'romance',
  'Science-Fiction': 'science-fiction',
  Sports: 'sport',
  Supernatural: 'surnaturel',
  Thriller: 'thriller',
  Travel: 'voyage',
  War: 'guerre',
  Western: 'western',
}

export const TYPES = {
  Animation: 'animation',
  'Award Show': 'remise de prix',
  Documentary: 'documentaire',
  'Game Show': 'jeu télévisé',
  News: 'information',
  'Panel Show': 'débat',
  Reality: 'téléréalité',
  Scripted: 'fiction',
  Sports: 'sport',
  'Talk Show': 'talk-show',
  Variety: 'variétés',
}

export const LANGUAGES = {
  Arabic: 'arabe',
  Chinese: 'chinois',
  Danish: 'danois',
  Dutch: 'néerlandais',
  English: 'anglais',
  Finnish: 'finnois',
  French: 'français',
  German: 'allemand',
  Hindi: 'hindi',
  Italian: 'italien',
  Japanese: 'japonais',
  Korean: 'coréen',
  Norwegian: 'norvégien',
  Polish: 'polonais',
  Portuguese: 'portugais',
  Russian: 'russe',
  Spanish: 'espagnol',
  Swedish: 'suédois',
  Turkish: 'turc',
}

export const AIR_STATUS = {
  Running: 'en cours de diffusion',
  Ended: 'terminées',
  'To Be Determined': 'à l’avenir incertain',
  'In Development': 'en développement',
}

export const label = (map, value) => map[value] ?? value

export function genreList(genres) {
  return (genres ?? []).map((g) => label(GENRES, g)).join(', ')
}

// « Saison 2, épisode 4 », avec des espaces insécables entre le mot et son nombre.
export function episodeLabel(season, episode) {
  return season == null ? 'Tout est vu' : `Saison\u00a0${season}, épisode\u00a0${episode}`
}

export function countLabel(watched, total) {
  return `${watched} épisode${watched > 1 ? 's' : ''} vu${watched > 1 ? 's' : ''} sur ${total}`
}
