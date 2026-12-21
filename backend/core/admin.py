from django.contrib import admin
from django.core.exceptions import ValidationError
from django.forms import BaseInlineFormSet

from .models import Chapter, Choice, Course, Material, Question, Quiz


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


@admin.register(Quiz)
class QuizAdmin(admin.ModelAdmin):
    list_display = ["title", "chapter", "is_published", "allow_retake"]
    list_filter = ["is_published", "chapter__course"]


@admin.register(Question)
class QuestionAdmin(admin.ModelAdmin):
    list_display = ["__str__", "quiz"]
    list_filter = ["quiz"]
    search_fields = ["text"]
    inlines = [ChoiceInline]
