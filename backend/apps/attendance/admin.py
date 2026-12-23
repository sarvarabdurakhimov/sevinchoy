from django.contrib import admin

from .models import Attendance


@admin.register(Attendance)
class AttendanceAdmin(admin.ModelAdmin):
    list_display = ["date", "child", "status", "source", "arrived_at", "marked_by"]
    list_filter = ["date", "status", "source"]
