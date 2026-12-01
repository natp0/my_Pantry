from django.conf import settings
from django.db import models
from django.utils.text import slugify


class Category(models.Model):
    name = models.CharField(max_length=100)
    slug = models.SlugField(unique=True, max_length=120)
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["sort_order", "name"]
        verbose_name_plural = "categories"

    def __str__(self):
        return self.name

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)


class Item(models.Model):
    class Availability(models.TextChoices):
        HIGH = "high", "High"
        LOW = "low", "Low"
        OUT = "out", "Out of stock"

    name = models.CharField(max_length=200)
    category = models.ForeignKey(
        Category, on_delete=models.CASCADE, related_name="items"
    )
    points = models.PositiveIntegerField()
    availability = models.CharField(
        max_length=10,
        choices=Availability.choices,
        default=Availability.HIGH,
    )
    image = models.ImageField(upload_to="items/", blank=True, null=True)
    source_image = models.ImageField(upload_to="item-sources/", blank=True, null=True)
    source_capture = models.ForeignKey(
        "ShelfCapture",
        on_delete=models.SET_NULL,
        related_name="sourced_items",
        blank=True,
        null=True,
    )
    crop_box = models.JSONField(blank=True, null=True)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class ShelfCapture(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        CONFIRMED = "confirmed", "Confirmed"

    image = models.ImageField(upload_to="shelves/")
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="shelf_captures",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
    )
    detections = models.JSONField(default=list, blank=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"Shelf photo {self.pk}"


class Event(models.Model):
    name = models.CharField(max_length=200)
    date = models.DateField()
    start_time = models.TimeField()
    location = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    signup_url = models.URLField(blank=True)

    class Meta:
        ordering = ["date", "start_time", "name"]

    def __str__(self):
        return self.name


class Closure(models.Model):
    date = models.DateField()
    start = models.TimeField(blank=True, null=True)
    end = models.TimeField(blank=True, null=True)
    note = models.CharField(max_length=200, blank=True)

    class Meta:
        ordering = ["date", "start"]

    def __str__(self):
        if self.start and self.end:
            return f"Closed {self.date} {self.start:%H:%M}–{self.end:%H:%M}"
        return f"Closed {self.date}"

    def covers(self, slot_start):
        if self.start is None or self.end is None:
            return True
        return self.start <= slot_start < self.end

    @property
    def all_day(self):
        return self.start is None or self.end is None


class VolunteerShift(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="volunteer_shifts",
    )
    date = models.DateField()
    start = models.TimeField()
    recorded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name="recorded_shifts",
        blank=True,
        null=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["date", "start", "user__username"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "date", "start"],
                name="unique_volunteer_shift",
            )
        ]

    def __str__(self):
        return f"{self.user} {self.date} {self.start:%H:%M}"
