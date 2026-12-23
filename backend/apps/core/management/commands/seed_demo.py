"""Ishlab chiqish uchun namunaviy ma'lumotlar: 4 rol uchun foydalanuvchi va bir nechta bola."""

import random
from datetime import date, timedelta

from django.core.management.base import BaseCommand

from apps.accounts.models import Role, User
from apps.children.models import Child
from apps.core.models import KindergartenSettings

USERS = [
    ("direktor", "Direktor", "Aliyev", Role.DIRECTOR),
    ("buxgalter", "Buxgalter", "Karimova", Role.ACCOUNTANT),
    ("oshpaz", "Oshpaz", "Rahimov", Role.COOK),
    ("tarbiyachi1", "Malika", "Yusupova", Role.TEACHER),
    ("tarbiyachi2", "Dilnoza", "Tursunova", Role.TEACHER),
]
BOYS = ["Ali", "Sardor", "Jasur", "Bekzod", "Temur", "Aziz", "Sherzod", "Umid"]
GIRLS = ["Madina", "Zarina", "Nilufar", "Sevara", "Laylo", "Shahzoda", "Mohira"]
SURNAMES = ["Karimov", "Toshmatov", "Ergashev", "Nazarov", "Saidov", "Hasanov", "Qodirov", "Mirzayev"]


