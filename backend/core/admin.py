import csv
import io

from django import forms
from django.contrib import admin
from django.core.exceptions import ValidationError
from django.forms import BaseInlineFormSet

from .models import Chapter, Choice, Course, ExamType, Material, Question, QuestionPaper, Quiz


class ChoiceFormSet(BaseInlineFormSet):
    def clean(self):
        super().clean()
        if any(self.errors):
            return
        rows = [f.cleaned_data for f in self.forms
                if f.cleaned_data and not f.cleaned_data.get("DELETE")]
        if len(rows) < 2 or sum(r.get("is_correct", False) for r in rows) != 1:
            raise ValidationError("Add at least 2 choices and mark exactly 1 as correct.")


class ChoiceInline(admin.TabularInline):
    model = Choice
    formset = ChoiceFormSet
    extra = 4


@admin.register(Course)
class CourseAdmin(admin.ModelAdmin):
    list_display = ["subject", "level"]


@admin.register(Chapter)
class ChapterAdmin(admin.ModelAdmin):
    list_display = ["number", "title", "course"]
    list_filter = ["course"]
    search_fields = ["title"]


@admin.register(Material)
class MaterialAdmin(admin.ModelAdmin):
    list_display = ["title", "kind", "chapter"]
    list_filter = ["kind", "chapter__course"]
    search_fields = ["title"]


def read_questions(upload):
    """Return rows from a CSV, or raise ValidationError listing the first problem."""
    try:
        text = upload.read().decode("utf-8-sig")
    except UnicodeDecodeError:
        raise ValidationError("Save the file as 'CSV UTF-8'.")
    reader = csv.DictReader(io.StringIO(text))
    reader.fieldnames = [(n or "").strip().lower() for n in reader.fieldnames or []]
    if not {"question", "a", "b", "correct"} <= set(reader.fieldnames):
        raise ValidationError("First row must be: question,a,b,c,d,correct,explanation")
    rows = []
    for number, row in enumerate(reader, start=2):
        get = lambda key: (row.get(key) or "").strip()
        if not any(get(k) for k in ("question", "a", "b", "c", "d")):
            continue
        choices = {k: get(k) for k in "abcd" if get(k)}
        answer = get("correct").lower()
        if not get("question") or len(choices) < 2 or answer not in choices:
            raise ValidationError(f"Row {number}: need a question, 2 or more choices, and correct = A, B, C or D.")
        if any(len(c) > 300 for c in choices.values()):
            raise ValidationError(f"Row {number}: a choice is longer than 300 characters.")
        rows.append((get("question"), get("explanation"), choices, answer))
    if not rows:
        raise ValidationError("No questions found in the file.")
    return rows


class QuizForm(forms.ModelForm):
    import_csv = forms.FileField(
        required=False, label="Import questions (CSV)",
        help_text="Columns: question,a,b,c,d,correct,explanation. Questions are added, not replaced.",
    )

    class Meta:
        model = Quiz
        fields = "__all__"

    def clean_import_csv(self):
        upload = self.cleaned_data.get("import_csv")
        return read_questions(upload) if upload else []


@admin.register(Quiz)
class QuizAdmin(admin.ModelAdmin):
    form = QuizForm
    list_display = ["title", "chapter", "topic", "is_published", "allow_retake"]
    list_filter = ["is_published", "chapter__course"]

    def save_related(self, request, form, formsets, change):
        super().save_related(request, form, formsets, change)
        rows = form.cleaned_data.get("import_csv") or []
        for text, explanation, choices, answer in rows:
            question = form.instance.questions.create(text=text, explanation=explanation)
            for key, value in choices.items():
                question.choices.create(text=value, is_correct=key == answer)
        if rows:
            self.message_user(request, f"Imported {len(rows)} questions.")


@admin.register(Question)
class QuestionAdmin(admin.ModelAdmin):
    list_display = ["__str__", "quiz"]
    list_filter = ["quiz"]
    search_fields = ["text"]
    inlines = [ChoiceInline]


@admin.register(ExamType)
class ExamTypeAdmin(admin.ModelAdmin):
    list_display = ["name", "group", "order"]


@admin.register(QuestionPaper)
class QuestionPaperAdmin(admin.ModelAdmin):
    list_display = ["title", "course", "exam_type", "year", "is_published", "show_answer"]
    list_filter = ["course", "exam_type", "is_published"]
