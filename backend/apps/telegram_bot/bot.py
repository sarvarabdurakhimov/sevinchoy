"""Ota-onalar uchun Telegram bot (aiogram 3). Ishga tushirish: python manage.py run_bot"""

import asyncio
import logging

from aiogram import Bot, Dispatcher, F, Router
from aiogram.client.default import DefaultBotProperties
from aiogram.exceptions import TelegramBadRequest, TelegramForbiddenError, TelegramRetryAfter
from aiogram.filters import CommandStart
from aiogram.fsm.context import FSMContext
from aiogram.fsm.state import State, StatesGroup
from aiogram.types import KeyboardButton, MenuButtonDefault, MenuButtonWebApp, Message, ReplyKeyboardMarkup, ReplyKeyboardRemove, WebAppInfo
from asgiref.sync import sync_to_async

from . import services as s

log = logging.getLogger("bot")
router = Router()

TODAY, MENU, ATTENDANCE, PAYMENTS, CONTACT, ADD = "📅 Bugun", "🍽 Menyu", "📊 Davomat", "💰 To'lov", "📞 Aloqa", "➕ Bola qo'shish"
MAX_CODE_TRIES = 5

MAIN_KB = ReplyKeyboardMarkup(resize_keyboard=True, keyboard=[
    [KeyboardButton(text=TODAY), KeyboardButton(text=MENU)],
    [KeyboardButton(text=ATTENDANCE), KeyboardButton(text=PAYMENTS)],
    [KeyboardButton(text=CONTACT), KeyboardButton(text=ADD)],
])
PHONE_KB = ReplyKeyboardMarkup(resize_keyboard=True, one_time_keyboard=True,
                               keyboard=[[KeyboardButton(text="📱 Raqamni yuborish", request_contact=True)]])


class Link(StatesGroup):
    code = State()
    phone = State()


def db(fn):
    return sync_to_async(fn, thread_sensitive=True)


async def ask_code(msg: Message, state: FSMContext):
    await state.set_state(Link.code)
    await msg.answer("Bog'chadan olgan 8 belgili kodni yuboring.", reply_markup=ReplyKeyboardRemove())


@router.message(CommandStart())
async def start(msg: Message, state: FSMContext):
    await state.clear()
    kids = await db(s.children_for_chat)(msg.chat.id)
    if kids:
        await msg.answer("Assalomu alaykum! Kerakli bo'limni tanlang.", reply_markup=MAIN_KB)
    else:
        await msg.answer("Assalomu alaykum!")
        await ask_code(msg, state)


@router.message(F.text == ADD)
async def add_child(msg: Message, state: FSMContext):
    await ask_code(msg, state)


@router.message(Link.code, F.text)
async def got_code(msg: Message, state: FSMContext):
    data = await state.get_data()
    tries = data.get("tries", 0) + 1
    if tries > MAX_CODE_TRIES:
        await msg.answer("Urinishlar ko'p. Bog'chaga murojaat qiling.")
        return
    child = await db(s.find_child_by_code)(msg.text)
    if not child:
        await state.update_data(tries=tries)
        await msg.answer("Kod noto'g'ri. Qayta yuboring.")
        return
    await state.update_data(child_id=child.id)
    await state.set_state(Link.phone)
    await msg.answer("Telefon raqamingizni yuboring.", reply_markup=PHONE_KB)


@router.message(Link.phone, F.contact)
async def got_phone(msg: Message, state: FSMContext):
    if msg.contact.user_id != msg.from_user.id:
        await msg.answer("O'z raqamingizni yuboring.", reply_markup=PHONE_KB)
        return
    data = await state.get_data()
    name = " ".join(filter(None, [msg.from_user.first_name, msg.from_user.last_name]))
    ok, text = await db(s.link_parent)(data["child_id"], msg.chat.id, msg.contact.phone_number, name)
    await state.clear()
    kids = await db(s.children_for_chat)(msg.chat.id)
    await msg.answer(text, reply_markup=MAIN_KB if kids else ReplyKeyboardRemove())


@router.message(Link.phone)
async def phone_expected(msg: Message):
    await msg.answer("Pastdagi tugmani bosing.", reply_markup=PHONE_KB)


