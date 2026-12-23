# Railway uchun. Ishga tushganda: migratsiya, so'ng bot (fon jarayoni, tushib qolsa qayta) va gunicorn.
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 TZ=Asia/Tashkent

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .

CMD ["sh", "-c", "python manage.py migrate --noinput && { (while true; do python manage.py run_bot; echo 'bot to`xtadi, 5s dan keyin qayta'; sleep 5; done) & exec gunicorn config.wsgi:application --bind 0.0.0.0:${PORT:-8000} --workers 2 --timeout 60 --access-logfile -; }"]
