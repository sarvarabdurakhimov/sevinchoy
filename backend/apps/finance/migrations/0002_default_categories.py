from django.db import migrations

DEFAULT = ["Maosh", "Oziq-ovqat", "Kommunal to'lovlar", "Ijara", "Jihozlar", "Xo'jalik mollari", "Boshqa"]


def forwards(apps, schema_editor):
    ExpenseCategory = apps.get_model("finance", "ExpenseCategory")
    for name in DEFAULT:
        ExpenseCategory.objects.get_or_create(name=name)


class Migration(migrations.Migration):
    dependencies = [("finance", "0001_initial")]
    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
