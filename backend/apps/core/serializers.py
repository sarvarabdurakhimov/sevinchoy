from rest_framework import serializers

from .models import KindergartenSettings


class SettingsSerializer(serializers.ModelSerializer):
    bot_username = serializers.SerializerMethodField()

    class Meta:
        model = KindergartenSettings
        fields = ["name", "address", "phone", "absent_notify_time", "daily_report_time",
                  "fee_due_day", "fee_reminder_days", "bot_username"]

    def get_bot_username(self, obj):
        from django.conf import settings

        return settings.TELEGRAM_BOT_USERNAME

    def validate_fee_due_day(self, v):
        if not 1 <= v <= 28:
            raise serializers.ValidationError("1 dan 28 gacha.")
        return v
