"""API for the teacher panel. Everything here needs a teacher login."""
from django.contrib.auth import authenticate, login, logout
from django.core.exceptions import ValidationError
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.urls import path
from django.views.decorators.csrf import ensure_csrf_cookie
from rest_framework import permissions, routers, serializers, viewsets
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle

from .admin import read_questions
from django.db.models import ProtectedError

from .models import Chapter, Choice, Course, ExamType, Material, Question, QuestionPaper, Quiz


def is_teacher(user):
    return bool(user and user.is_authenticated and user.is_active and
                (user.is_superuser or user.groups.filter(name="Teachers").exists()))


class IsTeacher(permissions.BasePermission):
    def has_permission(self, request, view):
        return is_teacher(request.user)


class LoginThrottle(AnonRateThrottle):
    rate = "10/min"
    scope = "teacher_login"


@ensure_csrf_cookie
@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def me(request):
    return Response({"username": request.user.get_username() if is_teacher(request.user) else None})


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
@throttle_classes([LoginThrottle])
def login_view(request):
    user = authenticate(request, username=request.data.get("username"), password=request.data.get("password"))
    if not user or not is_teacher(user):
        return Response({"detail": "Wrong username or password."}, status=400)
    login(request._request, user)
    return Response({"username": user.get_username()})


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def logout_view(request):
    logout(request._request)
    return Response({"ok": True})


class CourseSerializer(serializers.ModelSerializer):
    label = serializers.SerializerMethodField()

    class Meta:
        model = Course
        fields = ["id", "label"]

    def get_label(self, obj):
        return str(obj)


class ChapterSerializer(serializers.ModelSerializer):
    class Meta:
        model = Chapter
        fields = ["id", "course", "number", "title"]


class MaterialSerializer(serializers.ModelSerializer):
    class Meta:
        model = Material
        fields = ["id", "chapter", "kind", "title", "file"]

    def validate_file(self, f):
        if not f.name.lower().endswith(".pdf"):
            raise serializers.ValidationError("Upload PDF only. Student tablets cannot open PowerPoint or Word files.")
        return f


class QuizSerializer(serializers.ModelSerializer):
    question_count = serializers.IntegerField(source="questions.count", read_only=True)

    class Meta:
        model = Quiz
        fields = ["id", "chapter", "title", "topic", "is_published", "allow_retake", "question_count"]


class ChoiceSerializer(serializers.ModelSerializer):
    class Meta:
        model = Choice
        fields = ["id", "text", "is_correct"]
        read_only_fields = ["id"]


class QuestionSerializer(serializers.ModelSerializer):
    choices = ChoiceSerializer(many=True)

    class Meta:
        model = Question
        fields = ["id", "quiz", "text", "explanation", "choices"]

    def validate_choices(self, items):
        items = [c for c in items if c["text"].strip()]
        if len(items) < 2 or sum(c["is_correct"] for c in items) != 1:
            raise serializers.ValidationError("Add at least 2 choices and mark exactly 1 as correct.")
        return items

    @transaction.atomic
    def create(self, data):
        items = data.pop("choices")
        question = Question.objects.create(**data)
        Choice.objects.bulk_create([Choice(question=question, **c) for c in items])
        return question

    @transaction.atomic
    def update(self, question, data):
        items = data.pop("choices", None)
        for key, value in data.items():
            setattr(question, key, value)
        question.save()
        if items is not None:
            question.choices.all().delete()
            Choice.objects.bulk_create([Choice(question=question, **c) for c in items])
        return question


class ExamTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = ExamType
        fields = ["id", "name", "group", "order", "label"]
        read_only_fields = ["label"]


class QuestionPaperSerializer(serializers.ModelSerializer):
    class Meta:
        model = QuestionPaper
        fields = ["id", "course", "exam_type", "title", "year", "paper_file", "answer_file", "is_published", "show_answer"]
        extra_kwargs = {"title": {"required": False, "allow_blank": True}, "answer_file": {"required": False}}

    def _pdf(self, f):
        if not f.name.lower().endswith(".pdf"):
            raise serializers.ValidationError("Upload PDF only.")
        return f

    validate_paper_file = _pdf
    validate_answer_file = _pdf

    def validate(self, a):
        if not a.get("title") and not self.instance:
            a["title"] = f"{a['exam_type'].name} {a['year']}"
        old = self.instance
        shows = a.get("show_answer", old.show_answer if old else False)
        has = bool(a.get("answer_file") or (old and old.answer_file))
        if shows and not has:
            raise serializers.ValidationError("Upload the answer key first.")
        return a


class TeacherViewSet(viewsets.ModelViewSet):
    permission_classes = [IsTeacher]
    filter_by = None

    def get_queryset(self):
        qs = super().get_queryset()
        value = self.request.query_params.get(self.filter_by) if self.filter_by else None
        return qs.filter(**{self.filter_by: value}) if value else qs


class ExamTypeViewSet(TeacherViewSet):
    queryset = ExamType.objects.all()
    serializer_class = ExamTypeSerializer

    def destroy(self, request, *args, **kwargs):
        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            return Response({"detail": "Question papers use this exam type. Delete or move them first."}, status=400)


class PaperViewSet(TeacherViewSet):
    queryset = QuestionPaper.objects.select_related("exam_type")
    serializer_class = QuestionPaperSerializer
    filter_by = "course"


class CourseViewSet(viewsets.ReadOnlyModelViewSet):
    permission_classes = [IsTeacher]
    queryset = Course.objects.all()
    serializer_class = CourseSerializer


class ChapterViewSet(TeacherViewSet):
    queryset = Chapter.objects.all()
    serializer_class = ChapterSerializer
    filter_by = "course"


class MaterialViewSet(TeacherViewSet):
    queryset = Material.objects.all()
    serializer_class = MaterialSerializer
    filter_by = "chapter"


class QuizViewSet(TeacherViewSet):
    queryset = Quiz.objects.all()
    serializer_class = QuizSerializer
    filter_by = "chapter"


class QuestionViewSet(TeacherViewSet):
    queryset = Question.objects.prefetch_related("choices")
    serializer_class = QuestionSerializer
    filter_by = "quiz"


@api_view(["POST"])
@permission_classes([IsTeacher])
def import_questions(request, quiz_id):
    quiz = get_object_or_404(Quiz, pk=quiz_id)
    upload = request.FILES.get("file")
    if not upload:
        return Response({"detail": "Choose a CSV file first."}, status=400)
    try:
        rows = read_questions(upload)
    except ValidationError as e:
        return Response({"detail": e.messages[0]}, status=400)
    with transaction.atomic():
        for text, explanation, choices, answer in rows:
            q = quiz.questions.create(text=text, explanation=explanation)
            for key, value in choices.items():
                q.choices.create(text=value, is_correct=key == answer)
    return Response({"imported": len(rows)})


router = routers.SimpleRouter()
for name, viewset in [("courses", CourseViewSet), ("chapters", ChapterViewSet), ("materials", MaterialViewSet),
                      ("quizzes", QuizViewSet), ("questions", QuestionViewSet),
                      ("exam-types", ExamTypeViewSet), ("papers", PaperViewSet)]:
    router.register(name, viewset)

urlpatterns = [
    path("me/", me), path("login/", login_view), path("logout/", logout_view),
    path("quizzes/<int:quiz_id>/import/", import_questions),
] + router.urls
