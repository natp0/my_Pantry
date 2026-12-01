from datetime import date, datetime, time, timedelta

from django.utils import timezone

# Fall Hours 2026. Each entry is [open, close). The last selectable block
# starts 30 minutes before close.
FALL_HOURS = {
    0: (time(10, 0), time(15, 0)),
    1: (time(13, 0), time(17, 0)),
    2: (time(13, 0), time(17, 0)),
    3: (time(10, 0), time(15, 0)),
    4: (time(10, 0), time(15, 0)),
}


def slot_starts(weekday: int) -> list[time]:
    bounds = FALL_HOURS.get(weekday)
    if bounds is None:
        return []
    start, end = bounds
    cursor = datetime.combine(date.min, start)
    stop = datetime.combine(date.min, end)
    slots = []
    while cursor < stop:
        slots.append(cursor.time())
        cursor += timedelta(minutes=30)
    return slots


def is_open_slot(day: date, start: time) -> bool:
    return start.replace(microsecond=0) in slot_starts(day.weekday())


def week_monday(day: date) -> date:
    return day - timedelta(days=day.weekday())


def shift_end(day: date, start: time) -> datetime:
    naive = datetime.combine(day, start) + timedelta(minutes=30)
    return timezone.make_aware(naive, timezone.get_current_timezone())


def parse_clock(value) -> time | None:
    if not isinstance(value, str):
        return None
    for fmt in ("%H:%M:%S", "%H:%M"):
        try:
            parsed = datetime.strptime(value.strip(), fmt).time()
            return parsed.replace(microsecond=0)
        except ValueError:
            continue
    return None
