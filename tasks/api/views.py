from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from tasks.models import Project, Task

from .serializers import ProjectSerializer, TaskSerializer


# ─── Projects ─────────────────────────────────────────────────────────────────

class ProjectListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        qs = Project.objects.exclude(status='archived').order_by('-created_at')
        serializer = ProjectSerializer(qs, many=True)
        return Response(serializer.data)


class ProjectCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request: Request) -> Response:
        serializer = ProjectSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(created_by=request.user)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class ProjectRetrieveUpdateView(generics.RetrieveUpdateAPIView):
    serializer_class = ProjectSerializer
    permission_classes = [IsAuthenticated]
    queryset = Project.objects.all()


# ─── Tasks ────────────────────────────────────────────────────────────────────

class TaskListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        qs = Task.objects.filter(created_by=request.user)

        status_param = request.query_params.get('status')
        if status_param and status_param != 'all':
            qs = qs.filter(status=status_param)
        elif not status_param:
            # Default: exclude completed — used by WarRoom and Focus
            qs = qs.exclude(status='completed')

        qs = qs.order_by('priority', '-created_at')
        serializer = TaskSerializer(qs, many=True)
        return Response(serializer.data)


class TaskCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request: Request) -> Response:
        serializer = TaskSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(created_by=request.user)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class TaskRetrieveUpdateView(generics.RetrieveUpdateAPIView):
    serializer_class = TaskSerializer
    permission_classes = [IsAuthenticated]
    queryset = Task.objects.all()
