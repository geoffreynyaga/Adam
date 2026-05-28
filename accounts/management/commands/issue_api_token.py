from django.core.management.base import BaseCommand, CommandError
from rest_framework.authtoken.models import Token

from accounts.models import User


class Command(BaseCommand):
    help = "Issue or rotate a DRF API token for a user."

    def add_arguments(self, parser):
        parser.add_argument("email", help="Email address of the user who owns the token.")
        parser.add_argument(
            "--rotate",
            action="store_true",
            help="Delete any existing token before issuing a new one.",
        )

    def handle(self, *args, **options):
        email = options["email"].strip().lower()
        user = User.objects.filter(email__iexact=email, is_active=True).first()
        if not user:
            raise CommandError(f"No active user found for {email}")

        if options["rotate"]:
            Token.objects.filter(user=user).delete()

        token, created = Token.objects.get_or_create(user=user)
        verb = "Created" if created else "Existing"
        self.stdout.write(f"{verb} token for {user.email}: {token.key}")
