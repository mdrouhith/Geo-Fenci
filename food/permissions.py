from rest_framework.permissions import BasePermission

class IsVendor(BasePermission):
    message = "Vendor access required"

    def has_permission(self, request, view):
        return hasattr(request.user, "vendor_profile") and request.user.vendor_profile.is_approved