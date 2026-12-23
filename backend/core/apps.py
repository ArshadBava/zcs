from django.apps import AppConfig
from django.db.models.signals import post_migrate

DEFAULT_TYPES = [
    ("Zaitoon", "Unit Test"), ("Zaitoon", "Sprint Exam"), ("Zaitoon", "Final Exam"),
    ("Government", "Half Yearly"), ("Government", "Onam Exam"), ("Government", "Final Exam"),
]


def seed_exam_types(sender, using="default", **kwargs):
    """Fill the exam type list once, on a fresh database. Teachers can change it later."""
    try:
        model = kwargs["apps"].get_model("core", "ExamType")
    except LookupError:
        return
    if not model.objects.using(using).exists():
        for order, (group, name) in enumerate(DEFAULT_TYPES):
            model.objects.using(using).create(group=group, name=name, order=order)


class CoreConfig(AppConfig):
    name = "core"
    default_auto_field = "django.db.models.BigAutoField"

    def ready(self):
        post_migrate.connect(seed_exam_types, sender=self)
