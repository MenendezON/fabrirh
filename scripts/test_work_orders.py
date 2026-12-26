import base64
import json
import subprocess
import unittest
from unittest.mock import patch

import work_orders as worker

ROW = dict(id="fixture", number=17, supplier="Exemple", rate=12500,
           department="Logistique", job="Manutentionnaire", shift="morning",
           starts="2027-01-01", ends="2027-01-03", quantity=15, pdf=None,
           issued="2026-12-26T12:00:00+00:00", email="fiction@example.test",
           approvals=[[name, "2026-12-26T11:00:00+00:00"] for name in ("Agent", "HOD", "COO")])


class TestOrders(unittest.TestCase):
    @patch.dict("os.environ", WORK_ORDER_FROM="sender@example.test", RESEND_API_KEY="fixture")
    @patch("work_orders.urlopen")
    def test_lifecycle(self, http):
        pdf = worker.process(dict(ROW, stage="approved"))
        http.assert_not_called()
        text = subprocess.check_output(["pdftotext", "-", "-"], input=pdf).decode()
        for part in ("BT-000017", "562 500 FCFA", "45", "Validation COO", "Logistique"):
            self.assertIn(part, text)
        http.return_value.__enter__.return_value.read.return_value = b'{"id":"fake"}'
        row = dict(ROW, pdf=base64.b64encode(pdf).decode())
        worker.process(dict(row, stage="sending"))
        req = http.call_args.args[0]
        data = json.loads(req.data)
        self.assertEqual(data["to"], [ROW["email"]])
        self.assertEqual(base64.b64decode(data["attachments"][0]["content"]), pdf)
        worker.process(dict(row, stage="cancelled"))
        cancellation = http.call_args.args[0]
        self.assertNotEqual(req.get_header("Idempotency-key"), cancellation.get_header("Idempotency-key"))
        self.assertNotIn("attachments", json.loads(cancellation.data))


if __name__ == "__main__":
    unittest.main()
