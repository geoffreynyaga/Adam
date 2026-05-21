from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('tasks', '0008_task_is_high_stakes_task_stakes_reason'),
    ]

    operations = [
        migrations.AddField(
            model_name='task',
            name='completion_signal',
            field=models.CharField(
                blank=True,
                help_text='Capture phrase that justified marking this task completed immediately.',
                max_length=100,
            ),
        ),
    ]
