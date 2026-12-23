from django.urls import include, path

from . import views

urlpatterns = [
    path("teacher/", include("core.teacher")),
    path("courses/", views.courses),
    path("courses/<int:course_id>/chapters/", views.chapters),
    path("courses/<int:course_id>/papers/", views.papers),
    path("chapters/<int:chapter_id>/", views.chapter_detail),
    path("quizzes/<int:quiz_id>/", views.quiz_detail),
    path("quizzes/<int:quiz_id>/check/", views.quiz_check),
    path("quizzes/<int:quiz_id>/submit/", views.quiz_submit),
]
