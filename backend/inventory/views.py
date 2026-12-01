import json
from datetime import datetime, timedelta
from uuid import uuid4

from django.contrib.auth import authenticate, get_user_model, login
from django.core.files.base import ContentFile
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework import generics
from rest_framework.authtoken.models import Token
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny, BasePermission, IsAdminUser
from rest_framework.response import Response
from rest_framework.views import APIView

from .imaging import (
    MAX_IMAGE_BYTES,
    InvalidImage,
    crop_to_jpeg,
    load_uploaded_image,
    normalize_box,
    pil_to_jpeg_bytes,
)
from .intake import IntakeError, confirm_intake, create_intake
from .models import Category, Closure, Event, Item, ShelfCapture, VolunteerShift
from .schedule import is_open_slot, parse_clock, shift_end, slot_starts, week_monday
from .serializers import CategorySerializer, EventSerializer, ItemSerializer, StaffItemSerializer


class CategoryListView(generics.ListAPIView):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer


class ItemListView(generics.ListAPIView):
    serializer_class = ItemSerializer

    def get_queryset(self):
        queryset = Item.objects.filter(is_active=True).select_related("category")
        category_slug = self.request.query_params.get("category")
        if category_slug:
            queryset = queryset.filter(category__slug=category_slug)
        return queryset


class StaffTokenView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        username = str(request.data.get("username", "")).strip()
        password = request.data.get("password", "")
        user = authenticate(username=username, password=password)
        if user is None or not user.is_staff:
            return Response({"detail": "Invalid staff credentials."}, status=401)
        token, _created = Token.objects.get_or_create(user=user)
        return Response({"token": token.key, "username": user.get_username()})


class StaffSessionView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        username = str(request.data.get("username", "")).strip()
        password = request.data.get("password", "")
        user = authenticate(username=username, password=password)
        if user is None or not user.is_staff:
            return Response({"detail": "Invalid staff credentials."}, status=401)
        login(request._request, user)
        token, _created = Token.objects.get_or_create(user=user)
        return Response({"token": token.key, "username": user.get_username()})


class IsSuperUser(BasePermission):
    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_superuser)


class EventListView(generics.ListAPIView):
    serializer_class = EventSerializer
    permission_classes = [AllowAny]

    def get_queryset(self):
        return Event.objects.filter(date__gte=timezone.localdate())


class VolunteerCalendarView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        monday, error = _week_start(request.query_params.get("week"))
        if error:
            return Response({"detail": error}, status=400)
        now = timezone.localtime()
        user = request.user if request.user.is_authenticated else None
        is_staff = bool(user and user.is_staff)
        is_admin = bool(user and user.is_superuser)
        days = [monday + timedelta(days=offset) for offset in range(7)]
        closures = list(Closure.objects.filter(date__range=(days[0], days[-1])))
        shifts = list(
            VolunteerShift.objects.filter(date__range=(days[0], days[-1])).select_related("user")
        )
        payload = {
            "week_start": monday.isoformat(),
            "viewer": _viewer(user),
            "days": [_day_payload(day, closures, shifts) for day in days],
            "hours": _hours_payload(user, now) if is_staff else None,
            "staff": _staff_choices() if is_admin else [],
        }
        return Response(payload)


class VolunteerShiftView(APIView):
    permission_classes = [IsAdminUser]

    def post(self, request):
        day, start, error = _shift_when(request.data)
        if error:
            return Response({"detail": error}, status=400)
        target, error, status = _shift_target(request)
        if error:
            return Response({"detail": error}, status=status)
        if _slot_is_closed(day, start):
            return Response({"detail": "That time is closed."}, status=400)
        try:
            with transaction.atomic():
                shift = VolunteerShift.objects.create(
                    user=target,
                    date=day,
                    start=start,
                    recorded_by=request.user,
                )
        except IntegrityError:
            return Response({"detail": "That person is already signed up for that time."}, status=400)
        return Response(_shift_payload(shift), status=201)


class VolunteerShiftDetailView(APIView):
    permission_classes = [IsAdminUser]

    def delete(self, request, pk):
        try:
            shift = VolunteerShift.objects.get(pk=pk)
        except VolunteerShift.DoesNotExist:
            return Response({"detail": "That shift could not be found."}, status=404)
        if shift.user_id != request.user.id and not request.user.is_superuser:
            return Response({"detail": "You can only remove your own shift."}, status=403)
        shift.delete()
        return Response(status=204)


class ClosureListView(APIView):
    permission_classes = [IsSuperUser]

    def post(self, request):
        day, error = _parse_date(request.data.get("date"))
        if error:
            return Response({"detail": error}, status=400)
        start_raw = request.data.get("start")
        end_raw = request.data.get("end")
        if start_raw in (None, "") and end_raw in (None, ""):
            start = end = None
        else:
            start = parse_clock(start_raw)
            end = parse_clock(end_raw)
            if start is None or end is None or end <= start:
                return Response(
                    {"detail": "Set both a start and a later end, or leave both empty to close the day."},
                    status=400,
                )
        note = str(request.data.get("note", "")).strip()[:200]
        closure = Closure.objects.create(date=day, start=start, end=end, note=note)
        return Response(
            {
                "id": closure.id,
                "date": closure.date.isoformat(),
                "start": _clock(closure.start),
                "end": _clock(closure.end),
                "note": closure.note,
            },
            status=201,
        )


