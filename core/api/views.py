from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from core.api.serializers import JobContextSerializer
from core.models import JobContext


class JobContextListAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = JobContext.objects.all()
        serializer = JobContextSerializer(qs, many=True)
        return Response(serializer.data)
