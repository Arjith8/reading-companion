from unittest import TestCase
from unittest.mock import patch

from speech_provider.sarvam_speech import SarvamSpeechProvider
from speech_provider.speech_provider import STTRequest


class TranscriptionTests(TestCase):
    @patch.dict("os.environ", {"SARVAM_API_KEY": "offline-test"})
    @patch("speech_provider.sarvam_speech.httpx.post")
    def test_browser_recording_and_detected_language(self, post):
        post.return_value.json.return_value = {"transcript": "What is a process?", "language_code": "en-IN"}
        result = SarvamSpeechProvider().stt(STTRequest(
            audio_bytes=b"test", content_type="audio/webm;codecs=opus",
        ))
        self.assertEqual(post.call_args.kwargs["files"]["file"], ("recording.webm", b"test", "audio/webm"))
        self.assertEqual(result.transcript, "What is a process?")
        self.assertEqual(result.language, "en-IN")
