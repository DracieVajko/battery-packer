"""Tests for the Dust backend layer, without needing the 9B model.

A local mock OpenAI-compatible server proves the HTTP path end to end.
Run: python -m unittest -q test_dust_backends
"""
import json
import os
import subprocess
import sys
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer

import dust_backends
from dust_prompt import build_prompt

HERE = os.path.dirname(os.path.abspath(__file__))


class MockHandler(BaseHTTPRequestHandler):
    received = None

    def do_POST(self):
        length = int(self.headers.get("Content-Length", 0))
        MockHandler.received = json.loads(self.rfile.read(length).decode("utf-8"))
        payload = json.dumps({"choices": [{"message": {"role": "assistant", "content": "```python\nimport sand3d\n\nPART = sand3d.box(1, 2, 3)\n```"}}]}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        payload = json.dumps({"data": [{"id": "dust"}]}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def log_message(self, *args):
        pass


class DustBackendTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = HTTPServer(("127.0.0.1", 0), MockHandler)
        cls.port = cls.server.server_address[1]
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def settings(self):
        s = dust_backends.default_settings()
        s.update({"backend": "openai-compatible", "endpoint": "http://127.0.0.1:%d/v1/chat/completions" % self.port})
        return s

    def test_prompt_format(self):
        msgs = build_prompt("a holder", form="parts")
        self.assertEqual(msgs[0]["content"], "You are a Sandflow 3D model.")
        self.assertTrue(msgs[1]["content"].startswith('{"task":"generate","lang":"sand3d","version":"1.x.x","form":"parts","joints":false}'))
        self.assertIn("\n\na holder", msgs[1]["content"])

    def test_http_chat_roundtrip(self):
        out = dust_backends.chat(build_prompt("a holder"), self.settings())
        self.assertIn("import sand3d", out)
        self.assertEqual(MockHandler.received["messages"][0]["role"], "system")
        self.assertEqual(MockHandler.received["model"], "Sandflow/dust-research-v1-9b")
        self.assertEqual(MockHandler.received["temperature"], 0.2)

    def test_cli_writes_clean_program(self):
        target = os.path.join(HERE, "_test_out.sand3d.py")
        try:
            res = subprocess.run(
                [sys.executable, os.path.join(HERE, "dust_generate.py"), "a holder",
                 "--backend", "openai-compatible",
                 "--endpoint", "http://127.0.0.1:%d/v1/chat/completions" % self.port,
                 "--out", target],
                capture_output=True, text=True)
            self.assertEqual(res.returncode, 0, res.stderr)
            with open(target, encoding="utf-8") as fh:
                src = fh.read()
            self.assertNotIn("```", src)
            self.assertIn("import sand3d", src)
            check = subprocess.run([sys.executable, os.path.join(HERE, "check_sand3d.py"), target], capture_output=True, text=True)
            self.assertEqual(check.returncode, 0, check.stdout + check.stderr)
        finally:
            if os.path.exists(target):
                os.remove(target)

    def test_unreachable_backend_fails_clearly(self):
        s = dust_backends.default_settings()
        s.update({"backend": "openai-compatible", "endpoint": "http://127.0.0.1:9/v1/chat/completions", "timeout_s": 1})
        with self.assertRaises(SystemExit) as ctx:
            dust_backends.chat(build_prompt("x"), s)
        self.assertIn("Cannot reach", str(ctx.exception))

    def test_endpoint_scheme_is_validated(self):
        s = dust_backends.default_settings()
        s.update({"backend": "openai-compatible", "endpoint": "file:///etc/passwd"})
        with self.assertRaises(SystemExit) as ctx:
            dust_backends.chat(build_prompt("x"), s)
        self.assertIn("http://", str(ctx.exception))

    def test_unknown_backend_rejected(self):
        s = dust_backends.default_settings()
        s["backend"] = "nope"
        with self.assertRaises(SystemExit) as ctx:
            dust_backends.resolve(s)
        self.assertIn("Unknown backend", str(ctx.exception))

    def test_every_backend_declares_start_and_note(self):
        for name, b in dust_backends.BACKENDS.items():
            self.assertTrue(b.get("start"), name)
            self.assertTrue(b.get("note"), name)
            self.assertIn(b["kind"], ("openai", "local"), name)


if __name__ == "__main__":
    unittest.main()
