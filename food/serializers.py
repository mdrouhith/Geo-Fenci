from rest_framework import serializers
from .models import Vendor, FoodItem, Order, OrderItem


class VendorSerializer(serializers.ModelSerializer):
    class Meta:
        model = Vendor
        fields = ["id", "name", "is_approved"]


class FoodItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = FoodItem
        fields = ["id", "title", "price", "is_active", "vendor"]


class OrderItemCreateSerializer(serializers.Serializer):
    item_id = serializers.IntegerField()
    quantity = serializers.IntegerField(min_value=1)


class OrderSerializer(serializers.ModelSerializer):
    student_name = serializers.SerializerMethodField()
    items = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = [
            "id",
            "student_name",
            "vendor",
            "destination",
            "classroom_number",
            "status",
            "subtotal",
            "items",
            "created_at",
        ]
        read_only_fields = ["status", "subtotal", "created_at", "student_name"]

    def get_student_name(self, obj):
        return obj.student.user.get_full_name() or obj.student.user.username

    def get_items(self, obj):
        return [
            {"id": i.id, "title": i.item.title, "quantity": i.quantity, "line_total": str(i.line_total)}
            for i in obj.items.all()
        ]


class CreateOrderSerializer(serializers.Serializer):
    vendor_id = serializers.IntegerField()
    destination = serializers.ChoiceField(choices=Order.DELIVERY_CHOICES)
    classroom_number = serializers.CharField(required=False, allow_blank=True)
    items = OrderItemCreateSerializer(many=True)

    def validate(self, data):
        dest = data.get("destination")
        classroom = data.get("classroom_number", "")
        if dest == "classroom" and not classroom:
            raise serializers.ValidationError("Classroom number is required when destination is classroom")
        return data

    def create(self, validated_data):
        request = self.context["request"]
        student_profile = request.user.student_profile
        vendor = Vendor.objects.get(id=validated_data["vendor_id"], is_approved=True)
        order = Order.objects.create(
            student=student_profile,
            vendor=vendor,
            destination=validated_data["destination"],
            classroom_number=validated_data.get("classroom_number", ""),
        )
        subtotal = 0
        for item_data in validated_data["items"]:
            food = FoodItem.objects.get(id=item_data["item_id"], vendor=vendor, is_active=True)
            qty = item_data["quantity"]
            line_total = food.price * qty
            OrderItem.objects.create(order=order, item=food, quantity=qty, line_total=line_total)
            subtotal += line_total
        order.subtotal = subtotal
        order.save()
        return order