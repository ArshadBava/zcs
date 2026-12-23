from django.shortcuts import get_object_or_404
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .models import Chapter, Course, Quiz


def public(methods):
    """Public endpoint: no login, no session, so no CSRF token needed."""
    def wrap(view):
        view = permission_classes([AllowAny])(view)
        view = authentication_classes([])(view)
        return api_view(methods)(view)
    return wrap


@public(["GET"])
def courses(request):
    return Response([
        {"id": c.id, "level": c.get_level_display(), "subject": c.subject}
        for c in Course.objects.all()
    ])


@public(["GET"])
def chapters(request, course_id):
    course = get_object_or_404(Course, pk=course_id)
    return Response(list(course.chapters.values("id", "number", "title")))


@public(["GET"])
def chapter_detail(request, chapter_id):
    ch = get_object_or_404(Chapter, pk=chapter_id)
    return Response({
        "id": ch.id, "number": ch.number, "title": ch.title,
        "materials": [
            {"id": m.id, "kind": m.kind, "title": m.title,
             "url": request.build_absolute_uri(m.file.url)}
            for m in ch.materials.all() if m.file.name.lower().endswith(".pdf")
        ],
        "quizzes": list(ch.quizzes.filter(is_published=True).values("id", "title", "topic", "allow_retake")),
    })


@public(["GET"])
def quiz_detail(request, quiz_id):
    quiz = get_object_or_404(Quiz, pk=quiz_id, is_published=True)
    return Response({
        "id": quiz.id, "title": quiz.title, "allow_retake": quiz.allow_retake,
        "questions": [
            {"id": q.id, "text": q.text,
             "choices": [{"id": c.id, "text": c.text} for c in q.choices.all()]}
            for q in quiz.questions.prefetch_related("choices").order_by("id")
        ],
    })


@public(["POST"])
def quiz_submit(request, quiz_id):
    """Body: {"answers": {"<question_id>": <choice_id>}}. Nothing is saved."""
    quiz = get_object_or_404(Quiz, pk=quiz_id, is_published=True)
    answers = request.data.get("answers") if isinstance(request.data, dict) else None
    if not isinstance(answers, dict):
        return Response({"error": "answers must be an object"}, status=400)

    results, score = [], 0
    for q in quiz.questions.prefetch_related("choices").order_by("id"):
        correct = next((c.id for c in q.choices.all() if c.is_correct), None)
        chosen = answers.get(str(q.id))
        is_right = correct is not None and chosen == correct
        score += is_right
        results.append({"question": q.id, "chosen": chosen, "correct": correct,
                        "is_right": is_right, "explanation": q.explanation})
    return Response({"score": score, "total": len(results), "results": results})


@public(["POST"])
def quiz_check(request, quiz_id):
    """Practice mode: check one answer. Blocked for one-attempt quizzes."""
    quiz = get_object_or_404(Quiz, pk=quiz_id, is_published=True, allow_retake=True)
    data = request.data if isinstance(request.data, dict) else {}
    try:
        q = quiz.questions.get(pk=int(data.get("question")))
    except (TypeError, ValueError, quiz.questions.model.DoesNotExist):
        return Response({"error": "unknown question"}, status=400)
    correct = q.choices.filter(is_correct=True).values_list("id", flat=True).first()
    return Response({"correct": correct, "explanation": q.explanation})


@public(["GET"])
def papers(request, course_id):
    course = get_object_or_404(Course, pk=course_id)
    rows = list(course.papers.filter(is_published=True).select_related("exam_type"))
    rows.sort(key=lambda p: p.exam_type.order)
    rows.sort(key=lambda p: p.year, reverse=True)  # stable: newest year first, then exam order
    link = lambda f: request.build_absolute_uri(f.url)
    types = {}
    for p in rows:
        types.setdefault(p.exam_type_id, {"id": p.exam_type_id, "label": p.exam_type.label, "order": p.exam_type.order})
    return Response({
        "types": sorted(types.values(), key=lambda t: t["order"]),
        "papers": [{
            "id": p.id, "title": p.title, "year": p.year, "exam_type": p.exam_type_id,
            "paper": link(p.paper_file),
            "answer": link(p.answer_file) if p.show_answer and p.answer_file else None,
        } for p in rows],
    })
