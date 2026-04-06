from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from tasks.models import Project, Task

from .serializers import ProjectSerializer, TaskCreateSerializer, TaskListSerializer, TaskUpdateSerializer


# ─── Projects ─────────────────────────────────────────────────────────────────

class ProjectListView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=['Projects'],
        summary='List active projects',
        description='Returns all projects that are not archived, ordered by most recently created.',
        responses={200: ProjectSerializer(many=True)},
    )
    def get(self, request: Request) -> Response:
        qs = Project.objects.exclude(status='archived').order_by('-created_at')
        serializer = ProjectSerializer(qs, many=True)
        return Response(serializer.data)


class ProjectCreateView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=['Projects'],
        summary='Create a project',
        description='Creates a new project. `created_by` is set automatically from the authenticated user.',
        request=ProjectSerializer,
        responses={201: ProjectSerializer},
    )
    def post(self, request: Request) -> Response:
        serializer = ProjectSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(created_by=request.user)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


@extend_schema(tags=['Projects'])
class ProjectRetrieveUpdateView(generics.RetrieveUpdateAPIView):
    serializer_class = ProjectSerializer
    permission_classes = [IsAuthenticated]
    queryset = Project.objects.all()


# ─── Tasks ────────────────────────────────────────────────────────────────────

class TaskListView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=['Tasks'],
        summary='List tasks',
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
                name='status',
                type=str,
                location=OpenApiParameter.QUERY,
                description='Filter by status. Omit to exclude completed. Pass `all` for every task.',
                required=False,
                enum=['all', 'active', 'completed', 'snoozed', 'stale'],
            ),
        ],
        responses={200: TaskListSerializer(many=True)},
    )
    def get(self, request: Request) -> Response:
        qs = Task.objects.filter(created_by=request.user)

        status_param = request.query_params.get('status')
        if status_param and status_param != 'all':
            qs = qs.filter(status=status_param)
        elif not status_param:
            # Default: exclude completed — used by WarRoom and Focus
            qs = qs.exclude(status='completed')

        qs = qs.order_by('deadline', 'priority')
        serializer = TaskListSerializer(qs, many=True)
        return Response(serializer.data)


class TaskCreateView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=['Tasks'],
        summary='Create a task',
        description="""
            Creates a new task. `created_by` is set automatically from the authenticated user.

            **Field notes:**
            - `priority` — 1 (highest) to 5 (lowest). Drives the computed `villain_level` property.
            - `villain_level` — read-only, derived from priority: 1–2 → boss, 3 → elite, 4–5 → minion.
            - `actual_minutes` — read-only, populated later by the focus session system.
            - `project_id` — optional UUID of an existing project. Omit for standalone tasks.
            - `collaborator_ids` — optional list of contact UUIDs.
            - Task `title` must start with a verb (e.g. "Review auth PR", "Submit Q2 forecast").
        """,
        request=TaskCreateSerializer,
        responses={
            201: TaskCreateSerializer,
            400: OpenApiResponse(description='Validation error'),
        },
    )
    def post(self, request: Request) -> Response:
        serializer = TaskCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(created_by=request.user)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


@extend_schema(
    tags=['Tasks'],
    summary='Retrieve or update a task',
    description='Fetch full task detail or partially update fields. `villain_level` and `actual_minutes` are read-only.',
)
class TaskRetrieveUpdateView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsAuthenticated]
    queryset = Task.objects.all()

    def get_serializer_class(self):
        if self.request.method == 'PATCH':
            return TaskUpdateSerializer
        if self.request.method == 'PUT':
            return TaskCreateSerializer
        return TaskListSerializer