async def per_child(msg: Message, fn):
    kids = await db(s.children_for_chat)(msg.chat.id)
    if not kids:
        await msg.answer("Avval bolani ulang: /start")
        return
    for c in kids:
        await msg.answer(await db(fn)(c))


@router.message(F.text == TODAY)
async def today(msg: Message):
    await per_child(msg, s.text_today)


@router.message(F.text == ATTENDANCE)
async def attendance(msg: Message):
    await per_child(msg, s.text_month_attendance)


@router.message(F.text == PAYMENTS)
async def payments(msg: Message):
    await per_child(msg, s.text_payments)


@router.message(F.text == MENU)
async def menu(msg: Message):
    if not await db(s.children_for_chat)(msg.chat.id):
        await msg.answer("Avval bolani ulang: /start")
        return
    await msg.answer(await db(s.text_menu)())


@router.message(F.text == CONTACT)
async def contact(msg: Message):
    await msg.answer(await db(s.text_contact)())


@router.message()
async def fallback(msg: Message):
    kids = await db(s.children_for_chat)(msg.chat.id)
    await msg.answer("Bo'limni tanlang." if kids else "Boshlash: /start", reply_markup=MAIN_KB if kids else None)


async def sender_loop(bot: Bot):
    """Har 10 soniyada: vaqti kelgan ishlar va navbatdagi xabarlar."""
    while True:
        try:
            try:
                await setup_menu_button(bot)  # tunnel manzili o'zgargan bo'lsa
            except Exception:
                log.exception("Menyu tugmasi")
            done = await db(s.run_due_jobs)()
            if done:
                log.info("Ishlar: %s", done)
            for m in await db(s.due_messages)():
                try:
                    if m.photo:
                        from django.conf import settings
                        from aiogram.types import FSInputFile

                        await bot.send_photo(m.chat_id, FSInputFile(settings.MEDIA_ROOT / m.photo), caption=m.text)
                    else:
                        await bot.send_message(m.chat_id, m.text)
                    await db(s.mark_sent)(m.id)
                except TelegramRetryAfter as e:
                    await db(s.mark_failed)(m.id, e, retry_after=e.retry_after)
                    break
                except (TelegramForbiddenError, TelegramBadRequest) as e:
                    await db(s.mark_failed)(m.id, e, permanent=True)  # botni bloklagan yoki chat yo'q
                except Exception as e:  # tarmoq xatosi — keyinroq qayta
                    await db(s.mark_failed)(m.id, e)
                await asyncio.sleep(0.05)
        except Exception:
            log.exception("sender_loop")
        await asyncio.sleep(10)


def webapp_url():
    """Mini App manzili: .env dagi TELEGRAM_WEBAPP_URL yoki tunnel yozgan logs/webapp_url.txt."""
    from django.conf import settings

    if settings.TELEGRAM_WEBAPP_URL:
        return settings.TELEGRAM_WEBAPP_URL
    f = settings.BASE_DIR.parent / "logs" / "webapp_url.txt"
    try:
        return f.read_text(encoding="ascii").strip()
    except OSError:
        return ""


_menu_url = None


async def setup_menu_button(bot: Bot, force=False):
    """Chat pastidagi "Ilova" tugmasi — Mini App'ni ochadi. Manzil o'zgarsa yangilanadi."""
    global _menu_url
    url = webapp_url()
    if not url.startswith("https://"):
        url = ""
    if url == _menu_url and not force:
        return
    if url:
        await bot.set_chat_menu_button(menu_button=MenuButtonWebApp(text="Ilova", web_app=WebAppInfo(url=url)))
        log.info("Mini App: %s", url)
    else:
        await bot.set_chat_menu_button(menu_button=MenuButtonDefault())
        log.info("Mini App manzili yo'q (tunnel yoki TELEGRAM_WEBAPP_URL, https bo'lishi shart)")
    _menu_url = url


async def main(token: str):
    bot = Bot(token, default=DefaultBotProperties(parse_mode="HTML"))
    dp = Dispatcher()
    dp.include_router(router)
    me = await bot.get_me()
    log.info("Bot ishga tushdi: @%s", me.username)
    try:
        await setup_menu_button(bot)
    except Exception:
        log.exception("Menyu tugmasi")
    task = asyncio.create_task(sender_loop(bot))
    try:
        await dp.start_polling(bot)
    finally:
        task.cancel()
        await bot.session.close()
