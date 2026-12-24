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
  ['rewatch', 'À revoir'], // une marque, pas un statut : la série reste aussi « Terminée »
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
  Afrikaans: 'afrikaans',
  Albanian: 'albanais',
  Arabic: 'arabe',
  Armenian: 'arménien',
  Azerbaijani: 'azéri',
  Basque: 'basque',
  Belarusian: 'biélorusse',
  Bengali: 'bengali',
  Bosnian: 'bosnien',
  Bulgarian: 'bulgare',
  Burmese: 'birman',
  Catalan: 'catalan',
  Chechen: 'tchétchène',
  Chinese: 'chinois',
  Croatian: 'croate',
  Czech: 'tchèque',
  Danish: 'danois',
  Divehi: 'maldivien',
  Dutch: 'néerlandais',
  English: 'anglais',
  Estonian: 'estonien',
  Fijian: 'fidjien',
  Finnish: 'finnois',
  French: 'français',
  Galician: 'galicien',
  Georgian: 'géorgien',
  German: 'allemand',
  Greek: 'grec',
  Gujarati: 'gujarati',
  Hebrew: 'hébreu',
  Hindi: 'hindi',
  Hungarian: 'hongrois',
  Icelandic: 'islandais',
  Indonesian: 'indonésien',
  Irish: 'irlandais',
  Italian: 'italien',
  Japanese: 'japonais',
  Javanese: 'javanais',
  Kannada: 'kannada',
  Kazakh: 'kazakh',
  Kongo: 'kikongo',
  Korean: 'coréen',
  Kurdish: 'kurde',
  Kyrgyz: 'kirghize',
  Lao: 'lao',
  Latin: 'latin',
  Latvian: 'letton',
  Lithuanian: 'lituanien',
  Luxembourgish: 'luxembourgeois',
  Malagasy: 'malgache',
  Malay: 'malais',
  Malayalam: 'malayalam',
  Marathi: 'marathi',
  Mongolian: 'mongol',
  Norwegian: 'norvégien',
  Panjabi: 'pendjabi',
  Pashto: 'pachto',
  Persian: 'persan',
  Polish: 'polonais',
  Portuguese: 'portugais',
  Romanian: 'roumain',
  Russian: 'russe',
  'Scottish Gaelic': 'gaélique écossais',
  Serbian: 'serbe',
  Slovak: 'slovaque',
  Slovenian: 'slovène',
  Spanish: 'espagnol',
  Swahili: 'swahili',
  Swedish: 'suédois',
  Tagalog: 'tagalog',
  Tamil: 'tamoul',
  Telugu: 'télougou',
  Thai: 'thaï',
  Turkish: 'turc',
  Ukrainian: 'ukrainien',
  Urdu: 'ourdou',
  Uzbek: 'ouzbek',
  Vietnamese: 'vietnamien',
  Welsh: 'gallois',
  Wolof: 'wolof',
  Yoruba: 'yoruba',
  Zulu: 'zoulou',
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

const DAY = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})
export const dayLabel = (isoDate) => DAY.format(new Date(isoDate))

// Ce qu'il y a à faire ensuite : l'épisode suivant, sinon revoir, attendre la suite, ou rien.
export function nextLabel({ next_season, next_episode, next_airdate, rewatch }) {
  if (next_season != null) return `Saison\u00a0${next_season}, épisode\u00a0${next_episode}`
  if (rewatch) return 'À revoir'
  if (next_airdate) return `Suite le ${dayLabel(next_airdate)}`
  return 'Tout est vu'
}

// « À revoir » se propose une fois la série derrière soi (ou pour retirer la marque).
export const canRewatch = (show) =>
  show.rewatch || show.status === 'completed' || show.status === 'dropped'

export const rewatchAction = (show) => (show.rewatch ? 'Ne plus revoir' : 'À revoir un jour')

export function countLabel(watched, total) {
  return `${watched} épisode${watched > 1 ? 's' : ''} vu${watched > 1 ? 's' : ''} sur ${total}`
}
