import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('finance', '0004_transaction_project_mood'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name='SocialContextOption',
            fields=[
                ('id', models.AutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                (
                    'label',
                    models.CharField(
                        help_text='Display name, e.g. "With wife".',
                        max_length=100,
                    ),
                ),
                (
                    'slug',
                    models.SlugField(
                        help_text='Stable identifier stored on Transaction.social_context.',
                        max_length=30,
                    ),
                ),
                (
                    'is_active',
                    models.BooleanField(
                        default=True,
                        help_text='Inactive options stay in history but are hidden from new capture flows.',
                    ),
                ),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                (
                    'user',
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name='social_context_options',
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                'ordering': ['label'],
                'unique_together': {('user', 'slug')},
            },
        ),
        migrations.AlterField(
            model_name='transaction',
            name='social_context',
            field=models.CharField(
                blank=True,
                default='',
                help_text='Slug referencing one of the user-defined SocialContextOption rows.',
                max_length=30,
            ),
        ),
    ]
