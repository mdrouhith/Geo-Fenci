from django.contrib import admin
from .models import Vendor, FoodItem, Order, OrderItem


@admin.register(Vendor)
class VendorAdmin(admin.ModelAdmin):
    list_display = ("name", "is_approved", "created_at")
    list_filter = ("is_approved",)
    search_fields = ("name",)


@admin.register(FoodItem)
class FoodItemAdmin(admin.ModelAdmin):
    list_display = ("title", "vendor", "price", "is_active")
    list_filter = ("vendor", "is_active")
    search_fields = ("title",)


class OrderItemInline(admin.TabularInline):
    model = OrderItem
    extra = 0
    readonly_fields = ("line_total",)


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ("id", "student", "vendor", "destination", "status", "subtotal", "created_at")
    list_filter = ("vendor", "status", "destination")
    search_fields = ("id", "student__student_id", "student__user__first_name", "student__user__last_name")
    inlines = [OrderItemInline]