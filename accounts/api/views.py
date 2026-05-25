from django.contrib.auth import authenticate
from rest_framework.authtoken.models import Token
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView


class MeAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        return Response(
            {
                "id": user.pk,
                "first_name": user.first_name,
                "last_name": user.last_name,
                "email": user.email,
            }
        )


class MobileLoginAPIView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        # print('MobileLoginAPIView called with data:', request.data)
        email = request.data.get("email", "").strip().lower()
        password = request.data.get("password", "")

        if not email or not password:
            return Response({"detail": "Email and password are required."}, status=400)

        user = authenticate(request, username=email, password=password)
        if not user:
            return Response({"detail": "Invalid credentials."}, status=400)

        token, _ = Token.objects.get_or_create(user=user)

        push_token = request.data.get("expo_push_token", "").strip()
        if push_token and user.expo_push_token != push_token:
            user.expo_push_token = push_token
            user.save(update_fields=["expo_push_token"])

        return Response(
            {
                "token": token.key,
                "user": {
                    "id": user.pk,
                    "email": user.email,
                    "first_name": user.first_name,
                    "last_name": user.last_name,
                },
            }
        )


class MobileLogoutAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        Token.objects.filter(user=request.user).delete()
        if request.user.expo_push_token:
            request.user.expo_push_token = ""  # nosec B105 - clearing token field, not a password literal
            request.user.save(update_fields=["expo_push_token"])
        return Response(status=204)


class RegisterPushTokenAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        token = request.data.get("expo_push_token", "").strip()
        if not token:
            return Response({"detail": "expo_push_token is required."}, status=400)
        request.user.expo_push_token = token
        request.user.save(update_fields=["expo_push_token"])
        return Response(status=204)
