from django.contrib import admin

from .models import BotMessage, JobRun


@admin.register(BotMessage)
class BotMessageAdmin(admin.ModelAdmin):
    list_display = ["created_at", "chat_id", "kind", "status", "attempts", "error"]
    list_filter = ["status", "kind"]


admin.site.register(JobRun)
