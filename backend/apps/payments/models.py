from django.db import models


class OnlinePayment(models.Model):
    """Payme / Click tranzaksiyasi. Bajarilganda FeePayment(lar) yaratiladi."""

    PAYME, CLICK = "payme", "click"
    PROVIDERS = [(PAYME, "Payme"), (CLICK, "Click")]
    # Payme holatlari: 1 yaratildi, 2 bajarildi, -1 bekor (bajarilmasdan), -2 bekor (bajarilgandan keyin)
    CREATED, PERFORMED, CANCELLED, CANCELLED_AFTER = 1, 2, -1, -2

    provider = models.CharField(max_length=10, choices=PROVIDERS)
    ext_id = models.CharField("tizimdagi ID", max_length=100)
    child = models.ForeignKey("children.Child", on_delete=models.PROTECT, related_name="online_payments")
    amount = models.PositiveIntegerField("summa (so'm)")
    state = models.SmallIntegerField(default=CREATED)
    reason = models.SmallIntegerField(null=True, blank=True)
    create_time = models.BigIntegerField(default=0)   # ms (Payme vaqti)
    perform_time = models.BigIntegerField(default=0)
    cancel_time = models.BigIntegerField(default=0)
    fee_payments = models.ManyToManyField("finance.FeePayment", blank=True, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["provider", "ext_id"], name="unique_online_payment")]
        ordering = ["-created_at"]
