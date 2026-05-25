from unittest.mock import MagicMock, patch

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase

from focus.models import Distraction, FocusSession
from mood.models import Mood
from tasks.models import Task

User = get_user_model()


def make_user(email="test@example.com", password="pass"):
    return User.objects.create_user(email=email, password=password)


def make_task(user, estimated_minutes=60):
    return Task.objects.create(
        title="Write tests",
        created_by=user,
        estimated_minutes=estimated_minutes,
    )


def make_session(user, task, elapsed_seconds=0, status=FocusSession.Status.COMPLETED):
    return FocusSession.objects.create(
        user=user,
        task=task,
        kind=FocusSession.Kind.TASK,
        planned_minutes=task.estimated_minutes,
        started_at=timezone.now(),
        status=status,
        elapsed_seconds=elapsed_seconds,
        source=FocusSession.Source.MANUAL,
    )


class RemainingMinutesViewTest(APITestCase):
    def setUp(self):
        self.user = make_user()
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)
        self.task = make_task(self.user, estimated_minutes=60)

    def test_no_prior_sessions_returns_full_estimate(self):
        res = self.client.get(f"/api/focus/sessions/remaining/?task={self.task.pk}")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["remaining_minutes"], 60)
        self.assertEqual(res.data["prior_elapsed_seconds"], 0)
        self.assertEqual(res.data["prior_session_count"], 0)

    def test_one_prior_session_subtracts_elapsed(self):
        # 25 minutes already done (1500 seconds)
        make_session(self.user, self.task, elapsed_seconds=1500)
        res = self.client.get(f"/api/focus/sessions/remaining/?task={self.task.pk}")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["remaining_minutes"], 35)
        self.assertEqual(res.data["prior_elapsed_seconds"], 1500)
        self.assertEqual(res.data["prior_session_count"], 1)

    def test_multiple_sessions_accumulate(self):
        # 30 min session, then 20 min session = 50 min done, 10 remaining
        make_session(self.user, self.task, elapsed_seconds=1800)
        make_session(self.user, self.task, elapsed_seconds=1200)
        res = self.client.get(f"/api/focus/sessions/remaining/?task={self.task.pk}")
        self.assertEqual(res.data["remaining_minutes"], 10)
        self.assertEqual(res.data["prior_session_count"], 2)

    def test_minimum_is_five_minutes(self):
        # All 60 minutes done. Should return 5, not 0 or negative.
        make_session(self.user, self.task, elapsed_seconds=3600)
        res = self.client.get(f"/api/focus/sessions/remaining/?task={self.task.pk}")
        self.assertEqual(res.data["remaining_minutes"], 5)

    def test_running_sessions_not_counted(self):
        # A running session (not completed) should not reduce the budget.
        make_session(self.user, self.task, elapsed_seconds=1800, status=FocusSession.Status.RUNNING)
        res = self.client.get(f"/api/focus/sessions/remaining/?task={self.task.pk}")
        self.assertEqual(res.data["remaining_minutes"], 60)

    def test_cancelled_sessions_not_counted(self):
        make_session(
            self.user, self.task, elapsed_seconds=1800, status=FocusSession.Status.CANCELLED
        )
        res = self.client.get(f"/api/focus/sessions/remaining/?task={self.task.pk}")
        self.assertEqual(res.data["remaining_minutes"], 60)

    def test_other_users_sessions_not_counted(self):
        other = make_user("other@example.com")
        make_session(other, self.task, elapsed_seconds=1800)
        res = self.client.get(f"/api/focus/sessions/remaining/?task={self.task.pk}")
        self.assertEqual(res.data["remaining_minutes"], 60)

    def test_missing_task_param_returns_400(self):
        res = self.client.get("/api/focus/sessions/remaining/")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)


