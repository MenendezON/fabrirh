import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import fs from "node:fs";
const db = new PGlite({ extensions: { pgcrypto, btree_gist } });
let file;
try {
  for (file of [
    "supabase/tests/local/stubs.sql",
    ...["drizzle/migrations", "docs/sql-manuel"].flatMap((d) =>
      fs
        .readdirSync(d)
        .filter((x) => x.endsWith(".sql") && !x.startsWith("0006_"))
        .sort()
        .map((x) => d + "/" + x),
    ),
    "docs/sql-manuel/18-demandes.sql",
    "docs/sql-manuel/18-hcm.sql",
    "docs/sql-manuel/19-demandes-drh.sql",
    "docs/sql-manuel/19-departs.sql",
    "docs/sql-manuel/20-dossier-unique.sql",
    "docs/sql-manuel/21-superviseur.sql",
    "docs/sql-manuel/22-journaliers.sql",
    "docs/sql-manuel/23-annuaire-journaliers.sql",
    "docs/sql-manuel/24-responsables-hierarchiques.sql",
    "docs/sql-manuel/25-securite-production.sql",
    "docs/sql-manuel/26-index-production.sql",
    "docs/sql-manuel/27-notifications-journaliers.sql",
    "docs/sql-manuel/28-voyages.sql",
    "docs/sql-manuel/29-beneficiaires.sql",
    "docs/sql-manuel/30-type-voyage.sql",
    "docs/sql-manuel/31-recherche-beneficiaires.sql",
    "docs/sql-manuel/32-execution.sql",
    "docs/sql-manuel/33-retrait-anciens-journaliers.sql",
    "docs/sql-manuel/34-heures.sql",
    "supabase/tests/hardening.sql",
    "supabase/tests/rls.test.sql",
    "supabase/tests/journaliers.sql",
    "supabase/tests/heures.sql",
    "supabase/tests/departs.sql",
    "supabase/tests/demandes.sql",
    "supabase/tests/voyages.sql",
    "supabase/tests/hcm.sql",
  ])
    await db.exec(fs.readFileSync(file, "utf8"));
  console.log("OK intégration HCM, demandes et départs");
  file = "supabase/seed.sql";
  await db.exec(fs.readFileSync(file, "utf8"));
  // Sauvegarde de la base fictive uniquement. Tester les droits après restauration.
  const snapshot = await db.dumpDataDir();
  const restored = new PGlite({ loadDataDir: snapshot, extensions: { pgcrypto, btree_gist } });
  try {
    const check = "select count(*)::int as n from public.employees";
    const expected = (await db.query(check)).rows[0].n;
    if (!expected || (await restored.query(check)).rows[0].n !== expected)
      throw Error("Effectifs différents après restauration");
    file = "supabase/tests/rls.test.sql";
    await restored.exec(fs.readFileSync(file, "utf8"));
    await restored.exec(
      "select 'public.daily_requests(text,jsonb)'::regprocedure, 'public.fr_requests(text,jsonb)'::regprocedure",
    );
    console.log("OK restauration locale, droits et journaliers");
  } finally {
    await restored.close();
  }
  const suites = fs
    .readdirSync("supabase/tests")
    .filter((name) => name.endsWith(".test.sql") && name !== "rls.test.sql")
    .sort();
  for (const suite of suites) {
    file = "supabase/tests/" + suite;
    // Les séquences PostgreSQL survivent au rollback du test d’épuisement.
    const seq = await db.query(
      "select last_value::text, is_called from public.employee_matricule_seq",
    );
    try {
      await db.exec(fs.readFileSync(file, "utf8"));
      throw Error("Résultats SQL manquants");
    } catch (err) {
      // Ces suites annulent volontairement leurs écritures par une exception finale.
      if (!/^RÉSULTATS : \d+ vérifications, 0 échec/.test(err.message)) {
        console.error(
          file,
          err.message
            .split("\n")
            .filter((s) => !s.includes("OK"))
            .join("\n"),
        );
        process.exitCode = 1;
      } else console.log(suite, err.message.split("\n")[0]);
    } finally {
      await db.query("select setval('public.employee_matricule_seq', $1::bigint, $2::boolean)", [
        seq.rows[0].last_value,
        seq.rows[0].is_called,
      ]);
    }
  }
} catch (e) {
  console.log(file, e.message, e.where, e.detail, e.position, e.internalQuery);
  process.exitCode = 1;
} finally {
  await db.close();
}
