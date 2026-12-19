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
    "docs/sql-manuel/18-hcm.sql",
    "docs/sql-manuel/19-departs.sql",
    "supabase/tests/departs.sql",
    "supabase/tests/hcm.sql",
  ])
    await db.exec(fs.readFileSync(file, "utf8"));
  console.log("OK intégration");
} catch (e) {
  console.log(file, e.message, e.where, e.detail, e.position, e.internalQuery);
  process.exitCode = 1;
} finally {
  await db.close();
}
