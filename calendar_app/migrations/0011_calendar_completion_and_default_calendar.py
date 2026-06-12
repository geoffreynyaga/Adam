from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("calendar_app", "0010_widen_meeting_url"),
    ]

    operations = [
        migrations.AddField(
            model_name="calendarsettings",
            name="default_device_calendar_id",
            field=models.CharField(blank=True, default="", max_length=255),
        ),
        migrations.AddField(
            model_name="meeting",
            name="device_calendar_title",
            field=models.CharField(blank=True, default="", max_length=255),
        ),
        migrations.AddField(
            model_name="meeting",
            name="is_done",
            field=models.BooleanField(default=False),
        ),
        migrations.AddField(
            model_name="stagedcalendarevent",
            name="device_calendar_title",
            field=models.CharField(blank=True, default="", max_length=255),
        ),
    ]
