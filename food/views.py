from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django.shortcuts import get_object_or_404
from .models import Vendor, FoodItem, Order
from .serializers import VendorSerializer, FoodItemSerializer, OrderSerializer, CreateOrderSerializer
from .permissions import IsVendor


class VendorViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Vendor.objects.filter(is_approved=True)
    serializer_class = VendorSerializer
    permission_classes = [permissions.AllowAny]


class FoodItemViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = FoodItemSerializer
    permission_classes = [permissions.AllowAny]

    def get_queryset(self):
        vendor_id = self.request.query_params.get("vendor")
        qs = FoodItem.objects.filter(is_active=True)
        if vendor_id:
            qs = qs.filter(vendor_id=vendor_id)
        return qs


class OrderViewSet(viewsets.ModelViewSet):
    serializer_class = OrderSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        # Students see their own orders
        return Order.objects.filter(student=self.request.user.student_profile).order_by('-created_at')

    def get_serializer_class(self):
        if self.action in ["create"]:
            return CreateOrderSerializer
        return OrderSerializer

    def perform_create(self, serializer):
        order = serializer.save()
        self._notify_vendor(order)

    def _notify_vendor(self, order):
        # Placeholder for simplicity
        pass


class VendorDashboardViewSet(viewsets.ViewSet):
    permission_classes = [permissions.IsAuthenticated, IsVendor]

    def list(self, request):
        vendor = request.user.vendor_profile
        orders = Order.objects.filter(vendor=vendor).order_by('-created_at')[:20]
        data = OrderSerializer(orders, many=True).data
        return Response({"orders": data})

    @action(detail=True, methods=["post"])  # /vendor-dashboard/{pk}/status/
    def status(self, request, pk=None):
        vendor = request.user.vendor_profile
        order = get_object_or_404(Order, pk=pk, vendor=vendor)
        new_status = request.data.get("status")
        allowed = {"pending", "approved", "preparing", "ready", "completed", "cancelled"}
        if new_status not in allowed:
            return Response({"detail": "Invalid status"}, status=status.HTTP_400_BAD_REQUEST)
        order.status = new_status
        order.save(update_fields=["status"])
        return Response(OrderSerializer(order).data)