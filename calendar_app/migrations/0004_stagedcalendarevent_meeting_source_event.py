import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


def split_meetings_into_staging(apps, schema_editor):
    Meeting = apps.get_model('calendar_app', 'Meeting')
    StagedCalendarEvent = apps.get_model('calendar_app', 'StagedCalendarEvent')

    delete_ids = []

    for meeting in Meeting.objects.all().iterator():
        staged = StagedCalendarEvent.objects.create(
            user_id=meeting.user_id,
            device_event_id=meeting.device_event_id,
            device_calendar_id=meeting.device_calendar_id,
            title=meeting.title,
            starts_at=meeting.starts_at,
            ends_at=meeting.ends_at,
            starts_on_date=meeting.starts_on_date,
            location=meeting.location,
            organizer_email=meeting.organizer_email,
            attendees_json=meeting.attendees_json,
            meeting_url=meeting.meeting_url,
            recurrence_series_id=meeting.recurrence_series_id,
            is_cancelled=meeting.is_cancelled,
            created_at=meeting.created_at,
            updated_at=meeting.updated_at,
        )

        is_confirmed = bool(
            meeting.notes_saved_at
            or meeting.notes_file_path
            or meeting.job_context_id
            or meeting.project_id
            or meeting.linked_task_id
            or meeting.is_one_on_one
        )

        if is_confirmed:
            meeting.source_event_id = staged.id
            meeting.save(update_fields=['source_event'])
        else:
            delete_ids.append(meeting.id)

    if delete_ids:
        Meeting.objects.filter(id__in=delete_ids).delete()


class Migration(migrations.Migration):

    dependencies = [
        ('calendar_app', '0003_meeting_alter_calendarevent_unique_together_and_more'),
    ]

    operations = [
        migrations.CreateModel(
            name='StagedCalendarEvent',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('device_event_id', models.CharField(max_length=255)),
                ('device_calendar_id', models.CharField(blank=True, default='', max_length=255)),
                ('title', models.CharField(max_length=500)),
                ('starts_at', models.DateTimeField()),
                ('ends_at', models.DateTimeField()),
                ('starts_on_date', models.DateField()),
                ('location', models.CharField(blank=True, default='', max_length=500)),
                ('organizer_email', models.EmailField(blank=True, default='', max_length=254)),
                ('attendees_json', models.JSONField(default=list)),
                ('meeting_url', models.URLField(blank=True, default='')),
                ('recurrence_series_id', models.CharField(blank=True, default='', max_length=64)),
                ('is_cancelled', models.BooleanField(default=False)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('user', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='staged_calendar_events', to=settings.AUTH_USER_MODEL)),
            ],
            options={
                'ordering': ['starts_at'],
            },
        ),
        migrations.AddField(
            model_name='meeting',
            name='source_event',
            field=models.OneToOneField(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='confirmed_meeting', to='calendar_app.stagedcalendarevent'),
        ),
        migrations.AddIndex(
            model_name='stagedcalendarevent',
            index=models.Index(fields=['user', 'starts_at'], name='calendar_ap_user_id_5ee576_idx'),
        ),
        migrations.AddIndex(
            model_name='stagedcalendarevent',
            index=models.Index(fields=['user', 'starts_on_date'], name='calendar_ap_user_id_3855ef_idx'),
        ),
        migrations.AddIndex(
            model_name='stagedcalendarevent',
            index=models.Index(fields=['user', 'device_calendar_id'], name='calendar_ap_user_id_4c0c77_idx'),
        ),
        migrations.AlterUniqueTogether(
            name='stagedcalendarevent',
            unique_together={('user', 'device_event_id')},
        ),
        migrations.RunPython(split_meetings_into_staging, migrations.RunPython.noop),
    ]
