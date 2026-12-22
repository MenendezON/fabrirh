export type Entry = {
  id: string;
  rev: number;
  kind: string;
  employee: string | null;
  body: Record<string, string>;
  state: string;
  actor: string;
  at_time: string;
};
export type Choice = { id: string; name: string };
// Every editable dataset has one home. Read-only projections reuse the same records.
export const sections = {
  family: ["contact", "dependent"],
  administration: ["social", "expat"],
  bank: ["bank"],
  organisation: ["group", "company", "cost", "position"],
  assignment: ["placement", "scenario", "delegation"],
  contracts: ["contract", "amendment"],
  templates: ["clause", "rule"],
  documents: ["share"],
  requirements: ["policy"],
  reports: ["measure", "report"],
} as const;
export type Area = keyof typeof sections;
export const scopedAreas = new Set<Area>([
  "family",
  "administration",
  "bank",
  "assignment",
  "contracts",
  "documents",
]);
export const managedReasons = ["Démission", "Licenciement", "Départ à la retraite"];
export const personal = new Set(
  "contact dependent social bank expat placement scenario delegation contract amendment share".split(
    " ",
  ),
);
export const fields: Record<string, string[]> = {
  contact: ["Contact supplémentaire", "relation", "phone"],
  dependent: ["Personne à charge", "relation", "birth", "notes"],
  social: ["Identifiants sociaux", "ipres", "css", "ipm"],
  bank: ["Banque", "account"],
  expat: ["Expatriation", "country", "permit", "start", "end"],
  group: ["Groupe"],
  company: ["Société ou filiale", "group", "registration"],
  cost: ["Centre de coûts", "company", "code"],
  position: ["Fiche de poste", "job", "cost", "target", "duties", "skills"],
  placement: ["Rattachement analytique", "position"],
  scenario: ["Simulation de réorganisation", "manager", "start", "notes"],
  delegation: ["Délégation de responsabilité", "manager", "start", "end", "duties"],
  clause: ["Clause réutilisable", "text"],
  rule: ["Conformité contractuelle", "term"],
  contract: ["Projet de contrat", "contract", "text"],
  amendment: ["Avenant", "contract", "start", "changes", "text"],
  policy: ["Pièce obligatoire", "type", "term", "months"],
  share: ["Document partagé", "document"],
  measure: [
    "Activité par équipe",
    "date",
    "hours",
    "lost",
    "output",
    "hiring",
    "training",
    "budget",
    "actual",
  ],
  report: ["Rapport personnalisé", "team", "indicators", "monthly"],
};
export const labels: Record<string, string> = {
  name: "Intitulé",
  relation: "Lien familial ou relation",
  phone: "Téléphone",
  birth: "Naissance",
  notes: "Notes",
  identity: "Pièce d’identité",
  ipres: "IPRES",
  css: "CSS",
  ipm: "IPM",
  account: "Compte / IBAN",
  last4: "Terminaison",
  country: "Pays",
  permit: "Titre de séjour ou permis",
  start: "Prise d’effet",
  end: "Échéance",
  group: "Groupe",
  company: "Entreprise",
  registration: "Immatriculation",
  code: "Code analytique",
  cost: "Centre de coûts",
  target: "Effectif théorique",
  duties: "Missions",
  skills: "Compétences",
  position: "Fiche de poste",
  job: "Poste du référentiel",
  assignment: "Affectation de référence",
  manager: "Responsable ou délégataire",
  text: "Texte intégral",
  term: "Expression requise",
  contract: "Contrat de référence",
  changes: "Modifications",
  type: "Type documentaire",
  months: "Conservation en mois",
  document: "Document",
  date: "Date de mesure",
  hours: "Heures prévues",
  lost: "Heures d’absence",
  output: "Unités produites",
  hiring: "Recrutement (FCFA)",
  training: "Formation (FCFA)",
  budget: "Budget (FCFA)",
  actual: "Réalisé (FCFA)",
  team: "Unité (vide pour toutes)",
  indicators: "Indicateurs",
  monthly: "Envoi mensuel à mon adresse vérifiée",
  sha256: "Empreinte du texte approuvé",
};
export const indicators: Record<string, string> = {
  headcount: "Effectif final",
  turnover: "Turnover (%)",
  absence: "Absentéisme (%)",
  payroll: "Masse nette mensuelle (FCFA)",
  average: "Net moyen (FCFA)",
  missing: "Salaires manquants",
  productivity: "Unités / heure travaillée",
  hiring: "Recrutement (FCFA)",
  training: "Formation (FCFA)",
  budget: "Budget (FCFA)",
  actual: "Réalisé (FCFA)",
  variance: "Écart (FCFA)",
};
export const states: Record<string, string> = {
  active: "En vigueur",
  approved: "À signer",
  rejected: "À réviser",
  signed: "Signé",
  pending: "À valider",
  consulted: "Consulté",
  archived: "Archivé",
};
export function expiry(date: string, months: number) {
  const d = new Date(date + "T00:00:00Z");
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const end = new Date(d);
  end.setUTCMonth(end.getUTCMonth() + 1);
  end.setUTCDate(0);
  d.setUTCDate(Math.min(day, end.getUTCDate()));
  return d.toISOString().slice(0, 10);
}
export function printRecord(element: HTMLElement) {
  const w = window.open("", "_blank");
  if (!w) throw Error("popup");
  w.opener = null;
  const copy = element.cloneNode(true) as HTMLElement;
  copy.querySelectorAll("button,form").forEach((x) => x.remove());
  copy.style.whiteSpace = "pre-wrap";
  w.document.body.append(copy);
  w.print();
}
