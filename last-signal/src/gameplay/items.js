// Objets, capacités d'inventaire et règles d'usage. Pur données + fonctions (testable en Node).
export const ITEMS = {
  battery: { name: 'Pile', max: 4, key: 'B', desc: 'Recharge la lampe torche de 60 %.' },
  medkit: { name: 'Trousse de soin', max: 2, key: 'H', desc: 'Rend 50 points de santé.' },
  flare: { name: 'Fusée de détresse', max: 3, key: 'G', desc: 'Lancée au loin, elle attire l\'Écouteur pendant 25 s.' },
  fuel: { name: 'Bidon de carburant', max: 1, key: null, desc: 'Pour le groupe électrogène.' },
  cutters: { name: 'Cisaille', max: 1, key: null, desc: 'Coupe un cadenas.' },
  fuse: { name: 'Fusible 63 A', max: 1, key: null, desc: 'Pour l\'amplificateur de l\'émetteur.' },
  paper: { name: 'Document', max: 99, key: null, desc: '' },
};
export class Inventory {
  constructor(data) { this.items = { battery: 0, medkit: 0, flare: 0, fuel: 0, cutters: 0, fuse: 0, ...(data || {}) }; }
  count(id) { return this.items[id] || 0; }
  has(id) { return this.count(id) > 0; }
  canAdd(id) { return this.count(id) < (ITEMS[id]?.max ?? 1); }
  add(id) { if (!this.canAdd(id)) return false; this.items[id] = this.count(id) + 1; return true; }
  remove(id) { if (!this.has(id)) return false; this.items[id]--; return true; }
  toJSON() { return { ...this.items }; }
}
