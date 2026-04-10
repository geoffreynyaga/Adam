import logging

from django.db import IntegrityError
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from integrations.models import TrackedRepo, UserGitHubConfig
from integrations.api.serializers import (
    GitHubConfigStatusSerializer,
    GitHubConfigWriteSerializer,
    TrackedRepoSerializer,
)

logger = logging.getLogger(__name__)


class GitHubConfigView(APIView):
    """
    GET  /api/integrations/github/  — returns connection status.
    POST /api/integrations/github/  — saves username and optional token.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        try:
            cfg = request.user.github_config
            data = {
                'configured': True,
                'github_username': cfg.github_username,
                'has_token': cfg.has_token,
                'tracked_repos_count': TrackedRepo.objects.filter(user=request.user, is_active=True).count(),
            }
        except UserGitHubConfig.DoesNotExist:
            data = {
                'configured': False,
                'github_username': None,
                'has_token': False,
                'tracked_repos_count': 0,
            }
        return Response(GitHubConfigStatusSerializer(data).data)

    def post(self, request: Request) -> Response:
        serializer = GitHubConfigWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        cfg, _ = UserGitHubConfig.objects.get_or_create(user=request.user)
        cfg.github_username = serializer.validated_data['github_username']

        token = serializer.validated_data.get('token', '').strip()
        if token:
            cfg.set_token(token)

        cfg.save()
        logger.info('GitHub config saved for user %s', request.user)

        return Response({'status': 'saved'}, status=200)


class TrackedRepoListCreateView(APIView):
    """
    GET  /api/integrations/github/repos/  — list tracked repos.
    POST /api/integrations/github/repos/  — add a new tracked repo.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        repos = TrackedRepo.objects.filter(user=request.user).order_by('repo_full_name')
        return Response(TrackedRepoSerializer(repos, many=True).data)

    def post(self, request: Request) -> Response:
        serializer = TrackedRepoSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            repo = serializer.save(user=request.user)
        except IntegrityError:
            return Response(
                {'error': f"{request.data.get('repo_full_name', 'That repo')} is already being tracked."},
                status=409,
            )
        logger.info('TrackedRepo created: %s for user %s', repo.repo_full_name, request.user)
        return Response(TrackedRepoSerializer(repo).data, status=201)


class TrackedRepoDetailView(APIView):
    """
    DELETE /api/integrations/github/repos/<id>/  — remove a tracked repo.
    """
    permission_classes = [IsAuthenticated]

    def delete(self, request: Request, pk: int) -> Response:
        try:
            repo = TrackedRepo.objects.get(pk=pk, user=request.user)
        except TrackedRepo.DoesNotExist:
            return Response({'error': 'Not found.'}, status=404)
        repo.delete()
        return Response(status=204)