class Command(BaseCommand):
    help = "Namunaviy foydalanuvchilar va bolalar (parol: 123456)"

    def handle(self, *args, **opts):
        s = KindergartenSettings.load()
        if s.name == "Bog'cha":
            s.name, s.address, s.phone = "Quyoshcha bog'chasi", "Toshkent sh.", "+998 90 000 00 00"
            s.save()
        for username, first, last, role in USERS:
            if not User.objects.filter(username=username).exists():
                u = User(username=username, first_name=first, last_name=last, role=role,
                         is_staff=role == Role.DIRECTOR, is_superuser=role == Role.DIRECTOR)
                u.set_password("123456")
                u.save()
                self.stdout.write(f"+ {username} ({role})")
        self.seed_staff()
        self.seed_kitchen()
        self.seed_schedule()
        if Child.objects.exists():
            return
        rnd = random.Random(1)
        for i in range(30):
            girl = i % 2 == 1
            surname = rnd.choice(SURNAMES)
            Child.objects.create(
                first_name=rnd.choice(GIRLS if girl else BOYS),
                last_name=surname + ("a" if girl else ""),
                birth_date=date(2021, 1, 1) + timedelta(days=rnd.randint(0, 900)),
                gender="f" if girl else "m",
                parent_name=f"{surname} {rnd.choice(BOYS)}",
                phone=f"+99890{rnd.randint(1000000, 9999999)}",
                monthly_fee=rnd.choice([800000, 1000000, 1200000]),
                joined_date=date(2026, 9, 1),
            )
        self.stdout.write("+ 30 ta bola")

    def seed_staff(self):
        from apps.staff.models import Staff

        if Staff.objects.exists():
            return
        rows = [("direktor", "Direktor", 6000000, 5), ("buxgalter", "Buxgalter", 4500000, 5), ("oshpaz", "Oshpaz", 3500000, 10),
                ("tarbiyachi1", "Tarbiyachi", 3800000, 10), ("tarbiyachi2", "Tarbiyachi", 3800000, 10), (None, "Enaga", 2500000, 10)]
        for username, position, salary, day in rows:
            u = User.objects.filter(username=username).first() if username else None
            Staff.objects.create(full_name=u.full_name if u else "Gulnora Ahmedova", position=position, user=u, salary=salary,
                                 salary_day=day, hired_date=date(2026, 8, 15), eats_at_kindergarten=position != "Direktor")
        self.stdout.write("+ 6 ta xodim")

    def seed_kitchen(self):
        from django.utils import timezone

        from apps.finance.models import Expense, ExpenseCategory, ExpenseSource
        from apps.kitchen.models import Dish, DishIngredient, Ingredient, MenuItem, StockIn

        if Ingredient.objects.exists():
            return
        ing = {}
        for name, unit, mn, qty, price in [
            ("Guruch", "kg", 5, 25, 16000), ("Go'sht", "kg", 3, 10, 95000), ("Sabzi", "kg", 5, 20, 5000),
            ("Piyoz", "kg", 3, 10, 4000), ("Sut", "l", 10, 30, 12000), ("Yorma (manniy)", "kg", 2, 8, 14000),
            ("Kartoshka", "kg", 5, 30, 5000), ("Un", "kg", 5, 20, 8000), ("O'simlik yog'i", "l", 2, 10, 22000),
            ("Olma", "kg", 3, 2, 15000), ("Shakar", "kg", 2, 6, 13000), ("Tuxum", "pcs", 20, 60, 1500),
        ]:
            i = ing[name] = Ingredient.objects.create(name=name, unit=unit, min_stock=mn)
            d = date(2026, 12, 1)
            exp = Expense.objects.create(date=d, category=ExpenseCategory.get("Oziq-ovqat"), amount=qty * price,
                                         source=ExpenseSource.STOCK, note=f"{name} {qty} {unit}")
            StockIn.objects.create(ingredient=i, date=d, quantity=qty, price=price, supplier="Bozor", expense=exp)
        recipes = {
            ("Manniy bo'tqa", "breakfast"): [("Sut", "0.15"), ("Yorma (manniy)", "0.03"), ("Shakar", "0.01")],
            ("Guruchli sutli bo'tqa", "breakfast"): [("Sut", "0.15"), ("Guruch", "0.04"), ("Shakar", "0.01")],
            ("Palov", "lunch"): [("Guruch", "0.08"), ("Go'sht", "0.04"), ("Sabzi", "0.06"), ("Piyoz", "0.02"), ("O'simlik yog'i", "0.01")],
            ("Kartoshkali sho'rva", "lunch"): [("Kartoshka", "0.1"), ("Go'sht", "0.03"), ("Sabzi", "0.02"), ("Piyoz", "0.01")],
            ("Olma va pechenye", "snack"): [("Olma", "0.1"), ("Un", "0.03"), ("Tuxum", "0.2"), ("Shakar", "0.01")],
        }
        dishes = {}
        for (name, mt), items in recipes.items():
            dish = dishes[name] = Dish.objects.create(name=name, meal_time=mt)
            for iname, q in items:
                DishIngredient.objects.create(dish=dish, ingredient=ing[iname], quantity=q)
        today = timezone.localdate()
        from datetime import timedelta
        monday = today - timedelta(days=today.weekday())
        for k in range(5):
            d = monday + timedelta(days=k)
            MenuItem.objects.create(date=d, meal_time="breakfast", dish=dishes["Manniy bo'tqa" if k % 2 == 0 else "Guruchli sutli bo'tqa"])
            MenuItem.objects.create(date=d, meal_time="lunch", dish=dishes["Palov" if k % 2 == 0 else "Kartoshkali sho'rva"])
            MenuItem.objects.create(date=d, meal_time="snack", dish=dishes["Olma va pechenye"])
        self.stdout.write("+ masalliqlar, taomlar, shu hafta menyusi")

    def seed_schedule(self):
        from datetime import time

        from apps.core.models import ScheduleItem

        if ScheduleItem.objects.exists():
            return
        rows = [((8, 0), (8, 30), "Qabul"), ((8, 30), (9, 0), "Nonushta"), ((9, 0), (10, 30), "Mashg'ulotlar"),
                ((10, 30), (12, 0), "Sayr"), ((12, 0), (12, 30), "Tushlik"), ((12, 30), (15, 0), "Uyqu"),
                ((15, 30), (16, 0), "Poldnik"), ((16, 0), (18, 0), "O'yinlar, uyga ketish")]
        ScheduleItem.objects.bulk_create([ScheduleItem(start=time(*a), end=time(*b), title=t) for a, b, t in rows])
        self.stdout.write("+ kun tartibi")
