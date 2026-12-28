import os
import runpy
from unittest import IsolatedAsyncioTestCase
from unittest.mock import AsyncMock, patch

import httpx


class StoredVoiceTests(IsolatedAsyncioTestCase):
    @patch("migrations.run_migrations.run")
    async def test_default_api_has_no_recording_routes(self, migrate):
        with patch.dict(os.environ):
            os.environ.pop("ENABLE_LOCAL_VOICE_SESSIONS", None)
            app = runpy.run_module("main")["app"]
        async with app.router.lifespan_context(app):
            migrate.assert_called_once_with(include_voice=False)
            paths = app.openapi()["paths"]
            self.assertFalse(any(path.startswith("/voice/") for path in paths))
            self.assertIn("/transcribe/speak", paths)
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
                self.assertEqual((await client.get("/voice/sessions")).status_code, 404)
            send = AsyncMock()
            await app({"type": "websocket", "path": "/voice/session", "headers": [],
                       "query_string": b""}, AsyncMock(), send)
            self.assertEqual(send.await_args_list[0].args[0]["type"], "websocket.close")

    @patch("migrations.run_migrations.run")
    @patch.dict(os.environ, {"ENABLE_LOCAL_VOICE_SESSIONS": "true"})
    async def test_local_opt_in_starts_the_storage_service(self, migrate):
        app = runpy.run_module("main")["app"]
        async with app.router.lifespan_context(app):
            migrate.assert_called_once_with(include_voice=True)
            self.assertIn("/voice/sessions", app.openapi()["paths"])
