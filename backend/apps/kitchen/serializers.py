from rest_framework import serializers

from .models import Dish, DishIngredient, Ingredient, MealCooked, MenuItem, StockIn, StockOut


class IngredientSerializer(serializers.ModelSerializer):
    stock = serializers.DecimalField(max_digits=12, decimal_places=3, read_only=True)
    last_price = serializers.IntegerField(read_only=True)
    low = serializers.SerializerMethodField()

    class Meta:
        model = Ingredient
        fields = ["id", "name", "unit", "min_stock", "stock", "last_price", "low"]

    def get_low(self, o):
        return o.stock <= o.min_stock


class PositiveQty(serializers.DecimalField):
    def __init__(self, **kw):
        super().__init__(max_digits=12, decimal_places=3, **kw)

    def to_internal_value(self, data):
        v = super().to_internal_value(data)
        if v <= 0:
            raise serializers.ValidationError("Miqdor 0 dan katta bo'lishi kerak.")
        return v


class StockInSerializer(serializers.ModelSerializer):
    quantity = PositiveQty()
    ingredient_name = serializers.CharField(source="ingredient.name", read_only=True)
    unit = serializers.CharField(source="ingredient.unit", read_only=True)
    total = serializers.IntegerField(read_only=True)

    class Meta:
        model = StockIn
        fields = ["id", "ingredient", "ingredient_name", "unit", "date", "quantity", "price", "total", "supplier"]


class StockOutSerializer(serializers.ModelSerializer):
    quantity = PositiveQty()
    ingredient_name = serializers.CharField(source="ingredient.name", read_only=True)
    unit = serializers.CharField(source="ingredient.unit", read_only=True)
    reason_display = serializers.CharField(source="get_reason_display", read_only=True)

    class Meta:
        model = StockOut
        fields = ["id", "ingredient", "ingredient_name", "unit", "date", "quantity", "reason", "reason_display", "meal", "note"]
        read_only_fields = ["meal"]

    def validate(self, attrs):
        if attrs.get("reason") == "meal":
            raise serializers.ValidationError({"reason": "Ovqat uchun chiqim \"Ovqat tayyorlash\" orqali qilinadi."})
        if attrs.get("ingredient") and attrs["quantity"] > attrs["ingredient"].stock:
            raise serializers.ValidationError({"quantity": f"Omborda faqat {attrs['ingredient'].stock} bor."})
        return attrs


class DishIngredientSerializer(serializers.ModelSerializer):
    quantity = PositiveQty()
    name = serializers.CharField(source="ingredient.name", read_only=True)
    unit = serializers.CharField(source="ingredient.unit", read_only=True)

    class Meta:
        model = DishIngredient
        fields = ["ingredient", "name", "unit", "quantity"]


class DishSerializer(serializers.ModelSerializer):
    ingredients = DishIngredientSerializer(many=True)
    meal_time_display = serializers.CharField(source="get_meal_time_display", read_only=True)

    class Meta:
        model = Dish
        fields = ["id", "name", "meal_time", "meal_time_display", "ingredients"]

    def validate_ingredients(self, items):
        ids = [i["ingredient"].id for i in items]
        if len(ids) != len(set(ids)):
            raise serializers.ValidationError("Bitta masalliq ikki marta kiritilgan.")
        return items

    def _save_items(self, dish, items):
        dish.ingredients.all().delete()
        DishIngredient.objects.bulk_create([DishIngredient(dish=dish, **i) for i in items])

    def create(self, data):
        items = data.pop("ingredients")
        dish = Dish.objects.create(**data)
        self._save_items(dish, items)
        return dish

    def update(self, dish, data):
        items = data.pop("ingredients", None)
        for k, v in data.items():
            setattr(dish, k, v)
        dish.save()
        if items is not None:
            self._save_items(dish, items)
        return dish


class MenuItemSerializer(serializers.ModelSerializer):
    dish_name = serializers.CharField(source="dish.name", read_only=True)

    class Meta:
        model = MenuItem
        fields = ["id", "date", "meal_time", "dish", "dish_name"]
        validators = []

    def validate(self, attrs):
        if MenuItem.objects.filter(**attrs).exists():
            raise serializers.ValidationError("Bu taom shu kun va vaqtga allaqachon qo'shilgan.")
        return attrs


class MealItemSerializer(serializers.Serializer):
    ingredient = serializers.PrimaryKeyRelatedField(queryset=Ingredient.objects.all())
    quantity = serializers.DecimalField(max_digits=12, decimal_places=3, min_value=0)


class MealCreateSerializer(serializers.Serializer):
    date = serializers.DateField()
    dish = serializers.PrimaryKeyRelatedField(queryset=Dish.objects.all())
    portions = serializers.IntegerField(min_value=1)
    items = MealItemSerializer(many=True, required=False)


class MealCookedSerializer(serializers.ModelSerializer):
    dish_name = serializers.CharField(source="dish.name", read_only=True)
    cooked_by_name = serializers.CharField(source="cooked_by.full_name", read_only=True, default=None)
    items = serializers.SerializerMethodField()

    class Meta:
        model = MealCooked
        fields = ["id", "date", "dish", "dish_name", "portions", "cooked_by_name", "items"]

    def get_items(self, o):
        return [{"id": s.id, "ingredient": s.ingredient_id, "name": s.ingredient.name, "unit": s.ingredient.unit,
                 "quantity": str(s.quantity)} for s in o.stock_out.select_related("ingredient")]