class DistractionCreateViewTest(APITestCase):
    def setUp(self):
        self.user = make_user()
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)
        self.task = make_task(self.user)
        self.session = make_session(self.user, self.task, status=FocusSession.Status.RUNNING)

    def test_create_distraction_saves_at_seconds(self):
        res = self.client.post(
            f"/api/focus/sessions/{self.session.pk}/distractions/",
            {"type": "mattermost", "at_seconds": 720, "note": "Mattermost ping"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        d = Distraction.objects.get(pk=res.data["id"])
        self.assertEqual(d.at_seconds, 720)
        self.assertEqual(d.type, "mattermost")
        self.assertEqual(d.session, self.session)

    def test_hyperfocus_drift_is_a_valid_distraction_type(self):
        res = self.client.post(
            f"/api/focus/sessions/{self.session.pk}/distractions/",
            {"type": "hyperfocus_drift", "at_seconds": 300},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

    def test_other_users_session_returns_404(self):
        other = make_user("other@example.com")
        other_task = make_task(other)
        other_session = make_session(other, other_task, status=FocusSession.Status.RUNNING)
        res = self.client.post(
            f"/api/focus/sessions/{other_session.pk}/distractions/",
            {"type": "mattermost", "at_seconds": 100},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)


class FocusSessionCreateTest(APITestCase):
    def setUp(self):
        self.user = make_user()
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)
        self.task = make_task(self.user)

    def test_create_session_sets_status_running(self):
        res = self.client.post(
            "/api/focus/sessions/",
            {"kind": "task", "task": self.task.pk, "planned_minutes": 30, "source": "manual"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        session = FocusSession.objects.get(pk=res.data["id"])
        self.assertEqual(session.status, FocusSession.Status.RUNNING)
        self.assertIsNotNone(session.started_at)

    def test_create_task_session_without_task_id_returns_400(self):
        res = self.client.post(
            "/api/focus/sessions/",
            {"kind": "task", "planned_minutes": 30, "source": "manual"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)


def _make_tool_use_block(name: str, inp: dict):
    block = MagicMock()
    block.type = "tool_use"
    block.name = name
    block.input = inp
    return block


class ParseSessionTextViewTest(APITestCase):
    def setUp(self):
        self.user = make_user()
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)
        self.task = make_task(self.user)
        self.session = make_session(self.user, self.task, status=FocusSession.Status.RUNNING)

    def _mock_claude(self, tool_use_blocks):
        mock_message = MagicMock()
        mock_message.content = tool_use_blocks
        mock_client = MagicMock()
        mock_client.messages.create.return_value = mock_message
        return mock_client

    @patch("mood.tasks.enrich_mood.delay")
    @patch("focus.api.views.anthropic.Anthropic")
    @patch("focus.api.views.Path.read_text", return_value="# Focus Review Skill")
    def test_multi_event_text_produces_distraction_and_mood(
        self, _mock_read, mock_anthropic, _mock_enrich
    ):
        mock_anthropic.return_value = self._mock_claude(
            [
                _make_tool_use_block(
                    "create_distraction",
                    {
                        "type": "mattermost",
                        "at_seconds": 720,
                        "note": "distracted by Slack at 12",
                    },
                ),
                _make_tool_use_block(
                    "create_mood",
                    {
                        "labels": ["anxious"],
                        "role": "during",
                        "source_kind": "focus_session_ui",
                        "note": "anxious about the deploy",
                    },
                ),
            ]
        )

        res = self.client.post(
            f"/api/focus/sessions/{self.session.pk}/parse-text/",
            {
                "text": "got distracted by Slack at 12 and felt anxious about the deploy",
                "elapsed_seconds": 720,
            },
            format="json",
        )

        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data["actions"]), 2)

        distraction = Distraction.objects.filter(session=self.session).first()
        self.assertIsNotNone(distraction)
        self.assertEqual(distraction.type, "mattermost")
        self.assertEqual(distraction.at_seconds, 720)
        self.assertEqual(distraction.session, self.session)

        mood = Mood.objects.filter(focus_session=self.session).first()
        self.assertIsNotNone(mood)
        self.assertIn("anxious", mood.labels)
        self.assertEqual(mood.role, "during")
        self.assertEqual(mood.focus_session, self.session)

    @patch("focus.api.views.anthropic.Anthropic")
    @patch("focus.api.views.Path.read_text", return_value="# Focus Review Skill")
    def test_neutral_note_appends_to_session_notes(self, _mock_read, mock_anthropic):
        mock_anthropic.return_value = self._mock_claude(
            [
                _make_tool_use_block(
                    "update_session_notes",
                    {
                        "append": "Need to refactor auth middleware before ship",
                    },
                ),
            ]
        )

        res = self.client.post(
            f"/api/focus/sessions/{self.session.pk}/parse-text/",
            {
                "text": "realized I need to refactor auth middleware before this can ship",
                "elapsed_seconds": 300,
            },
            format="json",
        )

        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.session.refresh_from_db()
        self.assertIn("auth middleware", self.session.notes)

    @patch("focus.api.views.Path.read_text", side_effect=FileNotFoundError)
    def test_missing_skill_file_returns_503(self, _mock_read):
        res = self.client.post(
            f"/api/focus/sessions/{self.session.pk}/parse-text/",
            {"text": "something happened"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)

    def test_other_users_session_returns_404(self):
        other = make_user("other2@example.com")
        other_session = make_session(other, make_task(other), status=FocusSession.Status.RUNNING)
        res = self.client.post(
            f"/api/focus/sessions/{other_session.pk}/parse-text/",
            {"text": "something"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)


class FocusSessionPatchNotesTest(APITestCase):
    def setUp(self):
        self.user = make_user()
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)
        self.task = make_task(self.user)
        self.session = make_session(self.user, self.task, status=FocusSession.Status.RUNNING)

    def test_patch_notes_updates_notes_field(self):
        res = self.client.patch(
            f"/api/focus/sessions/{self.session.pk}/notes/",
            {"notes": "Realized I need to refactor auth before this."},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.session.refresh_from_db()
        self.assertEqual(self.session.notes, "Realized I need to refactor auth before this.")

    def test_patch_notes_other_users_session_returns_404(self):
        other = make_user("other@example.com")
        other_session = make_session(other, make_task(other), status=FocusSession.Status.RUNNING)
        res = self.client.patch(
            f"/api/focus/sessions/{other_session.pk}/notes/",
            {"notes": "Sneaky note"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)
