export const BUCKET_DOCUMENTS = 'documents-admin'
export const TAILLE_MAX_DOCUMENT = 50 * 1024 * 1024

export const CATEGORIES_DOCUMENTS = {
  societe: 'Société (statuts, Kbis, immatriculation)',
  compta: 'Comptabilité et factures',
  juridique: 'Juridique (CGV, contrats, assurances)',
  fiscal: 'Impôts et TVA',
  banque: 'Banque',
  identite: 'Pièces d’identité',
  autre: 'Autre',
} as const
export type CategorieDocument = keyof typeof CATEGORIES_DOCUMENTS

export const estCategorie = (c: unknown): c is CategorieDocument => typeof c === 'string' && Object.prototype.hasOwnProperty.call(CATEGORIES_DOCUMENTS, c)

const EXTENSIONS = ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'doc', 'docx', 'xls', 'xlsx', 'odt', 'ods', 'txt', 'csv', 'zip']

// Nom de fichier sûr pour le stockage (pas d'accents, d'espaces ni de « ../ »). Renvoie null si l'extension n'est pas acceptée.
export function cheminDocument(nomFichier: string, id: string): string | null {
  const nom = nomFichier.split(/[\\/]/).pop() || ''
  const point = nom.lastIndexOf('.')
  const ext = point > 0 ? nom.slice(point + 1).toLowerCase() : ''
  if (!EXTENSIONS.includes(ext)) return null
  const base = nom.slice(0, point).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'document'
  return `${id}/${base}.${ext}`
}
