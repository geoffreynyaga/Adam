from datetime import timedelta
from types import SimpleNamespace
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone
from hypothesis import HealthCheck, given, settings
from hypothesis import strategies as st
from hypothesis.extra.django import TestCase as HypothesisTestCase
from mixer.backend.django import mixer
from rest_framework import status
from rest_framework.test import APIClient, APITestCase

from tasks.models import Project, Task, TaskStatus

User = get_user_model()


def make_user(email="test@example.com", password="pass"):
    return User.objects.create_user(email=email, password=password)


def make_task(user, **kwargs):
    defaults = {"title": "Write tests", "created_by": user}
    defaults.update(kwargs)
    return Task.objects.create(**defaults)


class TaskListHiddenFieldsTest(APITestCase):
    def setUp(self):
        self.user = make_user()
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)
        self.url = reverse("task-list")

    def test_default_list_excludes_future_snoozed(self):
        make_task(self.user, title="Visible task")
        make_task(
            self.user,
            title="Snoozed task",
            snoozed_until=timezone.now() + timedelta(hours=1),
        )
        res = self.client.get(self.url)
        titles = [t["title"] for t in res.data]
        self.assertIn("Visible task", titles)
        self.assertNotIn("Snoozed task", titles)
        self.assertEqual(len(titles), 1)

    def test_default_list_excludes_future_deferred(self):
        make_task(self.user, title="Visible task")
        make_task(
            self.user,
            title="Deferred task",
            deferred_until=timezone.now() + timedelta(days=3),
        )
        res = self.client.get(self.url)
        titles = [t["title"] for t in res.data]
        self.assertNotIn("Deferred task", titles)

    def test_past_snoozed_resurfaces(self):
        make_task(
            self.user,
            title="Past snooze",
            snoozed_until=timezone.now() - timedelta(minutes=5),
        )
        res = self.client.get(self.url)
        titles = [t["title"] for t in res.data]
        self.assertIn("Past snooze", titles)

    def test_filter_deferred_returns_only_currently_deferred(self):
        make_task(self.user, title="Visible task")
        make_task(
            self.user,
            title="Snoozed task",
            snoozed_until=timezone.now() + timedelta(hours=1),
        )
        make_task(
            self.user,
            title="Deferred task",
            deferred_until=timezone.now() + timedelta(days=3),
        )
        make_task(
            self.user,
            title="Past defer",
            deferred_until=timezone.now() - timedelta(minutes=5),
        )
        res = self.client.get(self.url, {"filter": "deferred"})
        titles = [t["title"] for t in res.data]
        self.assertEqual(titles, ["Deferred task"])

    def test_include_hidden_returns_everything(self):
        make_task(self.user, title="Visible task")
        make_task(
            self.user,
            title="Snoozed task",
            snoozed_until=timezone.now() + timedelta(hours=1),
        )
        make_task(
            self.user,
            title="Deferred task",
            deferred_until=timezone.now() + timedelta(days=3),
        )
        res = self.client.get(self.url, {"include_hidden": "1"})
        titles = sorted(t["title"] for t in res.data)
        self.assertEqual(titles, ["Deferred task", "Snoozed task", "Visible task"])

    def test_list_serializer_exposes_new_fields(self):
        snooze = timezone.now() + timedelta(hours=2)
        make_task(
            self.user,
            title="Visible task",
            next_action="Open findings doc",
        )
        # Add a hidden task to confirm fields surface via include_hidden too.
        make_task(
            self.user,
            title="Snoozed task",
            snoozed_until=snooze,
        )
        res = self.client.get(self.url, {"include_hidden": "1"})
        by_title = {t["title"]: t for t in res.data}
        self.assertEqual(by_title["Visible task"]["next_action"], "Open findings doc")
        self.assertIsNone(by_title["Visible task"]["snoozed_until"])
        self.assertIsNotNone(by_title["Snoozed task"]["snoozed_until"])