class ClosureDetailView(APIView):
    permission_classes = [IsSuperUser]

    def delete(self, request, pk):
        deleted, _ = Closure.objects.filter(pk=pk).delete()
        if not deleted:
            return Response({"detail": "That closure could not be found."}, status=404)
        return Response(status=204)


def _viewer(user):
    if user is None or not user.is_authenticated:
        return None
    return {
        "username": user.get_username(),
        "is_staff": user.is_staff,
        "is_admin": user.is_superuser,
    }


def _week_start(raw):
    if raw in (None, ""):
        return week_monday(timezone.localdate()), None
    parsed, error = _parse_date(raw)
    if error:
        return None, error
    return week_monday(parsed), None


def _parse_date(raw):
    if not isinstance(raw, str):
        return None, "Enter a date as YYYY-MM-DD."
    try:
        return datetime.strptime(raw, "%Y-%m-%d").date(), None
    except ValueError:
        return None, "Enter a date as YYYY-MM-DD."


def _shift_when(data):
    day, error = _parse_date(data.get("date"))
    if error:
        return None, None, error
    start = parse_clock(data.get("start"))
    if start is None or not is_open_slot(day, start):
        return None, None, "That time is outside pantry hours."
    return day, start, None


def _shift_target(request):
    raw_id = request.data.get("user_id")
    if raw_id in (None, ""):
        return request.user, None, None
    if not request.user.is_superuser:
        return None, "You can only log your own time.", 403
    try:
        user_id = int(raw_id)
    except (TypeError, ValueError):
        return None, "Choose a staff account.", 400
    user = get_user_model().objects.filter(pk=user_id, is_staff=True).first()
    if user is None:
        return None, "Choose a staff account.", 400
    return user, None, None


def _slot_is_closed(day, start):
    return any(closure.covers(start) for closure in Closure.objects.filter(date=day))


def _day_payload(day, closures, shifts):
    day_closures = [closure for closure in closures if closure.date == day]
    all_day = next((closure for closure in day_closures if closure.all_day), None)
    slots = []
    for start in slot_starts(day.weekday()):
        covering = all_day
        if covering is None:
            covering = next((closure for closure in day_closures if closure.covers(start)), None)
        people = [shift for shift in shifts if shift.date == day and shift.start == start]
        slots.append(
            {
                "start": _clock(start),
                "closed": covering is not None,
                "closure_id": covering.id if covering else None,
                "closure_all_day": bool(covering and covering.all_day),
                "closure_note": covering.note if covering else "",
                "shift_count": len(people),
                "shifts": [_shift_payload(shift) for shift in people],
            }
        )
    return {
        "date": day.isoformat(),
        "closed": all_day is not None,
        "closure_id": all_day.id if all_day else None,
        "closure_note": all_day.note if all_day else "",
        "slots": slots,
    }


def _shift_payload(shift):
    return {
        "id": shift.id,
        "user_id": shift.user_id,
        "username": shift.user.get_username(),
        "date": shift.date.isoformat(),
        "start": _clock(shift.start),
    }


def _clock(value):
    if value is None:
        return None
    return value.strftime("%H:%M:%S")


def _hours_payload(user, now):
    staff = list(
        get_user_model().objects.filter(is_staff=True).prefetch_related("volunteer_shifts")
    )
    totals = {person.id: _hour_totals(person.volunteer_shifts.all(), now) for person in staff}
    mine = totals.get(user.id, {"worked": 0, "scheduled": 0})
    payload = {"mine": mine}
    if user.is_superuser:
        payload["volunteers"] = [
            {"username": person.get_username(), **totals[person.id]} for person in staff
        ]
    return payload


def _hour_totals(shifts, now):
    worked = 0
    scheduled = 0
    for shift in shifts:
        if shift_end(shift.date, shift.start) <= now:
            worked += 0.5
        else:
            scheduled += 0.5
    return {"worked": worked, "scheduled": scheduled}


def _staff_choices():
    users = get_user_model().objects.filter(is_staff=True).order_by("username")
    return [{"id": user.id, "username": user.get_username()} for user in users]


class IntakeView(APIView):
    permission_classes = [IsAdminUser]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        try:
            payload = create_intake(request.user, request.FILES.get("image"))
        except IntakeError as exc:
            return Response({"detail": exc.detail}, status=exc.status)
        return Response(payload, status=201)


class IntakeConfirmView(APIView):
    permission_classes = [IsAdminUser]

    def post(self, request, pk):
        try:
            capture = ShelfCapture.objects.get(pk=pk)
        except ShelfCapture.DoesNotExist:
            return Response({"detail": "That photo could not be found."}, status=404)
        try:
            saved = confirm_intake(capture, request.data.get("items"))
        except IntakeError as exc:
            return Response({"detail": exc.detail}, status=exc.status)
        return Response({"saved": saved})


