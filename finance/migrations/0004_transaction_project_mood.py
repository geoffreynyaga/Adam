import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('finance', '0003_incomesource'),
        ('tasks', '0003_task_pair_id'),
    ]

    operations = [
        migrations.AddField(
            model_name='transaction',
            name='mood',
            field=models.CharField(
                blank=True,
                choices=[
                    ('happy', 'Happy'),
                    ('sad', 'Sad'),
                    ('angry', 'Angry'),
                    ('ashamed', 'Ashamed'),
                    ('anxious', 'Anxious'),
                    ('guilty', 'Guilty'),
                    ('celebratory', 'Celebratory'),
                    ('neutral', 'Neutral'),
                ],
                default='',
                help_text='Emotional state at the time of the transaction. Used for spend-versus-mood pattern analysis.',
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name='transaction',
            name='project',
            field=models.ForeignKey(
                blank=True,
                help_text='Optional project this spend belongs to. Resolved from /slug mentions in captures.',
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name='transactions',
                to='tasks.project',
            ),
        ),
    ]
