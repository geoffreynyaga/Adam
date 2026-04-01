from django.contrib.auth import authenticate
from rest_framework.authtoken.models import Token
from rest_framework.response import Response
from rest_framework.views import APIView


class LoginAPIView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request):
        email = request.data.get('email')
        password = request.data.get('password')

        if not email or not password:
            return Response({'status': 'error', 'detail': 'Email and password are required.'}, status=400)

        user = authenticate(request, username=email, password=password)
        if user is None:
            return Response({'status': 'error', 'detail': 'Invalid credentials.'}, status=401)

        token, _ = Token.objects.get_or_create(user=user)
        return Response({'status': 'ok', 'token': token.key})
