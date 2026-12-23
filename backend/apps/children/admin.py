from django.contrib import admin

from .models import Child, ParentLink


class ParentLinkInline(admin.TabularInline):
    model = ParentLink
    extra = 0


@admin.register(Child)
class ChildAdmin(admin.ModelAdmin):
    list_display = ["last_name", "first_name", "birth_date", "phone", "monthly_fee", "left_date"]
    search_fields = ["first_name", "last_name", "phone"]
    inlines = [ParentLinkInline]
