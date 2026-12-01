/**
 * Poistka proti rozbitiu stromu kategórií.
 *
 * `children` a `extra_children` sú INVERZNÉ (odvodené) strany relácií:
 *   - children      = inverzná strana `parent`        (mappedBy: parent)
 *   - extra_children = inverzná strana `extra_parents` (mappedBy: extra_parents)
 *
 * Keď sa upravujú priamo z rodiča (napr. cez relation picker v admine), Strapi tým
 * PREPÍŠE `parent` u pridaných kategórií a vytrhne ich z pôvodného miesta
 * → „rodič zrazu obsahuje všetky kolekcie, inde zmizli produkty".
 *
 * Preto ich pri každom zápise ignorujeme. Hierarchia sa mení VÝHRADNE cez:
 *   - `parent`        (na dieťati) – zaradenie pod jedného rodiča
 *   - `extra_parents` (na dieťati) – voliteľné viacnásobné zaradenie
 *
 * Navyše bránime tomu, aby kategória bola rodičom sama sebe (cyklus).
 */

declare const strapi: any;

function stripInverseRelations(data: any) {
  if (!data || typeof data !== 'object') return;
  if ('children' in data) delete data.children;
  if ('extra_children' in data) delete data.extra_children;
}

// vytiahne id rodiča z rôznych tvarov payloadu (číslo, string, {connect}, {set}, pole, objekt)
function extractParentId(parent: any): number | string | null {
  if (parent == null) return null;
  if (typeof parent === 'number' || typeof parent === 'string') return parent;
  if (Array.isArray(parent)) return parent[0]?.id ?? parent[0]?.documentId ?? parent[0] ?? null;
  if (parent.connect) {
    const c = Array.isArray(parent.connect) ? parent.connect[0] : parent.connect;
    return c?.id ?? c?.documentId ?? c ?? null;
  }
  if (parent.set) {
    const c = Array.isArray(parent.set) ? parent.set[0] : parent.set;
    return c?.id ?? c?.documentId ?? c ?? null;
  }
  return parent.id ?? parent.documentId ?? null;
}

export default {
  async beforeCreate(event: any) {
    stripInverseRelations(event.params?.data);
  },

  async beforeUpdate(event: any) {
    const data = event.params?.data;
    stripInverseRelations(data);

    // zákaz: kategória nesmie byť rodičom sama sebe
    try {
      const whereId = event.params?.where?.id;
      const parentId = extractParentId(data?.parent);
      if (whereId != null && parentId != null && String(whereId) === String(parentId)) {
        throw new Error('Kategória nemôže byť nadradená sama sebe.');
      }
    } catch (e: any) {
      strapi.log.warn(`[CATEGORY][guard] ${e?.message || e}`);
      throw e;
    }
  },
};
