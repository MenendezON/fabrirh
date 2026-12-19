"""Tâches privées HCM. Exécuter hors du serveur web, une tâche par invocation."""
import argparse
from datetime import date, timedelta
from email.message import EmailMessage
import os
from pathlib import Path
import smtplib
import ssl
import subprocess
import tempfile

LABELS = dict(headcount="Effectif", turnover="Turnover (%)", absence="Absentéisme (%)",
              payroll="Masse nette mensuelle (FCFA)", average="Net moyen (FCFA)",
              missing="Salaires manquants", productivity="Unités par heure",
              hiring="Recrutement (FCFA)", training="Formation (FCFA)",
              budget="Budget (FCFA)", actual="Réalisé (FCFA)", variance="Écart (FCFA)")


def extract(path):
    def run(*args):
        return subprocess.run(args, timeout=90, check=True, stdout=subprocess.PIPE,
                              stderr=subprocess.DEVNULL).stdout.decode("utf-8", "replace")

    def image(file):
        return run("tesseract", file, "stdout", "-l", os.getenv("OCR_LANG", "fra"))

    if path.stat().st_size > 10 * 1024 * 1024:
        raise ValueError("Taille excessive")
    if path.suffix.lower() in (".jpg", ".jpeg", ".png"):
        return image(path)
    if path.suffix.lower() != ".pdf":
        raise ValueError("Format inconnu")
    with tempfile.TemporaryDirectory() as tmp:
        pages = run("pdftotext", "-l", "50", path, "-").split("\f")
        if pages[-1] == "":
            pages.pop()
        for i, page in enumerate(pages, 1):
            if not page.strip():
                prefix = Path(tmp) / "scan"
                run("pdftoppm", "-f", str(i), "-l", str(i), "-singlefile",
                    "-scale-to", "2200", "-png", path, prefix)
                pages[i-1] = image(prefix.with_suffix(".png"))
        return "\n".join(pages)


def index(db):
    root = Path(os.environ["HCM_PRIVATE_MIRROR"]).resolve(strict=True)
    rows = db.execute("""select d.id, d.storage_path from public.documents d
        left join hcm.ocr o on d.id=o.document
        where d.archived_at is null and not public.is_confidential_document_type(d.document_type_id)
        and (o.document is null or o.path<>d.storage_path or o.indexed_at<d.updated_at)
        order by d.updated_at""").fetchall()
    failed = 0
    for doc, key in rows:
        try:
            path = (root / key).resolve(strict=True)
            if not path.is_relative_to(root):
                raise ValueError("Chemin incorrect")
            text = extract(path).replace("\x00", "")[:100000]
            db.execute("""insert into hcm.ocr(document,path,content) values (%s,%s,%s)
                on conflict(document) do update set path=excluded.path,content=excluded.content,indexed_at=now()""",
                       (doc, key, text))
        except (OSError, ValueError, subprocess.SubprocessError):
            failed += 1
    db.execute("""delete from hcm.ocr o where not exists(select from public.documents d
        where d.id=o.document and d.archived_at is null and d.storage_path=o.path
        and not public.is_confidential_document_type(d.document_type_id))""")
    if failed:
        raise RuntimeError(f"{failed} document(s) non indexé(s)")


def reports(db):
    end = date.today().replace(day=1) - timedelta(days=1)
    start = end.replace(day=1)
    for (rid,) in db.execute("select id from hcm.latest where kind='report' and state='active'").fetchall():
        with db.transaction():
            row = db.execute("""select x.body,u.email from hcm.latest x join auth.users u on x.actor=u.id
                join public.profiles p on p.id=u.id and p.archived_at is null
                join public.user_roles ur on ur.user_id=u.id and ur.role='drh' and ur.archived_at is null
                join public.roles r on ur.role=r.code and r.archived_at is null
                where x.id=%s and x.state='active' and x.body->>'monthly'='on'
                and u.email_confirmed_at is not null and u.deleted_at is null
                and (u.banned_until is null or u.banned_until<now())
                and not exists (select from unnest(array['employees','contracts','assignments','compensation','dashboards']) s
                 where not exists (select from public.role_permissions rp join public.permissions a on a.id=rp.permission_id
                 where rp.role_id=r.id and rp.scope='all' and rp.archived_at is null and a.archived_at is null
                 and a.resource=s and a.action='view'))""", (rid,)).fetchone()
            if not row or not db.execute("""insert into hcm.deliveries(report,month)
                values (%s,%s) on conflict do nothing returning report""", (rid, start)).fetchone():
                continue
            conf, address = row
            metrics = db.execute("select hcm.metrics(%s,%s,%s)", (start, end, conf.get("team", ""))).fetchone()[0]
            msg = EmailMessage()
            msg["From"] = os.environ["SMTP_FROM"]
            msg["To"] = address
            msg["Subject"] = f"FabriRH · {conf['name']} · {start:%Y-%m}"
            msg.set_content("\n".join(f"{LABELS[k]} : {metrics[k] if metrics[k] is not None else '—'}"
                                      for k in conf["indicators"].split(",") if k in LABELS))
            with smtplib.SMTP_SSL(os.environ["SMTP_HOST"], int(os.getenv("SMTP_PORT", "465")),
                                  timeout=20, context=ssl.create_default_context()) as smtp:
                smtp.login(os.environ["SMTP_USER"], os.environ["SMTP_PASSWORD"])
                smtp.send_message(msg, to_addrs=[address])


if __name__ == "__main__":
    import psycopg
    parser = argparse.ArgumentParser()
    parser.add_argument("job", choices=("index", "reports"))
    args = parser.parse_args()
    with psycopg.connect(os.environ["HCM_WORKER_DSN"], autocommit=True) as conn:
        {"index": index, "reports": reports}[args.job](conn)
