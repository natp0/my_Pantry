from urllib.parse import urlparse

from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.http import HttpResponseRedirect
from django.urls import include, path
from django.views import View

admin.site.site_header = "myPantry volunteer admin"
admin.site.site_title = "myPantry"
admin.site.index_title = "Fork and Field inventory"


def admin_login_location(request):
    user = request.user
    if user.is_authenticated and user.is_staff:
        return "/admin/"
    frontend = settings.FRONTEND_URL.rstrip("/")
    frontend_port = urlparse(frontend).port
    _host, separator, port_text = request.get_host().rpartition(":")
    request_port = int(port_text) if separator and port_text.isdigit() else None
    if frontend_port is not None and request_port == frontend_port:
        return "/login?role=admin"
    return f"{frontend}/login?role=admin"


class AdminLoginRedirect(View):
    def get(self, request):
        return HttpResponseRedirect(admin_login_location(request))

    def post(self, request):
        return self.get(request)


urlpatterns = [
    path("admin/login/", AdminLoginRedirect.as_view()),
    path("admin/", admin.site.urls),
    path("api/", include("inventory.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
