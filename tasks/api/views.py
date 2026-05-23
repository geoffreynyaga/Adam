from datetime import UTC, datetime, timedelta

from django.db.models import BooleanField, Case, F, Q, Value, When
from django.utils import timezone as django_timezone
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from tasks.models import Project, Task

from .serializers import (
    ProjectDetailSerializer,
    ProjectSerializer,
    SubTaskCreateSerializer,
    TaskCreateSerializer,
    TaskListSerializer,
    TaskUpdateSerializer,
)

# ─── Projects ─────────────────────────────────────────────────────────────────


class ProjectListView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Projects"],
        summary="List projects",
        description=(
            "Returns projects owned by the user. Default excludes archived. "
            "Use `?status=active|completed|archived|all` to filter."
        ),
        parameters=[
            OpenApiParameter(
                name="status",
                type=str,
                location=OpenApiParameter.QUERY,
                description="Filter by status. Omit to exclude archived. Pass `all` for every project.",
                required=False,
                enum=["active", "completed", "archived", "all"],
            ),
        ],
        responses={200: ProjectSerializer(many=True)},
    )
    def get(self, request: Request) -> Response:
        qs = (
            Project.objects.filter(Q(created_by=request.user) | Q(created_by__isnull=True))
            .select_related("context")
            .order_by("-created_at")
        )
        status_param = request.query_params.get("status")
        if status_param and status_param != "all":
            qs = qs.filter(status=status_param)
        elif not status_param:
            qs = qs.exclude(status="archived")
        serializer = ProjectSerializer(qs, many=True)
        return Response(serializer.data)


class ProjectCreateView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Projects"],
        summary="Create a project",
        description="Creates a new project. `created_by` is set automatically from the authenticated user.",
        request=ProjectSerializer,
        responses={201: ProjectSerializer},
    )
    def post(self, request: Request) -> Response:
        serializer = ProjectSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        serializer.save(created_by=request.user)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


@extend_schema(tags=["Projects"])
class ProjectRetrieveUpdateView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Project.objects.filter(
            Q(created_by=self.request.user) | Q(created_by__isnull=True)
        ).select_related("context")

    def get_serializer_class(self):
        # GET returns nested tasks for the detail screen; PATCH/PUT use the
        # lighter serializer so writes don't have to round-trip the task list.
        if self.request.method == "GET":
            return ProjectDetailSerializer
        return ProjectSerializer


# ─── Tasks ────────────────────────────────────────────────────────────────────


class TaskListView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Tasks"],
        summary="List tasks",
        description="""
            Returns tasks owned by the authenticated user.

            **Status filtering via `?status=` query param:**
            - No param — excludes completed tasks (default; used by WarRoom and Focus)
            - `all` — returns every task including completed
            - `active` / `completed` / `snoozed` / `stale` — returns only that status

            Tasks are ordered by urgency: earliest deadline first, then priority (1 first).
            This naturally places overdue tasks first and tasks without deadlines last.
        """,
        parameters=[
            OpenApiParameter(
                name="status",
                type=str,
                location=OpenApiParameter.QUERY,
                description="Filter by status. Omit to exclude completed. Pass `all` for every task.",
                required=False,
                enum=["all", "active", "completed", "snoozed", "stale"],
            ),
            OpenApiParameter(
                name="include_hidden",
                type=bool,
                location=OpenApiParameter.QUERY,
                description="If 1/true, include tasks whose snoozed_until or deferred_until are still in the future.",
                required=False,
            ),
            OpenApiParameter(
                name="filter",
                type=str,
                location=OpenApiParameter.QUERY,
                description="Special filter. `deferred` returns only tasks currently hidden by deferred_until.",
                required=False,
                enum=["deferred"],
            ),
        ],
        responses={200: TaskListSerializer(many=True)},
    )
    def get(self, request: Request) -> Response:
        # Top-level only. Subtasks are inlined via prefetch so the parent card can
        # render a checklist without hitting an extra endpoint per task.
        qs = Task.top_level.filter(created_by=request.user).prefetch_related("subtasks")
        now = django_timezone.now()

        status_param = request.query_params.get("status")
        if status_param and status_param != "all":
            qs = qs.filter(status=status_param)
        elif not status_param:
            # Default: exclude completed — used by WarRoom and Focus
            qs = qs.exclude(status="completed")

        filter_param = request.query_params.get("filter")
        if filter_param == "deferred":
            # Only currently-deferred tasks. Bypasses the hidden-until filter so
            # the Deferred view actually contains the deferred items.
            qs = qs.filter(deferred_until__gt=now).order_by("deferred_until")
            serializer = TaskListSerializer(qs, many=True)
            return Response(serializer.data)

        include_hidden = request.query_params.get("include_hidden", "").lower() in (
            "1",
            "true",
            "yes",
        )
        if not include_hidden:
            qs = qs.filter(Q(snoozed_until__isnull=True) | Q(snoozed_until__lte=now)).filter(
                Q(deferred_until__isnull=True) | Q(deferred_until__lte=now)
            )

        # Pin high-stakes tasks to the top only when they are due in <= 2 days
        # or have no deadline at all. High-stakes with a far-off deadline stays
        # in its natural place so the pin actually means "act now".
        pin_cutoff = now + timedelta(days=2)
        qs = qs.annotate(
            _pinned=Case(
                When(
                    is_high_stakes=True,
                    then=Case(
                        When(deadline__isnull=True, then=Value(True)),
                        When(deadline__lte=pin_cutoff, then=Value(True)),
                        default=Value(False),
                        output_field=BooleanField(),
                    ),
                ),
                default=Value(False),
                output_field=BooleanField(),
            ),
        ).order_by("-_pinned", "deadline", "priority")
        serializer = TaskListSerializer(qs, many=True)
        return Response(serializer.data)


