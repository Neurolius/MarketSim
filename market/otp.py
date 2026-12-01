from django.utils import timezone
from rest_framework.permissions import BasePermission


OTP_VALIDITY_SECONDS = 60 * 60


def get_otp_expiration(request):
    otp_key = request.session.get("otp")
    if not otp_key or otp_key["user_id"] != request.user.pk:
        return None

    expires_at = otp_key["expires_at"]
    if expires_at > timezone.now().timestamp():
        return expires_at
    return None


class OTPRequired(BasePermission):
    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        return get_otp_expiration(request) is not None