// Politica delle licenze, in codice e non in prosa.
// Il manifest dichiara cosa si usa; qui si decide cosa e' ammesso.
// Gli asset di terzi entrano solo se passano validateManifest().

export const ALLOWED_LICENSES = {
  'MIT': { name: 'MIT', url: 'https://spdx.org/licenses/MIT.html', attribution: false },
  'ISC': { name: 'ISC', url: 'https://spdx.org/licenses/ISC.html', attribution: false },
  'BSD-3-Clause': { name: 'BSD 3-Clause', url: 'https://spdx.org/licenses/BSD-3-Clause.html', attribution: false },
  'Apache-2.0': { name: 'Apache 2.0', url: 'https://spdx.org/licenses/Apache-2.0.html', attribution: false },
  'CC0-1.0': { name: 'CC0 1.0', url: 'https://creativecommons.org/publicdomain/zero/1.0/', attribution: false },
  'Unlicense': { name: 'Unlicense', url: 'https://unlicense.org/', attribution: false },
  'CC-BY-4.0': { name: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/', attribution: true },
  'CC-BY-3.0': { name: 'CC BY 3.0', url: 'https://creativecommons.org/licenses/by/3.0/', attribution: true },
  'OFL-1.1': { name: 'SIL Open Font License 1.1', url: 'https://openfontlicense.org/', attribution: true },
};

// Perche' queste no: share-alike e copyleft impongono obblighi di
// ridistribuzione che questo progetto (MIT, sito statico) non vuole assumersi,
// e "non commerciale" e' incompatibile con un sito che accetta donazioni.
export const BANNED_LICENSES = {
  'GPL-2.0': 'copyleft forte: integrarlo impone di ridistribuire il gioco con la stessa licenza',
  'GPL-3.0': 'copyleft forte: integrarlo impone di ridistribuire il gioco con la stessa licenza',
  'AGPL-3.0': 'copyleft forte con clausola di rete: rischio anche solo servendolo da un server',
  'LGPL-3.0': 'copyleft: obblighi di rilink e ridistribuzione del codice modificato',
  'CC-BY-SA-4.0': 'share-alike: gli adattamenti (atlanti, palette) dovrebbero restare con la stessa licenza',
  'CC-BY-SA-3.0': 'share-alike: gli adattamenti (atlanti, palette) dovrebbero restare con la stessa licenza',
  'CC-BY-NC-4.0': 'non commerciale: un sito con donazioni e\' una zona grigia',
  'CC-BY-ND-4.0': 'opere derivate vietate: convertire i colori in palette GBC e\' un adattamento',
  'proprietary': 'licenza proprietaria: nessun diritto di ridistribuzione',
};

export const KINDS = ['code', 'art', 'audio', 'font', 'data'];

export function describeLicense(id) {
  const allowed = ALLOWED_LICENSES[id];
  if (allowed) return { id, ...allowed, allowed: true };
  const banned = BANNED_LICENSES[id];
  if (banned) return { id, name: id, allowed: false, reason: banned };
  return { id, name: id || 'sconosciuta', allowed: false, reason: 'licenza non riconosciuta: va aperta e valutata a mano' };
}

// Un asset che entra nel gioco deve dichiarare tutto quello che serve per
// attribuirlo, e non puo' dichiararsi da solo una licenza comoda.
export function validateAsset(asset, index = 0) {
  const problems = [];
  const where = asset?.id || asset?.name || `asset ${index}`;

  if (!asset || typeof asset !== 'object') return [`${where}: non e' un oggetto`];
  ['id', 'name', 'kind', 'author', 'source', 'license'].forEach((field) => {
    if (typeof asset[field] !== 'string' || !asset[field].trim()) {
      problems.push(`${where}: manca "${field}"`);
    }
  });

  if (asset.id && !/^[a-z0-9][a-z0-9-]*$/.test(asset.id)) {
    problems.push(`${where}: id deve essere minuscolo con trattini`);
  }
  if (asset.kind && !KINDS.includes(asset.kind)) {
    problems.push(`${where}: kind "${asset.kind}" non ammesso (${KINDS.join(', ')})`);
  }
  if (asset.source && !/^https?:\/\//.test(asset.source)) {
    problems.push(`${where}: source deve essere un URL verificabile, non "${asset.source}"`);
  }
  if (typeof asset.modified !== 'boolean') {
    problems.push(`${where}: manca "modified" (true se il file e' stato adattato)`);
  }

  if (asset.license) {
    const license = describeLicense(asset.license);
    if (!license.allowed) problems.push(`${where}: licenza ${asset.license} rifiutata (${license.reason})`);
    else if (license.attribution && (typeof asset.attribution !== 'string' || !asset.attribution.trim())) {
      problems.push(`${where}: licenza ${asset.license} richiede una riga di attribuzione`);
    }
  }

  if (asset.file && !/^assets\//.test(asset.file)) {
    problems.push(`${where}: file deve stare sotto assets/`);
  }
  if (asset.modified === true && !asset.changes) {
    problems.push(`${where}: se modified e' true serve "changes" che descrive l'adattamento`);
  }
  return problems;
}

export function validateManifest(manifest) {
  if (!manifest || typeof manifest !== 'object') return ['manifest non e un oggetto'];
  if (manifest.version !== 1) return ['manifest: version deve essere 1'];
  if (!Array.isArray(manifest.assets) || manifest.assets.length === 0) return ['manifest: assets vuoto'];

  const problems = [];
  const seen = new Set();
  manifest.assets.forEach((asset, index) => {
    problems.push(...validateAsset(asset, index));
    if (asset?.id) {
      if (seen.has(asset.id)) problems.push(`${asset.id}: id duplicato`);
      seen.add(asset.id);
    }
  });
  return problems;
}

// Righe di attribuzione per la pagina credits: solo quelle obbligatorie.
export function attributionLines(manifest) {
  return (manifest.assets || [])
    .filter((asset) => {
      const license = describeLicense(asset.license);
      return license.allowed && license.attribution;
    })
    .map((asset) => ({
      id: asset.id,
      text: asset.attribution,
      license: asset.license,
      licenseUrl: describeLicense(asset.license).url,
      source: asset.source,
    }));
}

export function creditsByKind(manifest) {
  const groups = {};
  (manifest.assets || []).forEach((asset) => {
    const kind = KINDS.includes(asset.kind) ? asset.kind : 'data';
    groups[kind] = groups[kind] || [];
    groups[kind].push(asset);
  });
  return groups;
}

// Riga sintetica per la pagina credits, usata anche dai test.
export function creditLine(asset) {
  const license = describeLicense(asset.license);
  const edited = asset.modified ? 'modificato' : 'non modificato';
  return `${asset.name} - ${asset.author} - ${license.name} - ${edited}`;
}