class TaskCreateView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Tasks"],
        summary="Create a task",
        description="""
            Creates a new task. `created_by` is set automatically from the authenticated user.

            **Field notes:**
            - `priority` — 1 (highest) to 5 (lowest). Drives the theme-label tier client-side.
            - `is_boss_of_day` — optional boolean. When True, this task renders as the boss card; setting True on another task clears the previous one.
            - `actual_minutes` — read-only, populated later by the focus session system.
            - `project_id` — optional UUID of an existing project. Omit for standalone tasks.
            - `collaborator_ids` — optional list of contact UUIDs.
            - Task `title` must start with a verb (e.g. "Review auth PR", "Submit Q2 forecast").
        """,
        request=TaskCreateSerializer,
        responses={
            201: TaskCreateSerializer,
            400: OpenApiResponse(description="Validation error"),
        },
    )
    def post(self, request: Request) -> Response:
        serializer = TaskCreateSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        serializer.save(created_by=request.user)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class SubTaskCreateView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Tasks"],
        summary="Create a subtask",
        description=(
            "Creates a subtask under the given top-level task. Only `title` and "
            "`order` are accepted from the client. The parent FK is set from the URL."
        ),
        request=SubTaskCreateSerializer,
        responses={
            201: SubTaskCreateSerializer,
            400: OpenApiResponse(description="Validation error or attempt to nest under a subtask"),
            404: OpenApiResponse(description="Parent task not found"),
        },
    )
    def post(self, request: Request, parent_id: int) -> Response:
        try:
            parent = Task.objects.get(pk=parent_id, created_by=request.user)
        except Task.DoesNotExist:
            return Response({"detail": "Parent task not found."}, status=status.HTTP_404_NOT_FOUND)

        if parent.parent_id is not None:
            return Response(
                {"detail": "Subtasks cannot have subtasks."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = SubTaskCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        # Inherit context from parent so analytics stay consistent.
        serializer.save(
            created_by=request.user,
            parent=parent,
            context=parent.context,
            project=parent.project,
        )
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class WeeklyStatsView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Tasks"],
        summary="Weekly task statistics",
        description=(
            "Returns aggregated task metrics for the current calendar week (Mon-Sun). "
            'Used by the War Room "This Week" section.'
        ),
    )
    def get(self, request: Request) -> Response:
        now = datetime.now(tz=UTC)
        # Monday 00:00 UTC of the current week
        week_start = now - timedelta(
            days=now.weekday(),
            hours=now.hour,
            minutes=now.minute,
            seconds=now.second,
            microseconds=now.microsecond,
        )

        user = request.user

        completed_this_week = Task.objects.filter(
            created_by=user,
            status="completed",
            completed_at__gte=week_start,
        )
        total_completed = completed_this_week.count()

        # On-time = completed before or on the deadline
        on_time = (
            completed_this_week.filter(
                deadline__isnull=False,
                completed_at__lte=F("deadline"),
            ).count()
            if total_completed
            else 0
        )
        on_time_rate = round(on_time / total_completed * 100) if total_completed else 0

        overdue_count = Task.objects.filter(
            created_by=user,
            status__in=["active", "stale"],
            deadline__lt=now,
        ).count()

        ai_count = completed_this_week.filter(ai_generated=True).count()
        manual_count = total_completed - ai_count

        # Per-context breakdown
        from core.models import JobContext

        contexts = JobContext.objects.filter(created_by=user)
        context_breakdown = []
        for ctx in contexts:
            ctx_completed = completed_this_week.filter(context=ctx).count()
            ctx_active = Task.objects.filter(created_by=user, context=ctx, status="active").count()
            context_breakdown.append(
                {
                    "slug": ctx.slug,
                    "name": ctx.name,
                    "completed": ctx_completed,
                    "active": ctx_active,
                }
            )

        return Response(
            {
                "tasks_completed": total_completed,
                "tasks_overdue": overdue_count,
                "on_time_rate": on_time_rate,
                "ai_vs_manual": {"ai": ai_count, "manual": manual_count},
                "context_breakdown": context_breakdown,
            }
        )


@extend_schema(
    tags=["Tasks"],
    summary="Retrieve, update, or delete a task",
    description="Fetch full task detail, partially update fields, or delete the task. The queryset is scoped to the authenticated user.",
)
class TaskRetrieveUpdateView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Task.objects.filter(created_by=self.request.user)

    def get_serializer_class(self):
        if self.request.method == "PATCH":
            return TaskUpdateSerializer
        if self.request.method == "PUT":
            return TaskCreateSerializer
        return TaskListSerializer
