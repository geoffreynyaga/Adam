import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ('finance', '0002_financialcommitment'),
    ]

    operations = [
        migrations.CreateModel(
            name='IncomeSource',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('label', models.CharField(help_text='Display name, e.g. "Job A Salary".', max_length=100)),
                ('slug', models.SlugField(help_text='Stable identifier stored on Transaction.income_source.', max_length=50)),
                ('is_active', models.BooleanField(default=True, help_text='Inactive sources stay in history but are hidden from new capture flows.')),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('user', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='income_sources', to=settings.AUTH_USER_MODEL)),
            ],
            options={
                'ordering': ['label'],
                'unique_together': {('user', 'slug')},
            },
        ),
        migrations.AlterField(
            model_name='transaction',
            name='income_source',
            field=models.CharField(
                blank=True,
                help_text='Slug referencing one of the user-defined IncomeSource rows. Set when direction=in.',
                max_length=50,
            ),
        ),
    ]
