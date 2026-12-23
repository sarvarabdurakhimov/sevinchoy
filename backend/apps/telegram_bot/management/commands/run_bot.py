import asyncio
import logging

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = "Ota-onalar uchun Telegram botni ishga tushiradi (doimiy ishlaydi)"

    def handle(self, *args, **opts):
        if not settings.TELEGRAM_BOT_TOKEN:
            raise CommandError("TELEGRAM_BOT_TOKEN yo'q. backend/.env fayliga yozing: TELEGRAM_BOT_TOKEN=123:ABC...")
        # SSL sertifikatlarini operatsion tizim omboridan olish (Windows'da kerak)
        import truststore

        truststore.inject_into_ssl()
        logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
        from apps.telegram_bot.bot import main

        asyncio.run(main(settings.TELEGRAM_BOT_TOKEN))
