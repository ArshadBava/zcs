from django.test import TestCase

from .models import Chapter, Course, Question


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

    def test_csv_import(self):
        from django.contrib.auth.models import User
        from django.core.files.uploadedfile import SimpleUploadedFile

        self.client.force_login(User.objects.create_superuser("t", "t@example.com", "pw"))
        data = "question,a,b,c,d,correct,explanation\n1+1?,2,3,,,A,Sum\n".encode("utf-8-sig")
        self.client.post(f"/admin/core/quiz/{self.quiz.id}/change/", {
            "chapter": self.quiz.chapter_id, "title": "Q", "is_published": "on",
            "import_csv": SimpleUploadedFile("q.csv", data),
        })
        question = self.quiz.questions.get(text="1+1?")
        self.assertEqual(question.choices.get(is_correct=True).text, "2")

    def test_practice_check(self):
        r = self.client.post(self.url + "check/", {"question": self.q.id}, content_type="application/json")
        self.assertEqual(r.json()["correct"], self.right.id)
        self.quiz.allow_retake = False
        self.quiz.save()
        r = self.client.post(self.url + "check/", {"question": self.q.id}, content_type="application/json")
        self.assertEqual(r.status_code, 404)


class MaterialTests(TestCase):
    def test_only_pdf_shown(self):
        import tempfile
        from django.core.files.uploadedfile import SimpleUploadedFile
        from django.test import override_settings

        with override_settings(MEDIA_ROOT=tempfile.mkdtemp()):
            chapter = Chapter.objects.create(course=Course.objects.create(level="11", subject="CS"), number=1, title="T")
            for name in ("a.pdf", "b.pptx"):
                chapter.materials.create(kind="ppt", title=name, file=SimpleUploadedFile(name, b"x"))
            titles = [m["title"] for m in self.client.get(f"/api/chapters/{chapter.id}/").json()["materials"]]
        self.assertEqual(titles, ["a.pdf"])


class TeacherPanelTests(TestCase):
    def setUp(self):
        from django.contrib.auth.models import Group, User

        self.teacher = User.objects.create_user("t1", password="pass12345")
        self.teacher.groups.add(Group.objects.create(name="Teachers"))
        self.course = Course.objects.create(level="12", subject="Computer Science")
        self.chapter = Chapter.objects.create(course=self.course, number=1, title="One")
        self.quiz = self.chapter.quizzes.create(title="Quiz")

    def post(self, url, data):
        return self.client.post(url, data, content_type="application/json")

    def test_needs_login(self):
        self.assertEqual(self.client.get("/api/teacher/chapters/").status_code, 403)

    def test_student_account_blocked(self):
        from django.contrib.auth.models import User

        User.objects.create_user("s1", password="pass12345")
        self.assertEqual(self.post("/api/teacher/login/", {"username": "s1", "password": "pass12345"}).status_code, 400)

    def test_login_and_csrf_cookie(self):
        self.assertIn("csrftoken", self.client.get("/api/teacher/me/").cookies)
        r = self.post("/api/teacher/login/", {"username": "t1", "password": "pass12345"})
        self.assertEqual(r.json()["username"], "t1")

    def test_question_rules(self):
        self.client.force_login(self.teacher)
        bad = {"quiz": self.quiz.id, "text": "Q?", "explanation": "", "choices": [
            {"text": "a", "is_correct": True}, {"text": "b", "is_correct": True}]}
        self.assertEqual(self.post("/api/teacher/questions/", bad).status_code, 400)
        bad["choices"][1]["is_correct"] = False
        r = self.post("/api/teacher/questions/", bad)
        self.assertEqual(r.status_code, 201)
        self.assertEqual(Question.objects.get().choices.count(), 2)

    def test_pdf_only_upload(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        import tempfile
        from django.test import override_settings

        self.client.force_login(self.teacher)
        with override_settings(MEDIA_ROOT=tempfile.mkdtemp()):
            data = lambda name: {"chapter": self.chapter.id, "kind": "notes", "title": "N",
                                 "file": SimpleUploadedFile(name, b"%PDF-1.4")}
            self.assertEqual(self.client.post("/api/teacher/materials/", data("a.pptx")).status_code, 400)
            self.assertEqual(self.client.post("/api/teacher/materials/", data("a.pdf")).status_code, 201)
