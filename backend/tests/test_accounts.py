"""Run transaction checks against an isolated schema in a disposable test database."""

import json
import os
from unittest import TestCase, skipUnless
from unittest.mock import patch
from uuid import uuid4

import psycopg
from fastapi import FastAPI
from fastapi.testclient import TestClient
from psycopg import sql

from account_email import WEB_ORIGIN
from migrations.run_migrations import run
from routers import auth


@skipUnless(os.getenv("TEST_ACCOUNTS_DATABASE_URL"), "Requires a test PostgreSQL database")
class AccountTests(TestCase):
    def setUp(self):
        url = os.environ["TEST_ACCOUNTS_DATABASE_URL"]
        schema = "test_" + uuid4().hex
        with psycopg.connect(url) as conn:
            conn.execute(sql.SQL("CREATE SCHEMA {}").format(sql.Identifier(schema)))

        def cleanup():
            with psycopg.connect(url) as conn:
                conn.execute(sql.SQL("DROP SCHEMA {} CASCADE").format(sql.Identifier(schema)))
        self.addCleanup(cleanup)
        self.enterContext(patch.dict(os.environ, {"DATABASE_URL": url, "PGOPTIONS": f"-c search_path={schema}"}))
        run(include_voice=False)
        self.deliver = self.enterContext(patch.object(auth, "send_link"))
        self.enterContext(patch.object(auth, "mail_settings"))
        app = FastAPI()
        app.include_router(auth.router)
        self.client = TestClient(app, base_url=WEB_ORIGIN, headers={"Origin": WEB_ORIGIN, "X-Reader-Request": "1"})
        self.email = "reader@example.com"
        self.password = "A dozen reading days"
        self.credentials = {"identifier": "Reader_1", "password": self.password}

    def post(self, route, **fields):
        return self.client.post("/auth/" + route, json=fields)

    def link(self, route, email=None):
        response = self.post(route, email=email or self.email)
        self.assertEqual(response.status_code, 200)
        return self.deliver.call_args.args[2]

    def register(self):
        token = self.link("signup")
        fields = {"token": token, "username": "Reader_1", "password": self.password}
        self.assertEqual(self.post("login", **self.credentials).status_code, 401)
        self.assertEqual(self.post("reset-password", token=token, password=self.password).status_code, 400)
        self.assertEqual(self.post("verify", **fields).status_code, 200)
        self.assertEqual(self.post("verify", **fields).status_code, 400)

    def test_session_and_revocation(self):
        self.register()
        logged_in = self.post("login", **self.credentials)
        self.assertIn("httponly", logged_in.headers["set-cookie"].lower())
        self.assertEqual(self.client.get("/auth/me").json()["email"], self.email)
        old_session = self.client.cookies.get(auth.cookie)
        self.assertEqual(self.post("logout").status_code, 200)
        self.assertIsNone(self.client.get("/auth/me").json())
        self.client.cookies.set(auth.cookie, old_session, path="/auth")
        self.assertIsNone(self.client.get("/auth/me").json())

    def test_reset_invalidates_links_and_sessions(self):
        self.register()
        self.assertEqual(self.post("login", **self.credentials).status_code, 200)
        first = self.link("forgot-password")
        second = self.link("forgot-password")
        new_password = self.password + " changed"
        result = self.post("reset-password", token=first, password=new_password)
        self.assertEqual(result.status_code, 200)
        self.assertIsNone(self.client.get("/auth/me").json())
        self.assertEqual(self.post("reset-password", token=second, password=self.password).status_code, 400)
        self.assertEqual(self.post("login", **self.credentials).status_code, 401)
        self.assertEqual(self.post("login", identifier=self.email.upper(), password=new_password).status_code, 200)

    def test_duplicate_username_and_expiry(self):
        self.register()
        token = self.link("signup", "another@example.com")
        self.assertEqual(self.post("verify", token=token, username="reader_1", password=self.password).status_code, 409)
        with auth.get_connection() as conn:
            conn.execute("UPDATE reader_links SET expires_at = now() - interval '1 minute'")
        self.assertEqual(self.post("verify", token=token, username="reader_2", password=self.password).status_code, 400)

    def test_cross_origin_and_limits(self):
        response = self.client.post("/auth/signup", json={"email": self.email}, headers={"Origin": "https://other.example"})
        self.assertEqual(response.status_code, 403)
        for _ in range(5):
            self.assertTrue(self.post("forgot-password", email=self.email).is_success)
        self.assertEqual(self.post("forgot-password", email=self.email).status_code, 429)
        self.deliver.assert_not_called()

    def test_paper_books_sync_bookmarks_and_text_only(self):
        self.register()
        reader = self.post("login", **self.credentials).json()["id"]
        key = "reading:paper:" + "a" * 32
        book = {"title": "A walk", "author": "Jo", "isbn": "", "pages": 142, "page": 17,
                "savedAt": 500, "notes": [{"id": "b" * 32, "page": 12, "at": 420, "note": "Order",
                                         "question": "Why?", "quote": "A note.", "reviewed": 0}]}
        def sync(changes):
            return self.post("progress", revision=0, account_id=reader, changes=changes)

        self.assertEqual(sync({key: json.dumps({**book, "photo": "image.png"})}).status_code, 422)
        plan = {"date": 20500, "goal": 2, "count": 1, "shown": False, "met": True,
                "history": [], "time": {}, "paper": {"a" * 32: 2}}
        self.assertEqual(sync({key: json.dumps(book), "reading:streak": json.dumps(plan)}).status_code, 200)
        self.assertEqual(json.loads(sync({}).json()["changes"]["reading:streak"]), plan)
        self.assertEqual(json.loads(sync({}).json()["changes"][key]), book)

    def test_progress_is_private_scoped_and_merges_concurrent_writes(self):
        self.register()
        reader = self.post("login", **self.credentials).json()["id"]
        def sync(revision, changes, account_id=reader):
            return self.post("progress", revision=revision, account_id=account_id, changes=changes)

        bookmark = "reading:sample:position"
        anchor = '{"chapter":4,"page":3,"offset":0.682,"marker":0.35,"zoom":125,"savedAt":200}'
        status = '{"4":"completed"}'
        marks = '[{"chapter":4,"page":3,"from":1,"to":5,"text":"A sentence","note":"A note"}]'
        changes = {bookmark: anchor, "ostep_progress": status, "reading:sample:highlights": marks,
                   "reading:sample:pace:4": "[null,0.5,2]", "ostep_finishedAt": '{"4":1767000000000}'}
        self.assertEqual(sync(0, changes, str(uuid4())).status_code, 403)
        self.assertEqual(sync(0, {"ostep_conversations": "[]"}).status_code, 422)
        self.assertEqual(sync(0, {bookmark: '{"offset":100}'}).status_code, 422)
        self.assertEqual(sync(0, changes).json()["revision"], 1)
        self.assertEqual(sync(0, {}).json()["changes"], changes)
        self.assertEqual(sync(1, {}).json()["changes"], {})
        stale = sync(0, {bookmark: anchor.replace("0.682", "0.1"), "reading:lastVisit": "1200"})
        self.assertEqual(stale.json()["changes"][bookmark], anchor)
        self.assertEqual(sync(1, {}).json()["changes"], {"reading:lastVisit": "1200"})
        self.assertEqual(sync(2, {"reading:sample:highlights": "[]"}).status_code, 200)
        self.assertEqual(sync(2, {}).json()["changes"]["reading:sample:highlights"], "[]")
        self.post("logout")
        self.assertEqual(sync(0, {}).status_code, 401)
