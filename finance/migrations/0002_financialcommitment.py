import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ('finance', '0001_initial'),
    ]

    operations = [
        migrations.CreateModel(
            name='FinancialCommitment',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('name', models.CharField(max_length=100)),
                ('kind', models.CharField(choices=[('capped', 'Capped total (has payoff amount)'), ('open_ended', 'Open-ended (ongoing support)')], max_length=20)),
                ('envelope_category', models.CharField(choices=[('fixed', 'Fixed'), ('household', 'Household'), ('transport', 'Transport'), ('family', 'Family'), ('regulation', 'Regulation'), ('leisure', 'Leisure'), ('debt', 'Debt'), ('savings', 'Savings'), ('buffer', 'Buffer')], help_text='Which envelope bucket this commitment lives in each cycle.', max_length=20)),
                ('monthly_amount_kes', models.DecimalField(decimal_places=2, help_text='The KES amount allocated to this commitment per cycle.', max_digits=12)),
                ('total_amount_kes', models.DecimalField(blank=True, decimal_places=2, help_text='Only for capped commitments: the full amount to pay over time.', max_digits=12, null=True)),
                ('start_date', models.DateField(help_text='First cycle this commitment should be funded from.')),
                ('end_date', models.DateField(blank=True, help_text='Optional target wind-down date. Leave blank for open-ended.', null=True)),
                ('status', models.CharField(choices=[('active', 'Active'), ('paused', 'Paused'), ('completed', 'Completed'), ('cancelled', 'Cancelled')], default='active', max_length=20)),
                ('priority', models.PositiveSmallIntegerField(default=2, help_text='1 = must pay first (rent, fees). Higher numbers = lower priority.')),
                ('is_fixed', models.BooleanField(default=True, help_text='Fixed = amount should not change cycle to cycle. Unfix for flexible commitments.')),
                ('rollover_behaviour', models.CharField(choices=[('reset', 'Reset to allocated'), ('carry', 'Carry remainder forward'), ('absorb_buffer', 'Absorb into buffer')], default='reset', max_length=20)),
                ('notes', models.TextField(blank=True)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('user', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='financial_commitments', to=settings.AUTH_USER_MODEL)),
            ],
            options={
                'ordering': ['priority', 'name'],
                'unique_together': {('user', 'name')},
            },
        ),
        migrations.AddField(
            model_name='envelope',
            name='commitment',
            field=models.ForeignKey(
                blank=True,
                help_text='Set when this envelope is the cycle-local copy of a long-running commitment.',
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name='envelopes',
                to='finance.financialcommitment',
            ),
        ),
    ]
