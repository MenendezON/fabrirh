"""Processus privé pour les bons de travail. Un verrou par dossier pendant le traitement."""
import base64
import io
import json
import os
from datetime import date, datetime
from urllib.request import Request, urlopen

from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import simpleSplit
from reportlab.pdfgen.canvas import Canvas


def reference(row):
    return f"BT-{row['number']:06d}"


def amount(n):
    return f"{n:,} FCFA".replace(",", " ")


def render(row):
    stream = io.BytesIO()
    pdf = Canvas(stream, pagesize=A4, invariant=True)
    pdf.setTitle(reference(row))
    start, end = map(date.fromisoformat, (row["starts"], row["ends"]))
    days = (end - start).days + 1
    units = days * row["quantity"]
    ink, red = "#192c42", "#c52331"

    def text(x, y, value, size=11, color=ink, bold=False):
        pdf.setFont("Helvetica-Bold" if bold else "Helvetica", size)
        pdf.setFillColor(HexColor(color))
        pdf.drawString(x, y, str(value))

    def page():
        pdf.setFillColor(HexColor(ink))
        pdf.rect(0, 727, 596, 116, fill=1, stroke=0)
        text(42, 801, "FabriRH   /   PERSONNEL JOURNALIER", 10, "#ffffff", True)
        text(42, 755, "Bon de travail", 28, "#ffffff", True)
        text(405, 757, reference(row), 15, "#ffffff", True)
        text(42, 32, f"FabriRH    /    {reference(row)}    /    Page {pdf.getPageNumber()}", 9)
        return 695

    y = page()
    def line(label, value):
        nonlocal y
        lines = simpleSplit(str(value), "Helvetica", 11, 350)
        if y - len(lines)*15 < 60:
            pdf.showPage()
            y = page()
        text(42, y, label, 10, ink, True)
        for part in lines:
            text(194, y, part)
            y -= 15
        y -= 12

    line("Émission", datetime.fromisoformat(row["issued"]).strftime("%d/%m/%Y"))
    line("Prestataire", row["supplier"])
    line("Département", row["department"])
    line("Poste", row["job"])
    line("Période", f"{start:%d/%m/%Y} au {end:%d/%m/%Y} inclus")
    line("Shift", "Matin" if row["shift"] == "morning" else "Soir")
    line("Effectif par jour", row["quantity"])
    line("Journées-homme", f"{row['quantity']} personnes x {days} jour(s) = {units}")
    line("Tarif journalier", amount(row["rate"]))
    if y < 140:
        pdf.showPage()
        y = page()
    text(42, y-8, "Montant prévisionnel", 13, red, True)
    text(194, y-8, amount(units * row["rate"]), 16, red, True)
    y -= 55
    for label, (name, when) in zip(("Demandeur", "Validation HOD", "Validation COO"), row["approvals"]):
        line(label, f"{name}   /   {datetime.fromisoformat(when):%d/%m/%Y %H:%M %z}")
    line("Service fait", "Les effectifs réellement présents seront confirmés après exécution.")
    pdf.save()
    return stream.getvalue()


def send(row, document):
    ref = reference(row)
    cancel = row["stage"] == "cancelled"
    message = {"from": os.environ["WORK_ORDER_FROM"], "to": [row["email"]],
               "subject": ("Annulation " if cancel else "Bon de travail ") + ref,
               "text": (f"Le bon {ref} est annulé. Merci de confirmer la prise en compte."
                        if cancel else f"Veuillez trouver le bon de travail {ref} en pièce jointe.")}
    if not cancel:
        message["attachments"] = [{"filename": ref+".pdf", "content": base64.b64encode(document).decode()}]
    req = Request("https://api.resend.com/emails", data=json.dumps(message).encode(), headers={
        "Content-Type": "application/json", "Authorization": "Bearer " + os.environ["RESEND_API_KEY"],
        "User-Agent": "FabriRH/1", "Idempotency-Key": f"daily-{row['id']}-{row['stage']}"})
    with urlopen(req, timeout=12) as response:
        if not json.load(response).get("id"):
            raise RuntimeError("Réponse du prestataire de messagerie invalide")


def process(row):
    document = base64.b64decode(row["pdf"]) if row["pdf"] else render(row)
    if row["stage"] in ("sending", "cancelled"):
        send(row, document)
    return document


def main():
    import psycopg
    failed = False
    with psycopg.connect(os.environ["WORK_ORDER_DSN"], autocommit=True) as db:
        for _ in range(20):
            with db.transaction():
                row = db.execute("select demandes.next_order()").fetchone()[0]
                if not row:
                    break
                try:
                    document = process(row)
                except Exception as exc:
                    print(reference(row), type(exc).__name__)
                    document = None
                    failed = True
                db.execute("select demandes.complete_order(%s,%s,%s)", (row["id"], document, document is not None))
    return int(failed)


if __name__ == "__main__":
    raise SystemExit(main())