class TaskUpdateHiddenFieldsTest(APITestCase):
    def setUp(self):
        self.user = make_user()
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)
        self.task = make_task(self.user, title="Submit Q2 findings")

    def test_patch_writes_next_action(self):
        url = reverse("task-detail", args=[self.task.pk])
        res = self.client.patch(url, {"next_action": "Open findings doc"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.task.refresh_from_db()
        self.assertEqual(self.task.next_action, "Open findings doc")

    def test_patch_writes_snoozed_until(self):
        snooze = timezone.now() + timedelta(hours=12)
        url = reverse("task-detail", args=[self.task.pk])
        res = self.client.patch(url, {"snoozed_until": snooze.isoformat()}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.task.refresh_from_db()
        self.assertIsNotNone(self.task.snoozed_until)

    def test_patch_writes_deferred_until(self):
        defer = timezone.now() + timedelta(days=4)
        url = reverse("task-detail", args=[self.task.pk])
        res = self.client.patch(url, {"deferred_until": defer.isoformat()}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.task.refresh_from_db()
        self.assertIsNotNone(self.task.deferred_until)

    def test_patch_clears_snoozed_until_with_null(self):
        self.task.snoozed_until = timezone.now() + timedelta(hours=1)
        self.task.save()
        url = reverse("task-detail", args=[self.task.pk])
        res = self.client.patch(url, {"snoozed_until": None}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.task.refresh_from_db()
        self.assertIsNone(self.task.snoozed_until)

    def test_patch_links_project_and_inherits_project_context(self):
        from core.models import JobContext
        from tasks.models import Project

        ctx = JobContext.objects.create(slug="canonical", name="Canonical", created_by=self.user)
        project = Project.objects.create(title="Docs refresh", context=ctx, created_by=self.user)
        url = reverse("task-detail", args=[self.task.pk])

        res = self.client.patch(url, {"project_id": project.pk}, format="json")

        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.task.refresh_from_db()
        self.assertEqual(self.task.project_id, project.id)
        self.assertEqual(self.task.context_id, ctx.id)

    def test_cannot_link_other_users_project(self):
        from tasks.models import Project

        other = make_user(email="other-project@example.com")
        project = Project.objects.create(title="Private work", created_by=other)
        url = reverse("task-detail", args=[self.task.pk])

        res = self.client.patch(url, {"project_id": project.pk}, format="json")

        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.task.refresh_from_db()
        self.assertIsNone(self.task.project_id)


class ProjectApiTest(APITestCase):
    def setUp(self):
        self.user = make_user()
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def test_project_list_is_scoped_to_user_and_legacy_unowned_projects(self):
        from tasks.models import Project

        mine = Project.objects.create(title="My project", created_by=self.user)
        legacy = Project.objects.create(title="Legacy project")
        other = make_user(email="other-project-list@example.com")
        Project.objects.create(title="Other project", created_by=other)
        Project.objects.create(title="Archived project", created_by=self.user, status="archived")

        res = self.client.get(reverse("project-list"))

        self.assertEqual(res.status_code, status.HTTP_200_OK)
        ids = {project["id"] for project in res.data}
        self.assertIn(mine.id, ids)
        self.assertIn(legacy.id, ids)
        self.assertEqual(len(ids), 2)

    def test_project_create_sets_owner(self):
        from tasks.models import Project

        res = self.client.post(reverse("project-create"), {"title": "Launch polish"}, format="json")

        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        project = Project.objects.get(pk=res.data["id"])
        self.assertEqual(project.created_by_id, self.user.id)

    def test_task_create_cannot_link_other_users_project(self):
        from tasks.models import Project

        other = make_user(email="other-project-create@example.com")
        project = Project.objects.create(title="Private work", created_by=other)

        res = self.client.post(
            reverse("task-create"),
            {"title": "Review private work", "priority": 3, "project_id": project.pk},
            format="json",
        )

        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(Task.objects.filter(title="Review private work").exists())


class CaptureAutoDoneTest(APITestCase):
    def setUp(self):
        from core.models import JobContext

        self.user = make_user()
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)
        self.context = JobContext.objects.create(
            slug="canonical", name="Canonical", created_by=self.user
        )
        self.url = reverse("capture-process")

    def _testing_config(self, key, default=None, cast=None):
        if key == "IS_CLAUDE_TESTING":
            return True
        return default

    def test_done_capture_is_saved_completed_without_preview(self):
        from intelligence.models import AIInteraction

        with patch("intelligence.api.capture_views.config", side_effect=self._testing_config):
            res = self.client.post(
                self.url,
                {"raw": "closed the PR for project docs", "job_context": self.context.slug},
                format="json",
            )

        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["previews"], [])
        self.assertEqual(len(res.data["auto_completed"]), 1)

        task = Task.objects.get(created_by=self.user)
        self.assertEqual(task.status, "completed")
        self.assertIsNotNone(task.completed_at)
        self.assertEqual(task.completion_signal, "closed the PR for project docs")
        self.assertEqual(
            AIInteraction.objects.filter(user=self.user, outcome="confirmed").count(), 1
        )

    def test_future_capture_still_returns_preview(self):
        with patch("intelligence.api.capture_views.config", side_effect=self._testing_config):
            res = self.client.post(
                self.url,
                {"raw": "close the PR for project docs", "job_context": self.context.slug},
                format="json",
            )

        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["auto_completed"], [])
        self.assertEqual(len(res.data["previews"]), 1)
        self.assertFalse(Task.objects.filter(created_by=self.user).exists())

    def test_voice_future_capture_is_saved_without_preview(self):
        with patch("intelligence.api.capture_views.config", side_effect=self._testing_config):
            res = self.client.post(
                self.url,
                {
                    "raw": "close the PR for project docs",
                    "job_context": self.context.slug,
                    "is_voice": True,
                    "source": "voice",
                },
                format="json",
            )

        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["previews"], [])
        self.assertEqual(res.data["auto_completed"], [])
        self.assertEqual(len(res.data["auto_saved"]), 1)

        task = Task.objects.get(created_by=self.user)
        self.assertEqual(task.status, "active")
        self.assertEqual(task.title, "Captured: close the PR for project docs")


class CaptureHierarchyTest(APITestCase):
    def setUp(self):
        from core.models import JobContext

        self.user = make_user(email="capture-hierarchy@example.com")
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)
        self.context = JobContext.objects.create(
            slug="capture-canonical",
            name="Capture Canonical",
            created_by=self.user,
        )

    def _task_payload(self):
        return {
            "title": "Publish secure development standards",
            "context_slug": self.context.slug,
            "priority": 3,
            "estimated_minutes": 120,
            "collaborator_ids": [],
            "project_id": None,
            "status": "active",
            "new_project": {
                "title": "SSDLC",
                "description": "Define and publish secure development standards.",
            },
            "subtasks": [
                {"title": "Draft security standards document"},
                {"title": "Request engineering review"},
                {"title": "Publish approved standards"},
            ],
        }

    def test_confirm_creates_project_parent_and_ordered_subtasks(self):
        response = self.client.post(
            reverse("capture-confirm"),
            {
                "task": self._task_payload(),
                "claude_output": {},
                "raw": "Create the SSDLC project and write our security standards.",
                "job_context": self.context.slug,
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        project = Project.objects.get(created_by=self.user, title="SSDLC")
        parent = Task.top_level.get(created_by=self.user)
        self.assertEqual(parent.project, project)
        self.assertEqual(parent.context, self.context)
        self.assertTrue(parent.ai_generated)
        self.assertEqual(
            list(parent.subtasks.order_by("order").values_list("title", "order")),
            [
                ("Draft security standards document", 0),
                ("Request engineering review", 1),
                ("Publish approved standards", 2),
            ],
        )
        self.assertTrue(
            all(
                child.project_id == project.pk
                and child.context_id == self.context.pk
                and child.ai_generated
                for child in parent.subtasks.all()
            )
        )
        self.assertEqual(len(response.data["subtasks"]), 3)

    def test_confirm_reuses_matching_project(self):
        existing = Project.objects.create(
            title="SSDLC",
            context=self.context,
            created_by=self.user,
        )

        response = self.client.post(
            reverse("capture-confirm"),
            {"task": self._task_payload(), "job_context": self.context.slug},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Project.objects.filter(created_by=self.user, title="SSDLC").count(), 1)
        self.assertEqual(Task.top_level.get(created_by=self.user).project, existing)

    def test_invalid_subtask_does_not_create_any_part_of_bundle(self):
        payload = self._task_payload()
        payload["subtasks"] = [{"title": ""}]

        response = self.client.post(
            reverse("capture-confirm"),
            {"task": payload, "job_context": self.context.slug},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(Project.objects.filter(created_by=self.user).exists())
        self.assertFalse(Task.objects.filter(created_by=self.user).exists())

    def test_process_preserves_hierarchy_and_forces_strict_capture_tool(self):
        tool_input = {
            "title": "Ship maintainer-reviewed pull request",
            "job_context": self.context.slug,
            "priority": 3,
            "status": "active",
            "confidence": 0.96,
            "is_high_stakes": False,
            "stakes_reason": '<parameter name="subtasks">should not leak</parameter>',
            "new_project": {"title": "Maintainer workflow"},
            "subtasks": [
                {"title": "Notify repository maintainer"},
                {"title": "Open draft pull request"},
                {"title": "Request engineer review"},
                {"title": "Merge approved pull request"},
            ],
        }
        message = SimpleNamespace(
            content=[SimpleNamespace(type="tool_use", name="create_task", input=tool_input)],
            stop_reason="tool_use",
        )

        def test_config(key, default=None, cast=None):
            if key == "IS_CLAUDE_TESTING":
                return False
            if key == "ANTHROPIC_API_KEY":
                return "test-key"
            return default

        with (
            patch("intelligence.api.capture_views.config", side_effect=test_config),
            patch("intelligence.api.capture_views.anthropic.Anthropic") as anthropic_client,
        ):
            anthropic_client.return_value.messages.create.return_value = message
            response = self.client.post(
                reverse("capture-process"),
                {
                    "raw": "Notify the maintainer, open a draft PR, get review, then merge it.",
                    "job_context": self.context.slug,
                },
                format="json",
            )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data["previews"]), 1)
        preview_task = response.data["previews"][0]["task"]
        self.assertEqual(len(preview_task["subtasks"]), 4)
        self.assertEqual(preview_task["new_project"]["title"], "Maintainer workflow")
        self.assertEqual(preview_task["stakes_reason"], "")
        call_kwargs = anthropic_client.return_value.messages.create.call_args.kwargs
        self.assertEqual(call_kwargs["tool_choice"], {"type": "tool", "name": "create_task"})
        self.assertTrue(call_kwargs["tools"][0]["strict"])
        self.assertFalse(call_kwargs["tools"][0]["input_schema"]["additionalProperties"])

    def test_strict_capture_schema_requires_subtasks_container(self):
        """Strict sampling must not let hierarchy data escape into a string field."""
        from intelligence.tools import CREATE_TASK_TOOL

        schema = CREATE_TASK_TOOL["input_schema"]

        self.assertIn("subtasks", schema["required"])


class SubTaskCreateTest(APITestCase):
    def setUp(self):
        self.user = make_user()
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)
        self.parent = make_task(self.user, title="Ship onboarding doc")

    def test_create_subtask(self):
        url = reverse("subtask-create", args=[self.parent.pk])
        res = self.client.post(url, {"title": "Draft intro section", "order": 1}, format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data["title"], "Draft intro section")
        self.assertEqual(self.parent.subtasks.count(), 1)
        sub = self.parent.subtasks.first()
        self.assertEqual(sub.parent_id, self.parent.id)
        self.assertEqual(sub.order, 1)

    def test_subtask_excluded_from_top_level_list(self):
        url = reverse("subtask-create", args=[self.parent.pk])
        self.client.post(url, {"title": "Draft intro section"}, format="json")
        list_res = self.client.get(reverse("task-list"))
        titles = [t["title"] for t in list_res.data]
        self.assertIn("Ship onboarding doc", titles)
        self.assertNotIn("Draft intro section", titles)

    def test_cannot_create_subtask_under_subtask(self):
        first_url = reverse("subtask-create", args=[self.parent.pk])
        res = self.client.post(first_url, {"title": "Draft intro section"}, format="json")
        child_id = res.data["id"]
        nested_url = reverse("subtask-create", args=[child_id])
        nested = self.client.post(nested_url, {"title": "Tiny bullet point"}, format="json")
        self.assertEqual(nested.status_code, status.HTTP_400_BAD_REQUEST)

    def test_serializer_rejects_extra_fields(self):
        url = reverse("subtask-create", args=[self.parent.pk])
        # Passing a deadline should be silently dropped (not on the whitelist).
        res = self.client.post(
            url,
            {"title": "Draft intro section", "deadline": "2030-01-01T00:00:00Z", "priority": 1},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        sub = self.parent.subtasks.first()
        self.assertIsNone(sub.deadline)
        self.assertEqual(sub.priority, 3)  # default

    def test_cannot_create_subtask_on_other_users_task(self):
        other = make_user(email="other@example.com")
        other_task = make_task(other, title="Other persons task")
        url = reverse("subtask-create", args=[other_task.pk])
        res = self.client.post(url, {"title": "Sneaky subtask"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)

    def test_subtask_inherits_parent_context_and_project(self):
        from core.models import JobContext
        from tasks.models import Project

        ctx = JobContext.objects.create(slug="canonical", name="Canonical", created_by=self.user)
        proj = Project.objects.create(title="Onboarding", context=ctx, created_by=self.user)
        self.parent.context = ctx
        self.parent.project = proj
        self.parent.save()
        url = reverse("subtask-create", args=[self.parent.pk])
        self.client.post(url, {"title": "Draft intro section"}, format="json")
        sub = self.parent.subtasks.first()
        self.assertEqual(sub.context_id, ctx.id)
        self.assertEqual(sub.project_id, proj.id)


class TaskPromoteDemoteTest(APITestCase):
    def setUp(self):
        self.user = make_user()
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)
        self.parent = make_task(self.user, title="Top level")
        self.sub = make_task(self.user, title="Existing subtask", parent=self.parent)

    def test_promote_subtask_to_top_level(self):
        url = reverse("task-detail", args=[self.sub.pk])
        res = self.client.patch(url, {"parent": None}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.sub.refresh_from_db()
        self.assertIsNone(self.sub.parent_id)

    def test_demote_top_level_to_subtask(self):
        other_top = make_task(self.user, title="Another top level")
        url = reverse("task-detail", args=[other_top.pk])
        res = self.client.patch(url, {"parent": self.parent.pk}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        other_top.refresh_from_db()
        self.assertEqual(other_top.parent_id, self.parent.id)

    def test_demote_blocked_if_task_has_subtasks(self):
        # self.parent already has a subtask, so cannot become a subtask itself.
        another_top = make_task(self.user, title="Would-be parent")
        url = reverse("task-detail", args=[self.parent.pk])
        res = self.client.patch(url, {"parent": another_top.pk}, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_demote_blocked_under_subtask(self):
        # Setting parent to another subtask would create depth 2.
        loose = make_task(self.user, title="Loose task")
        url = reverse("task-detail", args=[loose.pk])
        res = self.client.patch(url, {"parent": self.sub.pk}, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_cannot_demote_under_other_users_task(self):
        other = make_user(email="other@example.com")
        other_top = make_task(other, title="Other persons top")
        loose = make_task(self.user, title="My loose task")
        url = reverse("task-detail", args=[loose.pk])
        res = self.client.patch(url, {"parent": other_top.pk}, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)


class TaskDeleteTest(APITestCase):
    def setUp(self):
        self.user = make_user()
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)
        self.task = make_task(self.user, title="Delete me")

    def test_owner_can_delete(self):
        url = reverse("task-detail", args=[self.task.pk])
        res = self.client.delete(url)
        self.assertEqual(res.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Task.objects.filter(pk=self.task.pk).exists())

    def test_other_user_cannot_delete(self):
        other = make_user(email="other@example.com")
        client = APIClient()
        client.force_authenticate(user=other)
        url = reverse("task-detail", args=[self.task.pk])
        res = client.delete(url)
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)
        self.assertTrue(Task.objects.filter(pk=self.task.pk).exists())

    def test_delete_parent_cascades_to_subtasks(self):
        sub = make_task(self.user, title="Subtask", parent=self.task)
        url = reverse("task-detail", args=[self.task.pk])
        res = self.client.delete(url)
        self.assertEqual(res.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Task.objects.filter(pk=sub.pk).exists())


class TaskOrderPatchTest(APITestCase):
    def setUp(self):
        self.user = make_user()
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)
        self.parent = make_task(self.user, title="Parent")
        self.sub = make_task(self.user, title="Sub", parent=self.parent, order=0)

    def test_patch_order_persists(self):
        url = reverse("task-detail", args=[self.sub.pk])
        res = self.client.patch(url, {"order": 5}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.sub.refresh_from_db()
        self.assertEqual(self.sub.order, 5)


class HighStakesCapTest(APITestCase):
    def setUp(self):
        self.user = make_user()
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def _flag(self, task, reason=""):
        url = reverse("task-detail", args=[task.pk])
        return self.client.patch(
            url,
            {"is_high_stakes": True, "stakes_reason": reason},
            format="json",
        )

    def test_can_flag_up_to_three(self):
        tasks = [make_task(self.user, title=f"Task {i}") for i in range(3)]
        for t in tasks:
            res = self._flag(t, reason="matters")
            self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(
            Task.objects.filter(created_by=self.user, is_high_stakes=True).count(),
            3,
        )

    def test_fourth_flag_blocked(self):
        tasks = [make_task(self.user, title=f"Task {i}") for i in range(4)]
        for t in tasks[:3]:
            self._flag(t)
        res = self._flag(tasks[3])
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("is_high_stakes", res.data)

    def test_completed_high_stakes_does_not_count(self):
        tasks = [make_task(self.user, title=f"Task {i}") for i in range(3)]
        for t in tasks:
            self._flag(t)
        # Mark one completed, freeing a slot.
        url = reverse("task-detail", args=[tasks[0].pk])
        self.client.patch(url, {"status": "completed"}, format="json")

        new_task = make_task(self.user, title="New high stakes")
        res = self._flag(new_task)
        self.assertEqual(res.status_code, status.HTTP_200_OK)

    def test_subtask_cannot_be_high_stakes(self):
        parent = make_task(self.user, title="Parent")
        sub = make_task(self.user, title="Sub", parent=parent)
        res = self._flag(sub)
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_other_users_high_stakes_do_not_count(self):
        other = make_user(email="other@example.com")
        for i in range(3):
            t = make_task(other, title=f"Other {i}", is_high_stakes=True)
            t.save()
        my_task = make_task(self.user, title="Mine")
        res = self._flag(my_task)
        self.assertEqual(res.status_code, status.HTTP_200_OK)


class TaskDepthGuardTest(APITestCase):
    def setUp(self):
        self.user = make_user()
        self.parent = make_task(self.user, title="Top level")
        self.sub = make_task(self.user, title="Existing subtask", parent=self.parent)

    def test_save_rejects_depth_two(self):
        from django.core.exceptions import ValidationError

        leaf = Task(title="Would be grandchild", parent=self.sub, created_by=self.user)
        with self.assertRaises(ValidationError):
            leaf.save()


# ─── Boss-of-day validation ───────────────────────────────────────────────────
#
# Three rules enforced in Task.clean():
#   1. Subtasks (parent set) cannot be is_boss_of_day=True.
#   2. An already-completed task cannot be promoted to boss-of-day
#      (detected via _original_status snapshot in __init__).
#   3. The active->completed transition keeps the silent auto-clear in save()
#      so completing an active boss-task just clears the flag, no error.


class BossOfDaySubtaskValidationTest(TestCase):
    """Subtasks cannot be boss-of-day. Mirrors the existing is_high_stakes rule."""

    def setUp(self):
        self.user = make_user(email="boss-subtask@example.com")
        self.parent = mixer.blend(
            Task,
            title=mixer.faker.sentence(nb_words=3),
            created_by=self.user,
            parent=None,
        )

    def test_subtask_boss_of_day_raises(self):
        subtask = Task(
            title="Sub problem",
            parent=self.parent,
            created_by=self.user,
            is_boss_of_day=True,
        )
        with self.assertRaises(ValidationError) as cm:
            subtask.full_clean()
        self.assertIn("is_boss_of_day", cm.exception.message_dict)
        self.assertIn("Subtasks cannot be boss", str(cm.exception.message_dict["is_boss_of_day"]))

    def test_top_level_boss_of_day_allowed(self):
        top = Task(
            title="Top problem",
            created_by=self.user,
            is_boss_of_day=True,
        )
        top.full_clean()
        top.save()
        self.assertTrue(top.is_boss_of_day)


class BossOfDaySubtaskHypothesisTest(HypothesisTestCase):
    """Property-based: any priority/title combo on a subtask is rejected."""

    @classmethod
    def setUpTestData(cls):
        cls.user = make_user(email="boss-subtask-hyp@example.com")
        cls.parent = mixer.blend(
            Task,
            title="Parent for hypothesis",
            created_by=cls.user,
            parent=None,
        )

    @settings(
        suppress_health_check=[HealthCheck.function_scoped_fixture],
        max_examples=20,
        deadline=None,
    )
    @given(
        title=st.text(min_size=1, max_size=50).filter(lambda s: s.strip()),
        priority=st.integers(min_value=1, max_value=5),
    )
    def test_subtask_boss_always_rejected(self, title, priority):
        sub = Task(
            title=title,
            parent=self.parent,
            priority=priority,
            created_by=self.user,
            is_boss_of_day=True,
        )
        with self.assertRaises(ValidationError):
            sub.full_clean()


class BossOfDayCompletedValidationTest(TestCase):
    """Already-completed tasks cannot be promoted to boss-of-day."""

    def setUp(self):
        self.user = make_user(email="boss-completed@example.com")

    def test_promote_completed_task_raises(self):
        task = mixer.blend(
            Task,
            title=mixer.faker.sentence(nb_words=3),
            created_by=self.user,
            parent=None,
            status=TaskStatus.COMPLETED,
            completed_at=timezone.now(),
            is_boss_of_day=False,
        )
        # Reload to refresh _original_status snapshot from DB.
        task = Task.objects.get(pk=task.pk)
        task.is_boss_of_day = True

        with self.assertRaises(ValidationError) as cm:
            task.full_clean()
        self.assertIn("is_boss_of_day", cm.exception.message_dict)
        self.assertIn("Completed tasks", str(cm.exception.message_dict["is_boss_of_day"]))

    def test_active_to_completed_keeps_boss_flag_for_training(self):
        """Completing a boss-of-day task RETAINS the flag as training history."""
        task = mixer.blend(
            Task,
            title=mixer.faker.sentence(nb_words=3),
            created_by=self.user,
            parent=None,
            status=TaskStatus.ACTIVE,
            is_boss_of_day=True,
        )
        task = Task.objects.get(pk=task.pk)
        self.assertTrue(task.is_boss_of_day)

        task.status = TaskStatus.COMPLETED
        task.full_clean()
        task.save()
        task.refresh_from_db()
        self.assertTrue(
            task.is_boss_of_day,
            'completed boss tasks must keep the flag so historical "this was boss" data survives',
        )
        self.assertEqual(task.status, TaskStatus.COMPLETED)

    def test_reopened_task_can_become_boss(self):
        """Completed task -> active -> boss-of-day should work (no original-completed lock)."""
        task = mixer.blend(
            Task,
            title=mixer.faker.sentence(nb_words=3),
            created_by=self.user,
            parent=None,
            status=TaskStatus.COMPLETED,
            is_boss_of_day=False,
        )
        task = Task.objects.get(pk=task.pk)
        task.status = TaskStatus.ACTIVE
        task.save()

        # Re-fetch so _original_status snapshots as ACTIVE.
        task = Task.objects.get(pk=task.pk)
        task.is_boss_of_day = True
        task.full_clean()
        task.save()
        task.refresh_from_db()
        self.assertTrue(task.is_boss_of_day)


class BossOfDayDeferSnoozeClearTest(TestCase):
    """Deferring or snoozing a boss task strips the flag — it cannot be both today's
    focus and hidden from today's list."""

    def setUp(self):
        self.user = make_user(email="boss-defer@example.com")

    def _boss_task(self):
        return mixer.blend(
            Task,
            title=mixer.faker.sentence(nb_words=3),
            created_by=self.user,
            parent=None,
            status=TaskStatus.ACTIVE,
            is_boss_of_day=True,
        )

    def test_defer_clears_boss_flag(self):
        task = self._boss_task()
        task = Task.objects.get(pk=task.pk)
        task.deferred_until = timezone.now() + timedelta(days=1)
        task.save()
        task.refresh_from_db()
        self.assertFalse(task.is_boss_of_day)

    def test_snooze_clears_boss_flag(self):
        task = self._boss_task()
        task = Task.objects.get(pk=task.pk)
        task.snoozed_until = timezone.now() + timedelta(hours=4)
        task.save()
        task.refresh_from_db()
        self.assertFalse(task.is_boss_of_day)

    def test_past_defer_does_not_clear(self):
        """A defer_until in the past means the task is no longer hidden, so the
        flag should survive — only a future-dated defer is an actual defer."""
        task = self._boss_task()
        task = Task.objects.get(pk=task.pk)
        task.deferred_until = timezone.now() - timedelta(days=1)
        task.save()
        task.refresh_from_db()
        self.assertTrue(task.is_boss_of_day)

    def test_past_snooze_does_not_clear(self):
        task = self._boss_task()
        task = Task.objects.get(pk=task.pk)
        task.snoozed_until = timezone.now() - timedelta(hours=1)
        task.save()
        task.refresh_from_db()
        self.assertTrue(task.is_boss_of_day)


class BossOfDayBulkClearPreservesCompletedTest(TestCase):
    """Setting a new active boss must clear OTHER active bosses, but must
    preserve completed boss history (training data)."""

    def setUp(self):
        self.user = make_user(email="boss-bulk@example.com")

    def test_promoting_new_active_boss_preserves_completed_boss(self):
        old_completed = mixer.blend(
            Task,
            title="Old completed boss",
            created_by=self.user,
            parent=None,
            status=TaskStatus.COMPLETED,
            completed_at=timezone.now() - timedelta(days=2),
            is_boss_of_day=True,
        )
        old_active = mixer.blend(
            Task,
            title="Old still-active boss",
            created_by=self.user,
            parent=None,
            status=TaskStatus.ACTIVE,
            is_boss_of_day=True,
        )
        new = mixer.blend(
            Task,
            title="New boss today",
            created_by=self.user,
            parent=None,
            status=TaskStatus.ACTIVE,
            is_boss_of_day=False,
        )

        new = Task.objects.get(pk=new.pk)
        new.is_boss_of_day = True
        new.save()

        old_completed.refresh_from_db()
        old_active.refresh_from_db()
        new.refresh_from_db()

        self.assertTrue(
            old_completed.is_boss_of_day,
            "completed boss must keep flag — bulk-clear should exclude completed rows",
        )
        self.assertFalse(
            old_active.is_boss_of_day,
            "previously-active boss must be cleared so only one active boss exists",
        )
        self.assertTrue(new.is_boss_of_day)


class ClearBossOfDayCeleryTest(TestCase):
    """The midnight Celery wipe clears active boss flags but preserves completed ones."""

    def setUp(self):
        self.user = make_user(email="boss-celery@example.com")

    def test_celery_clear_preserves_completed_boss(self):
        from tasks.tasks import clear_boss_of_day

        completed_boss = mixer.blend(
            Task,
            title="Yesterday completed boss",
            created_by=self.user,
            parent=None,
            status=TaskStatus.COMPLETED,
            completed_at=timezone.now(),
            is_boss_of_day=True,
        )
        active_boss = mixer.blend(
            Task,
            title="Yesterday active boss",
            created_by=self.user,
            parent=None,
            status=TaskStatus.ACTIVE,
            is_boss_of_day=True,
        )

        result = clear_boss_of_day()

        completed_boss.refresh_from_db()
        active_boss.refresh_from_db()
        self.assertEqual(result["cleared"], 1)
        self.assertTrue(completed_boss.is_boss_of_day)
        self.assertFalse(active_boss.is_boss_of_day)
