from django.db.models import Q, QuerySet

from tasks.models import Task, TaskStatus

TERMINAL_TASK_NOTE = (
    "GitHub item is closed or merged; review this task and close it if it is no longer needed."
)


def task_reference_query(*, repo_name: str, url: str, number: int, item_type: str) -> Q:
    if item_type == "pr":
        fragments = [
            url,
            f"/pull/{number}",
            f"pull/{number}",
            f"PR #{number}",
            f"PR#{number}",
            f"pull request #{number}",
            f"{repo_name}#{number}",
        ]
    else:
        fragments = [
            url,
            f"/issues/{number}",
            f"issues/{number}",
            f"issue #{number}",
            f"issue#{number}",
            f"{repo_name}#{number}",
        ]

    query = Q()
    for fragment in fragments:
        query |= Q(title__icontains=fragment) | Q(ai_description__icontains=fragment)
    return query


def related_task_queryset(obj, *, item_type: str) -> QuerySet[Task]:
    number = obj.pr_number if item_type == "pr" else obj.issue_number
    return (
        Task.objects.filter(created_by=obj.repo.user, parent__isnull=True)
        .filter(
            task_reference_query(
                repo_name=obj.repo.repo_full_name,
                url=obj.url,
                number=number,
                item_type=item_type,
            )
        )
        .select_related("project")
    )


def github_item_terminal(obj) -> bool:
    return obj.state != "open" or bool(getattr(obj, "is_merged", False))


def github_item_attention_label(obj) -> str | None:
    if bool(getattr(obj, "is_merged", False)):
        return "Merged"
    if obj.state == "closed":
        return "Closed"
    if obj.state != "open":
        return obj.state.title()
    return None


def related_task_dicts(obj, *, item_type: str, limit: int | None = None) -> list[dict]:
    tasks = [
        {
            "id": task.id,
            "title": task.title,
            "status": task.status,
            "priority": task.priority,
            "deadline": task.deadline,
            "is_boss_of_day": task.is_boss_of_day,
            "project_title": task.project.title if task.project else None,
        }
        for task in related_task_queryset(obj, item_type=item_type)
    ]
    tasks.sort(
        key=lambda task: (task["status"] != TaskStatus.ACTIVE, task["priority"], task["title"])
    )
    return tasks[:limit] if limit else tasks


def has_active_related_tasks(obj, *, item_type: str) -> bool:
    return related_task_queryset(obj, item_type=item_type).filter(status=TaskStatus.ACTIVE).exists()


def requires_terminal_attention(obj, *, item_type: str) -> bool:
    return github_item_terminal(obj) and has_active_related_tasks(obj, item_type=item_type)
