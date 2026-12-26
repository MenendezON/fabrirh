"""Recette Resend explicite, avec données fictives et sans accès PostgreSQL."""
import argparse
import base64
from uuid import UUID

from work_orders import process


ROW = dict(id="fixture", number=17, supplier="Exemple", rate=12500,
           department="Logistique", job="Manutentionnaire", shift="morning",
           starts="2027-01-01", ends="2027-01-03", quantity=15, pdf=None,
           issued="2026-12-26T12:00:00+00:00", email="fiction@example.test",
           approvals=[[name, "2026-12-26T11:00:00+00:00"] for name in ("Agent", "HOD", "COO")])


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--envoyer-test", required=True, choices=["resend@fabrirh.com"])
    parser.add_argument("--lot", type=UUID, required=True)
    args = parser.parse_args()
    row = dict(ROW, email=args.envoyer_test, id=str(args.lot), test=True,
               supplier="TEST - AUCUNE COMMANDE", job="DEMONSTRATION")
    pdf = process(dict(row, stage="sending"))
    print("Bon fictif accepté par Resend")
    process(dict(row, stage="cancelled", pdf=base64.b64encode(pdf).decode()))
    print("Annulation fictive acceptée par Resend")


if __name__ == "__main__":
    main()
