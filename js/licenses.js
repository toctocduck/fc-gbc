// The licence policy, in code and not in prose.
// The manifest declares what is used; here it is decided what is allowed.
// Third-party assets only come in if they pass validateManifest().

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

// Why these are refused: share-alike and copyleft impose redistribution duties
// this project (MIT, a static site) does not want to take on, and
// "non commercial" does not fit a site that accepts donations.
export const BANNED_LICENSES = {
  'GPL-2.0': 'strong copyleft: using it forces the whole walk to ship under the same licence',
  'GPL-3.0': 'strong copyleft: using it forces the whole walk to ship under the same licence',
  'AGPL-3.0': 'strong copyleft with a network clause: a risk even when merely served from a server',
  'LGPL-3.0': 'copyleft: relinking duties and redistribution of the modified code',
  'CC-BY-SA-4.0': 'share-alike: adaptations would have to keep the same licence',
  'CC-BY-SA-3.0': 'share-alike: adaptations would have to keep the same licence',
  'CC-BY-NC-4.0': 'non commercial: a site with donations is a grey area',
  'CC-BY-ND-4.0': 'derivative works not allowed: only a verbatim copy may be redistributed',
  'proprietary': 'proprietary licence: no right to redistribute',
};

export const KINDS = ['code', 'art', 'audio', 'font', 'data'];

export function describeLicense(id) {
  const allowed = ALLOWED_LICENSES[id];
  if (allowed) return { id, ...allowed, allowed: true };
  const banned = BANNED_LICENSES[id];
  if (banned) return { id, name: id, allowed: false, reason: banned };
  return { id, name: id || 'unknown', allowed: false, reason: 'licence not recognised: it has to be read and judged by hand' };
}

// An asset that enters the walk has to declare everything needed to attribute
// it, and it cannot hand itself a convenient licence.
export function validateAsset(asset, index = 0) {
  const problems = [];
  const where = asset?.id || asset?.name || `asset ${index}`;

  if (!asset || typeof asset !== 'object') return [`${where}: not an object`];
  ['id', 'name', 'kind', 'author', 'source', 'license'].forEach((field) => {
    if (typeof asset[field] !== 'string' || !asset[field].trim()) {
      problems.push(`${where}: missing "${field}"`);
    }
  });

  if (asset.id && !/^[a-z0-9][a-z0-9-]*$/.test(asset.id)) {
    problems.push(`${where}: id must be lowercase with dashes`);
  }
  if (asset.kind && !KINDS.includes(asset.kind)) {
    problems.push(`${where}: kind "${asset.kind}" not allowed (${KINDS.join(', ')})`);
  }
  if (asset.source && !/^https?:\/\//.test(asset.source)) {
    problems.push(`${where}: source must be a checkable URL, not "${asset.source}"`);
  }
  if (typeof asset.modified !== 'boolean') {
    problems.push(`${where}: missing "modified" (true when the file was adapted)`);
  }

  if (asset.license) {
    const license = describeLicense(asset.license);
    if (!license.allowed) problems.push(`${where}: licence ${asset.license} refused (${license.reason})`);
    else if (license.attribution && (typeof asset.attribution !== 'string' || !asset.attribution.trim())) {
      problems.push(`${where}: licence ${asset.license} requires an attribution line`);
    }
  }

  if (asset.file && !/^assets\//.test(asset.file)) {
    problems.push(`${where}: file must live under assets/`);
  }
  if (asset.modified === true && !asset.changes) {
    problems.push(`${where}: when modified is true a "changes" field has to describe the adaptation`);
  }
  return problems;
}

export function validateManifest(manifest) {
  if (!manifest || typeof manifest !== 'object') return ['manifest is not an object'];
  if (manifest.version !== 1) return ['manifest: version must be 1'];
  if (!Array.isArray(manifest.assets) || manifest.assets.length === 0) return ['manifest: assets is empty'];

  const problems = [];
  const seen = new Set();
  manifest.assets.forEach((asset, index) => {
    problems.push(...validateAsset(asset, index));
    if (asset?.id) {
      if (seen.has(asset.id)) problems.push(`${asset.id}: duplicate id`);
      seen.add(asset.id);
    }
  });
  return problems;
}

// Attribution lines for the credits page: the required ones only.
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

// One-line summary for the credits page, also used by the tests.
export function creditLine(asset) {
  const license = describeLicense(asset.license);
  const edited = asset.modified ? 'modified' : 'unmodified';
  return `${asset.name} - ${asset.author} - ${license.name} - ${edited}`;
}
