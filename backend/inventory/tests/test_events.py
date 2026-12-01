from datetime import timedelta

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase

from inventory.models import Event, VolunteerShift
from inventory.schedule import slot_starts


class EventAndCalendarTests(APITestCase):
    def setUp(self):
        user_model = get_user_model()
        self.volunteer = user_model.objects.create_user(
            "helper",
            password="shelf-pass",
            is_staff=True,
        )
        self.admin = user_model.objects.create_user(
            "manager",
            password="shelf-pass",
            is_staff=True,
            is_superuser=True,
        )
        self.student = user_model.objects.create_user("student", password="student-pass")
        self.monday = timezone.datetime(2026, 11, 23).date()

    def test_event_list_hides_past_events(self):
        today = timezone.localdate()
        Event.objects.create(
            name="Yesterday",
            date=today - timedelta(days=1),
            start_time="12:00",
            location="Pantry",
        )
        Event.objects.create(
            name="Tomorrow",
            date=today + timedelta(days=1),
            start_time="15:00",
            location="Reitz Union",
            description="A pantry open house.",
            signup_url="https://example.com/signup",
        )
        response = self.client.get("/api/events/")
        self.assertEqual(response.status_code, 200)
        names = [event["name"] for event in response.data]
        self.assertEqual(names, ["Tomorrow"])
        self.assertEqual(response.data[0]["signup_url"], "https://example.com/signup")

    def test_calendar_builds_fall_hours(self):
        response = self.client.get("/api/volunteer-calendar/?week=2026-11-23")
        self.assertEqual(response.status_code, 200)
        days = {day["date"]: day for day in response.data["days"]}
        monday = [slot["start"] for slot in days["2026-11-23"]["slots"]]
        tuesday = [slot["start"] for slot in days["2026-11-24"]["slots"]]
        self.assertEqual(monday[0], "10:00:00")
        self.assertEqual(monday[-1], "14:30:00")
        self.assertEqual(len(monday), 10)
        self.assertEqual(tuesday[0], "13:00:00")
        self.assertEqual(tuesday[-1], "16:30:00")
        self.assertEqual(len(tuesday), 8)
        self.assertEqual(days["2026-11-28"]["slots"], [])
        self.assertEqual(days["2026-11-23"]["slots"][0]["shifts"], [])
        self.assertIsNone(response.data["hours"])
        self.assertEqual(response.data["staff"], [])

    def test_guests_see_who_signed_up_without_hours_or_staff_choices(self):
        start = slot_starts(self.monday.weekday())[0]
        VolunteerShift.objects.create(
            user=self.volunteer,
            date=self.monday,
            start=start,
            recorded_by=self.volunteer,
        )
        response = self.client.get("/api/volunteer-calendar/?week=2026-11-23")
        self.assertEqual(response.status_code, 200)
        slot = response.data["days"][0]["slots"][0]
        self.assertEqual(slot["shifts"][0]["username"], "helper")
        self.assertIsNone(response.data["hours"])
        self.assertEqual(response.data["staff"], [])

    def test_volunteer_logs_and_removes_only_their_own_shift(self):
        self.client.force_authenticate(self.volunteer)
        start = slot_starts(self.monday.weekday())[0]
        created = self.client.post(
            "/api/volunteer-shifts/",
            {"date": "2026-11-23", "start": start.strftime("%H:%M")},
            format="json",
        )
        self.assertEqual(created.status_code, 201)
        other = VolunteerShift.objects.create(
            user=self.admin,
            date=self.monday,
            start=start,
            recorded_by=self.admin,
        )
        denied = self.client.delete(f"/api/volunteer-shifts/{other.id}/")
        self.assertEqual(denied.status_code, 403)
        removed = self.client.delete(f"/api/volunteer-shifts/{created.data['id']}/")
        self.assertEqual(removed.status_code, 204)
        self.assertFalse(VolunteerShift.objects.filter(user=self.volunteer).exists())

    def test_closed_block_rejects_a_signup(self):
        self.client.force_authenticate(self.admin)
        closed = self.client.post(
            "/api/closures/",
            {"date": "2026-11-23", "start": "10:00", "end": "10:30", "note": "Delivery"},
            format="json",
        )
        self.assertEqual(closed.status_code, 201)
        self.client.force_authenticate(self.volunteer)
        response = self.client.post(
            "/api/volunteer-shifts/",
            {"date": "2026-11-23", "start": "10:00"},
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("closed", response.data["detail"].lower())

    def test_non_staff_cannot_log_a_shift(self):
        self.client.force_authenticate(self.student)
        response = self.client.post(
            "/api/volunteer-shifts/",
            {"date": "2026-11-23", "start": "10:00"},
            format="json",
        )
        self.assertEqual(response.status_code, 403)

    def test_admin_can_log_a_shift_for_someone_else(self):
        self.client.force_authenticate(self.admin)
        response = self.client.post(
            "/api/volunteer-shifts/",
            {"date": "2026-11-24", "start": "13:00", "user_id": self.volunteer.id},
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["username"], "helper")
        self.client.force_authenticate(self.volunteer)
        denied = self.client.post(
            "/api/volunteer-shifts/",
            {"date": "2026-11-24", "start": "13:30", "user_id": self.admin.id},
            format="json",
        )
        self.assertEqual(denied.status_code, 403)

    def test_hours_count_only_shifts_that_have_ended(self):
        past_day = self._weekday_from(timezone.localdate() - timedelta(days=1), -1)
        future_day = self._weekday_from(timezone.localdate() + timedelta(days=1), 1)
        VolunteerShift.objects.create(
            user=self.volunteer,
            date=past_day,
            start=slot_starts(past_day.weekday())[0],
            recorded_by=self.volunteer,
        )
        VolunteerShift.objects.create(
            user=self.volunteer,
            date=future_day,
            start=slot_starts(future_day.weekday())[0],
            recorded_by=self.volunteer,
        )
        self.client.force_authenticate(self.volunteer)
        response = self.client.get("/api/volunteer-calendar/")
        self.assertEqual(response.data["hours"]["mine"], {"worked": 0.5, "scheduled": 0.5})
        self.assertNotIn("volunteers", response.data["hours"])
        self.client.force_authenticate(self.admin)
        admin_view = self.client.get("/api/volunteer-calendar/")
        helpers = {
            row["username"]: row["worked"] for row in admin_view.data["hours"]["volunteers"]
        }
        self.assertEqual(helpers["helper"], 0.5)
        self.assertEqual(helpers["manager"], 0)

    def _weekday_from(self, start, step):
        day = start
        for _ in range(14):
            if slot_starts(day.weekday()):
                return day
            day += timedelta(days=step)
        raise AssertionError("no open weekday")
