"""Persistence helpers for AI task captures."""

from dataclasses import dataclass

from django.db import transaction
from django.db.models import Q
from django.utils.text import slugify
from rest_framework.exceptions import ValidationError

from tasks.api.serializers import (
    ProjectSerializer,
    SubTaskCreateSerializer,
    TaskCreateSerializer,
)
from tasks.models import Project, Task


@dataclass(frozen=True)
class CaptureTaskBundle:
    task: Task
    project: Project | None
    project_created: bool


def create_capture_task_bundle(
    *,
    user,
    task_data: dict,
    serializer_context: dict | None = None,
) -> CaptureTaskBundle:
    """Create a captured parent task, its ordered subtasks, and optional project.

    All database writes share one transaction. A requested project whose title or
    generated slug already belongs to the user is reused instead of duplicated.
    """

    serializer_context = serializer_context or {}
    parent_data = dict(task_data)
    raw_subtasks = parent_data.pop("subtasks", []) or []
    new_project_data = parent_data.pop("new_project", None)

    if not isinstance(raw_subtasks, list):
        raise ValidationError({"subtasks": "Expected a list of subtasks."})
    if new_project_data is not None and not isinstance(new_project_data, dict):
        raise ValidationError({"new_project": "Expected a project object."})

    subtask_serializers = []
    for order, subtask_data in enumerate(raw_subtasks):
        title = subtask_data.get("title") if isinstance(subtask_data, dict) else subtask_data
        serializer = SubTaskCreateSerializer(data={"title": title, "order": order})
        serializer.is_valid(raise_exception=True)
        subtask_serializers.append(serializer)

    project = None
    project_serializer = None
    if new_project_data and not parent_data.get("project_id"):
        title = str(new_project_data.get("title", "")).strip()
        if not title:
            raise ValidationError({"new_project": {"title": "This field is required."}})
        proposed_slug = slugify(title)[:100]
        project = (
            Project.objects.filter(created_by=user)
            .filter(Q(title__iexact=title) | Q(slug=proposed_slug))
            .first()
        )
        if project:
            parent_data["project_id"] = project.pk
        else:
            project_payload = {
                "title": title,
                "description": str(new_project_data.get("description", "")).strip(),
                "context_slug": parent_data.get("context_slug"),
            }
            project_serializer = ProjectSerializer(
                data=project_payload,
                context=serializer_context,
            )
            project_serializer.is_valid(raise_exception=True)

    task_serializer = TaskCreateSerializer(data=parent_data, context=serializer_context)
    task_serializer.is_valid(raise_exception=True)

    project_created = False
    with transaction.atomic():
        if project_serializer:
            project = project_serializer.save(created_by=user)
            project_created = True

        save_kwargs = {
            "created_by": user,
            "source": "manual",
            "ai_generated": True,
        }
        if project:
            save_kwargs["project"] = project
        task = task_serializer.save(**save_kwargs)

        for serializer in subtask_serializers:
            serializer.save(
                created_by=user,
                parent=task,
                context=task.context,
                project=task.project,
                source="manual",
                ai_generated=True,
            )

    return CaptureTaskBundle(
        task=task,
        project=project or task.project,
        project_created=project_created,
    )
