import base64
import json
import subprocess
import unittest
from unittest.mock import patch

import work_orders as worker

from recette_bons import ROW


class TestOrders(unittest.TestCase):
    @patch.dict("os.environ", WORK_ORDER_FROM="sender@example.test", RESEND_API_KEY="fixture")
    @patch("work_orders.urlopen")
    @patch("sys.argv", ["recette_bons", "--envoyer-test", "resend@fabrirh.com",
                        "--lot", "00000000-0000-4000-8000-000000000001"])
    @patch("builtins.print")
    def test_smoke_recipient(self, log, http):
        import recette_bons
        http.return_value.__enter__.return_value.read.return_value = b'{"id":"fake"}'
        recette_bons.main()
        self.assertEqual(http.call_count, 2)
        for call in http.call_args_list:
            payload = json.loads(call.args[0].data)
            self.assertEqual(payload["to"], ["resend@fabrirh.com"])
            self.assertTrue(payload["subject"].startswith("[TEST"))

    @patch.dict("os.environ", {}, clear=True)
    def test_no_queue_access_without_config(self):
        with self.assertRaisesRegex(RuntimeError, "WORK_ORDER_DSN"):
            worker.main()

    @patch.dict("os.environ", WORK_ORDER_FROM="sender@example.test", RESEND_API_KEY="fixture")
    @patch("work_orders.urlopen")
    def test_retry(self, http):
        row = dict(ROW, stage="sending")
        http.return_value.__enter__.return_value.read.return_value = b'{}'
        with self.assertRaises(RuntimeError):
            worker.process(row)
        first = http.call_args.args[0].get_header("Idempotency-key")
        self.assertTrue(first)
        http.return_value.__enter__.return_value.read.return_value = b'{"id":"fake"}'
        worker.process(row)
        self.assertEqual(first, http.call_args.args[0].get_header("Idempotency-key"))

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
