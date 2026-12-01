from django.urls import path

from .views import (
    CategoryListView,
    ClosureDetailView,
    ClosureListView,
    EventListView,
    IntakeConfirmView,
    IntakeView,
    ItemListView,
    StaffItemListView,
    StaffItemUpdateView,
    StaffSessionView,
    StaffTokenView,
    VolunteerCalendarView,
    VolunteerShiftDetailView,
    VolunteerShiftView,
)

urlpatterns = [
    path("categories/", CategoryListView.as_view(), name="category-list"),
    path("events/", EventListView.as_view(), name="event-list"),
    path("volunteer-calendar/", VolunteerCalendarView.as_view(), name="volunteer-calendar"),
    path("volunteer-shifts/", VolunteerShiftView.as_view(), name="volunteer-shift-list"),
    path(
        "volunteer-shifts/<int:pk>/",
        VolunteerShiftDetailView.as_view(),
        name="volunteer-shift-detail",
    ),
    path("closures/", ClosureListView.as_view(), name="closure-list"),
    path("closures/<int:pk>/", ClosureDetailView.as_view(), name="closure-detail"),
    path("items/", ItemListView.as_view(), name="item-list"),
    path("staff/items/", StaffItemListView.as_view(), name="staff-item-list"),
    path("staff/items/<int:pk>/", StaffItemUpdateView.as_view(), name="staff-item-update"),
    path("auth/token/", StaffTokenView.as_view(), name="staff-token"),
    path("auth/session/", StaffSessionView.as_view(), name="staff-session"),
    path("intake/", IntakeView.as_view(), name="intake"),
    path("intake/<int:pk>/confirm/", IntakeConfirmView.as_view(), name="intake-confirm"),
]
