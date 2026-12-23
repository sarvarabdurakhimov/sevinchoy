# Bog'cha boshqaruv tizimi

Asos: TZ.md (1.2) va arxitektura hujjati.

```
bog'cha/
├── backend/    Django + DRF (API, huquqlar, hisob-kitob)
└── frontend/   Next.js + TypeScript + Tailwind (xodimlar uchun veb-ilova)
```

## Holat: 1–4-bosqichlar (TZ 9)

Har bir rol o'z menyusi va bosh sahifasini ko'radi (`frontend/src/lib/nav.ts`). Huquqlar backend'da tekshiriladi (`backend/apps/accounts/permissions.py`).

| Rol | Menyu |
|---|---|
| Direktor | hamma bo'limlar |
| Buxgalter | Moliya (to'lovlar, qarzdorlar, kirimlar, xarajatlar, sof foyda), Oyliklar, Xodimlar, Ish vaqti, Bolalar; ma'lumot uchun: davomat jadvali, oshxona xarajatlari |
| Oshpaz | Ovqat tayyorlash, Ombor, Masalliq kirimi, Chiqim, Oshxona hisoboti, Menyu, Taomlar |
| Tarbiyachi | Davomat belgilash, Kunlik hisobot, Oylik jadval, Bolalar ro'yxati, Menyu |

Avtomatik bog'lanishlar: oylik/avans to'lovi → "Maosh" xarajati; masalliq kirimi → "Oziq-ovqat" xarajati;
davomat → porsiya taklifi va bir bolaga tannarx; oy uchun bolalar to'lov hisoblari sahifa ochilganda yaratiladi.

Keyingi bosqichlar: 6 — Excel eksport, serverga o'rnatish, har oy boshida hisoblarni cron orqali yaratish.

## Ishga tushirish (ishlab chiqish)

**Backend** (port 8000):

```bash
cd backend
python -m venv .venv
.venv/Scripts/pip install -r requirements.txt     # Linux: .venv/bin/pip
.venv/Scripts/python manage.py migrate
.venv/Scripts/python manage.py seed_demo          # namunaviy loginlar, 30 bola, xodimlar, masalliqlar, taomlar, menyu
.venv/Scripts/python manage.py runserver
```

**Frontend** (port 3000):

```bash
cd frontend
npm install
npm run dev
```

`frontend/.env.local`: `NEXT_PUBLIC_API_URL=http://127.0.0.1:8000/api`

Namunaviy loginlar (parol hammasida `123456`): `direktor`, `buxgalter`, `oshpaz`, `tarbiyachi1`, `tarbiyachi2`.
Django admin: http://127.0.0.1:8000/admin/ (direktor bilan).

## Telegram bot (5-bosqich)

1. @BotFather'da bot yarating, tokenni oling.
2. `backend/.env` fayli (namuna: `backend/.env.example`):
   ```
   TELEGRAM_BOT_TOKEN=123456:ABC...
   TELEGRAM_BOT_USERNAME=bogcha_bot
   ```
3. Ishga tushirish (doimiy ishlaydi, backend bilan bitta baza):
   ```bash
   cd backend && .venv/Scripts/python manage.py run_bot
   ```

Ota-ona: /start → bola kartochkasidagi 8 belgili kod → telefon raqami (kartochkadagi raqam bilan solishtiriladi).
Menyu: Bugun, Menyu, Davomat, To'lov, Aloqa, Bola qo'shish.
Avtomatik xabarlar: "yetib keldi" (belgilanganda), kelmaganlar (10:00), kunlik hisobot (17:30), to'lov eslatmasi.
Vaqtlar Sozlamalarda. Xabarlar navbat orqali yuboriladi, Telegram ishlamasa qayta urinadi.

## Testlar

```bash
cd backend && .venv/Scripts/python manage.py test tests
```

## Server sozlamalari (muhit o'zgaruvchilari)

`DJANGO_SECRET_KEY`, `DJANGO_DEBUG=false`, `DJANGO_ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`,
`POSTGRES_DB` (berilsa PostgreSQL ishlatiladi), `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST`, `POSTGRES_PORT`.

## Telegram Mini App (ota-onalar)

Sahifa: `/ota-ona` (Bugun, Davomat kalendari, To'lov, Menyu). Login yo'q — Telegram `initData` imzosi
bot tokeni bilan tekshiriladi, ota-ona faqat o'ziga ulangan bolalarni ko'radi, ichki izoh ko'rsatilmaydi.

Telegram faqat HTTPS manzilni ochadi. `backend/.env` ga yozing va botni qayta ishga tushiring:

    TELEGRAM_WEBAPP_URL=https://<sizning-domen>/ota-ona

Bot chat pastidagi "Ilova" tugmasini o'zi o'rnatadi. Sayt `/api` so'rovlarini backendga o'zi uzatadi
(`BACKEND_URL`, standart `http://127.0.0.1:8000`), shuning uchun internetga faqat 3000-port chiqariladi.

### Cloudflare tunnel (serversiz sinov)

`tools\cloudflared.exe` bo'lsa, `ishga-tushirish.bat` (va `scripts\qayta.vbs`) tunnelni ham ochadi:
manzil `logs\webapp_url.txt` ga yoziladi, bot uni 10 soniyada o'qib "Ilova" tugmasini yangilaydi.
Manzil har ishga tushganda o'zgaradi va yangi manzil internetga ~1–2 daqiqada tarqaladi.
Tunnel ochiq bo'lsa xodimlar sayti ham internetdan ochiladi — kuchli parollar qo'ying.
