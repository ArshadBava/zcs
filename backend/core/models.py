from django.core.exceptions import ValidationError
from django.core.validators import FileExtensionValidator
from django.db import models


def max_size(f):
    if f.size > 25 * 1024 * 1024:
        raise ValidationError("File must be 25 MB or smaller.")


class Course(models.Model):
    class Level(models.TextChoices):
        PLUS_ONE = "11", "Plus One"
        PLUS_TWO = "12", "Plus Two"

    level = models.CharField(max_length=2, choices=Level.choices)
    subject = models.CharField(max_length=100)

    class Meta:
        ordering = ["level", "subject"]
        constraints = [models.UniqueConstraint(fields=["level", "subject"], name="unique_course")]

    def __str__(self):
        return f"{self.get_level_display()} - {self.subject}"


class Chapter(models.Model):
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name="chapters")
    number = models.PositiveSmallIntegerField()
    title = models.CharField(max_length=200)

    class Meta:
        ordering = ["course", "number"]
        constraints = [models.UniqueConstraint(fields=["course", "number"], name="unique_chapter")]

    def __str__(self):
        return f"{self.course} | {self.number}. {self.title}"


class Material(models.Model):
    class Kind(models.TextChoices):
        SLIDES = "ppt", "Presentation"
        NOTES = "notes", "Study notes"
        PYQ = "pyq", "Previous year paper"
        OTHER = "other", "Other"

    chapter = models.ForeignKey(Chapter, on_delete=models.CASCADE, related_name="materials")
    kind = models.CharField(max_length=10, choices=Kind.choices)
    title = models.CharField(max_length=200)
    file = models.FileField(
        upload_to="materials/%Y/",
        validators=[FileExtensionValidator(["pdf", "ppt", "pptx", "doc", "docx"]), max_size],
    )
    uploaded_at = models.DateTimeField(auto_now_add=True)

    def clean(self):
        if self.file and not self.file.name.lower().endswith(".pdf"):
            raise ValidationError({"file": "Upload PDF only. Student tablets cannot open PowerPoint or Word files."})

    def __str__(self):
        return self.title


class Quiz(models.Model):
    chapter = models.ForeignKey(Chapter, on_delete=models.CASCADE, related_name="quizzes")
    title = models.CharField(max_length=200)
    topic = models.CharField(max_length=200, blank=True, help_text="Leave empty for a whole-chapter quiz.")
    is_published = models.BooleanField(default=False)
    allow_retake = models.BooleanField(default=True)

    class Meta:
        verbose_name_plural = "quizzes"

    def __str__(self):
        return self.title


class Question(models.Model):
    quiz = models.ForeignKey(Quiz, on_delete=models.CASCADE, related_name="questions")
    text = models.TextField()
    explanation = models.TextField(blank=True)

    def __str__(self):
        return self.text[:80]


class Choice(models.Model):
    question = models.ForeignKey(Question, on_delete=models.CASCADE, related_name="choices")
    text = models.CharField(max_length=300)
    is_correct = models.BooleanField(default=False)

    def __str__(self):
        return self.text
