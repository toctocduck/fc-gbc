// Le geometrie degli arredi, una per misura.
//
// Un arredo non e' un oggetto unico: ce ne sono 1.306 in giro, e ognuno e'
// fatto di scatole, cilindri e sfere. Costruirli uno per uno voleva dire 8.512
// geometrie distinte, quasi tutte uguali a due a due: la sedia numero 300 e la
// sedia numero 12 hanno le stesse misure e vivevano in due buffer diversi.
//
// Qui la geometria si chiede per misura e si tiene: la prima volta si costruisce,
// le altre si riceve la stessa. E' sicuro perche' nessuna geometria della scena
// viene modificata dopo la creazione — si legge solo la posizione dei vertici
// quando serve, e le trasformazioni stanno sulla mesh, non sulla geometria.
//
// Non e' un risparmio di chiamate di disegno: le mesh restano una per pezzo,
// perche' ognuna ha il suo materiale e la sua posizione. E' un risparmio di
// memoria e di lavoro al caricamento, ed e' la condizione perche' un giorno si
// possa fondere davvero.

export function createGeometryCache(THREE) {
  const cache = new Map();
  const make = (kind, args) => {
    const key = `${kind}:${args.join('|')}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const Ctor = THREE[kind];
    const geometry = new Ctor(...args);
    cache.set(key, geometry);
    return geometry;
  };
  return {
    box: (...args) => make('BoxGeometry', args),
    plane: (...args) => make('PlaneGeometry', args),
    cylinder: (...args) => make('CylinderGeometry', args),
    sphere: (...args) => make('SphereGeometry', args),
    cone: (...args) => make('ConeGeometry', args),
    torus: (...args) => make('TorusGeometry', args),
    circle: (...args) => make('CircleGeometry', args),
    // Per i test: quante misure distinte sono state chieste.
    size: () => cache.size,
  };
}