class StaffItemListView(APIView):
    permission_classes = [IsAdminUser]

    def get(self, request):
        items = Item.objects.select_related("category", "source_capture").all()
        return Response(StaffItemSerializer(items, many=True).data)


class StaffItemUpdateView(APIView):
    permission_classes = [IsAdminUser]

    def patch(self, request, pk):
        try:
            item = Item.objects.select_related("category", "source_capture").get(pk=pk)
        except Item.DoesNotExist:
            return Response({"detail": "That catalog item could not be found."}, status=404)
        fields, error = _staff_item_fields(request.data)
        if error:
            return Response({"detail": error}, status=400)
        prepared, photo_error = _prepared_photo(
            item,
            request.FILES.get("image"),
            request.data.get("box_2d"),
        )
        if photo_error:
            return Response({"detail": photo_error}, status=400)
        for name, value in fields.items():
            setattr(item, name, value)
        if prepared is not None:
            if prepared["source_bytes"] is not None:
                if item.source_image:
                    item.source_image.delete(save=False)
                item.source_capture = None
                item.source_image.save(
                    f"source-{item.pk}-{uuid4().hex[:8]}.jpg",
                    ContentFile(prepared["source_bytes"]),
                    save=False,
                )
            item.crop_box = prepared["crop_box"]
        item.save()
        if prepared is not None:
            if item.image:
                item.image.delete(save=False)
            item.image.save(
                f"edit-{item.pk}-{uuid4().hex[:8]}.jpg",
                ContentFile(prepared["jpeg"]),
                save=True,
            )
        item.refresh_from_db()
        return Response(StaffItemSerializer(item).data)


def _staff_item_fields(data):
    if not isinstance(data, dict):
        return None, "Send the item details to save."
    name = str(data.get("name", "")).strip()[:200]
    if not name:
        return None, "Enter a name."
    availability = str(data.get("availability", "")).strip()
    if availability not in Item.Availability.values:
        return None, "Choose an availability."
    category_id = data.get("category_id")
    if isinstance(category_id, str) and category_id.strip().isdigit():
        category_id = int(category_id.strip())
    if isinstance(category_id, bool) or not isinstance(category_id, int):
        return None, "Choose a category."
    if not Category.objects.filter(pk=category_id).exists():
        return None, "That category does not exist."
    points = data.get("points")
    if isinstance(points, str) and points.strip().isdigit():
        points = int(points.strip())
    if isinstance(points, float) and points.is_integer():
        points = int(points)
    if isinstance(points, bool) or not isinstance(points, int) or points < 0:
        return None, "Enter a point value of 0 or more."
    is_active = _parse_bool(data.get("is_active"))
    if is_active is None:
        return None, "Choose whether students can see this item."
    return {
        "name": name,
        "category_id": category_id,
        "points": points,
        "availability": availability,
        "description": str(data.get("description", "")).strip()[:2000],
        "is_active": is_active,
    }, None


def _parse_bool(value):
    if isinstance(value, bool):
        return value
    if isinstance(value, str):
        lowered = value.strip().lower()
        if lowered in {"true", "1", "yes", "on"}:
            return True
        if lowered in {"false", "0", "no", "off"}:
            return False
    return None


def _prepared_photo(item, uploaded, raw_box):
    """Crop a catalog photo from the original, keeping that original for later edits."""
    box, box_error = _parse_box(raw_box)
    if box_error:
        return None, box_error
    if uploaded is None and box is None:
        return None, None
    source_bytes = None
    if uploaded is not None:
        size = getattr(uploaded, "size", None)
        if size is not None and size > MAX_IMAGE_BYTES:
            return None, "That photo is larger than 10MB. Try a smaller one."
        try:
            image = load_uploaded_image(uploaded)
        except InvalidImage as exc:
            return None, str(exc)
        source_bytes = pil_to_jpeg_bytes(image, quality=90)
        if box is None:
            box = [0, 0, 1000, 1000]
    else:
        image, error = _open_original(item)
        if error:
            return None, error
    normalized = normalize_box(box)
    if normalized is None:
        return None, "That crop is too small."
    jpeg = crop_to_jpeg(image, normalized, pad=False)
    if jpeg is None:
        return None, "That crop is too small."
    return {
        "jpeg": jpeg,
        "crop_box": list(normalized),
        "source_bytes": source_bytes,
    }, None


def _open_original(item):
    field = item.source_image if item.source_image else None
    if field is None and item.source_capture_id and item.source_capture.image:
        field = item.source_capture.image
    if field is None:
        field = item.image
    if not field:
        return None, "This item has no photo to crop. Upload one instead."
    with field.open("rb") as handle:
        try:
            return load_uploaded_image(handle), None
        except InvalidImage:
            return None, "The current photo could not be opened."


def _parse_box(raw_box):
    if raw_box is None or raw_box == "":
        return None, None
    if isinstance(raw_box, str):
        try:
            raw_box = json.loads(raw_box)
        except json.JSONDecodeError:
            return None, "That crop could not be read."
    if not isinstance(raw_box, (list, tuple)) or len(raw_box) != 4:
        return None, "That crop could not be read."
    return list(raw_box), None
