from django.test import TestCase

from .models import Chapter, Course


class QuizApiTests(TestCase):
    def setUp(self):
        course = Course.objects.create(level="12", subject="Computer Science")
        chapter = Chapter.objects.create(course=course, number=1, title="Test")
        self.quiz = chapter.quizzes.create(title="Q", is_published=True)
        self.q = self.quiz.questions.create(text="2+2?")
        self.right = self.q.choices.create(text="4", is_correct=True)
        self.q.choices.create(text="5")
        self.url = f"/api/quizzes/{self.quiz.id}/"

    def test_answers_hidden(self):
        self.assertNotIn("is_correct", self.client.get(self.url).content.decode())

    def test_scoring(self):
        r = self.client.post(self.url + "submit/", {"answers": {str(self.q.id): self.right.id}},
                             content_type="application/json")
        self.assertEqual(r.json()["score"], 1)

    def test_unpublished_hidden(self):
        self.quiz.is_published = False
        self.quiz.save()
        self.assertEqual(self.client.get(self.url).status_code, 404)
