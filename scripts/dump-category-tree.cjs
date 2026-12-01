/**
 * Vypíše strom kategórií (api::category.category) – len ČÍTA, nič nemení.
 * Odhalí rozbité uzly: kategóriu s nezvyčajne veľa deťmi / extra_children.
 *
 *   node scripts/dump-category-tree.cjs
 *   node scripts/dump-category-tree.cjs --name=Zver     # detail jednej kategórie
 */
'use strict';
const { createStrapi, compileStrapi } = require('@strapi/strapi');

const nameArg = process.argv.find((a) => a.startsWith('--name='));
const FILTER_NAME = nameArg ? nameArg.split('=').slice(1).join('=') : null;

const POP = {
  parent: { fields: ['id', 'category_name', 'category_slug'] },
  children: { fields: ['id', 'category_name', 'category_slug'] },
  extra_parents: { fields: ['id', 'category_name', 'category_slug'] },
  extra_children: { fields: ['id', 'category_name', 'category_slug'] },
  products: { fields: ['id'] },
};

function label(c) { return `${c.category_name} [${c.category_slug}] (#${c.id})`; }

async function main() {
  const app = await createStrapi(await compileStrapi()).load();
  app.log.level = 'error';
  try {
    const all = await app.entityService.findMany('api::category.category', {
      pagination: { pageSize: 2000 },
      populate: POP,
    });

    console.log(`\nSpolu kategórií: ${all.length}\n`);

    // detail jednej
    if (FILTER_NAME) {
      const hits = all.filter((c) => (c.category_name || '').toLowerCase().includes(FILTER_NAME.toLowerCase()));
      for (const c of hits) {
        console.log(`=== ${label(c)} ===`);
        console.log(`  parent:         ${c.parent ? label(c.parent) : '— (root)'}`);
        console.log(`  children (${(c.children || []).length}): ${(c.children || []).map((x) => x.category_name).join(', ') || '—'}`);
        console.log(`  extra_parents (${(c.extra_parents || []).length}): ${(c.extra_parents || []).map((x) => x.category_name).join(', ') || '—'}`);
        console.log(`  extra_children (${(c.extra_children || []).length}): ${(c.extra_children || []).map((x) => x.category_name).join(', ') || '—'}`);
        console.log(`  products:       ${(c.products || []).length}`);
        console.log('');
      }
      return;
    }

    // anomálie
    const avgChildren = all.reduce((s, c) => s + (c.children || []).length, 0) / (all.length || 1);
    console.log('⚠️  Podozrivé uzly (veľa detí / extra_children):');
    const suspicious = all
      .map((c) => ({ c, ch: (c.children || []).length, ex: (c.extra_children || []).length }))
      .filter((x) => x.ch >= 10 || x.ex >= 10)
      .sort((a, b) => (b.ch + b.ex) - (a.ch + a.ex));
    if (suspicious.length) {
      for (const s of suspicious) console.log(`   ${label(s.c)}  children=${s.ch}  extra_children=${s.ex}  products=${(s.c.products || []).length}`);
    } else {
      console.log('   (žiadne – strom vyzerá v poriadku)');
    }
    console.log(`\n   (priemer detí na kategóriu: ${avgChildren.toFixed(1)})\n`);

    // strom (len korene a ich priame deti)
    console.log('=== KORENE (parent = null) a priame deti ===');
    const roots = all.filter((c) => !c.parent).sort((a, b) => (a.category_poradie ?? 999) - (b.category_poradie ?? 999));
    for (const r of roots) {
      console.log(`• ${label(r)}  (deti: ${(r.children || []).length}, produkty: ${(r.products || []).length})`);
      for (const ch of (r.children || [])) console.log(`     └ ${ch.category_name} [${ch.category_slug}]`);
    }
    console.log('');
  } finally {
    await app.destroy();
  }
}
main().catch((e) => { console.error('Chyba:', e); process.exit(1); });
