import base64

from cryptography.fernet import Fernet
from django.test import SimpleTestCase, override_settings

from integrations.models import UserGitHubConfig


class UserGitHubConfigTokenTests(SimpleTestCase):
    @override_settings(SECRET_KEY='short-prod-key')
    def test_set_and_get_token_with_short_secret_key(self):
        cfg = UserGitHubConfig(github_username='octocat')

        cfg.set_token('ghp_example_token')

        self.assertTrue(cfg._token_encrypted)
        self.assertEqual(cfg.get_token(), 'ghp_example_token')

    @override_settings(SECRET_KEY='abcdefghijklmnopqrstuvwxyz1234567890')
    def test_get_token_supports_legacy_secret_key_derivation(self):
        legacy_key = base64.urlsafe_b64encode(b'abcdefghijklmnopqrstuvwxyz123456')
        legacy_fernet = Fernet(legacy_key)

        cfg = UserGitHubConfig(github_username='octocat')
        cfg._token_encrypted = legacy_fernet.encrypt(b'ghp_legacy_token').decode('utf-8')

        self.assertEqual(cfg.get_token(), 'ghp_legacy_token')