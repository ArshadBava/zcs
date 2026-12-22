from getpass import getpass

from django.contrib.auth.models import Group, User
from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = "Create a teacher login for the teacher panel (not for Django Admin)."

    def add_arguments(self, parser):
        parser.add_argument("username")

    def handle(self, *args, username, **options):
        if User.objects.filter(username=username).exists():
            raise CommandError("That username already exists.")
        password = getpass("Password: ")
        if len(password) < 8 or password != getpass("Password again: "):
            raise CommandError("Passwords must match and be at least 8 characters.")
        user = User.objects.create_user(username, password=password)
        user.groups.add(Group.objects.get_or_create(name="Teachers")[0])
        self.stdout.write(self.style.SUCCESS(f"Teacher '{username}' created."))
