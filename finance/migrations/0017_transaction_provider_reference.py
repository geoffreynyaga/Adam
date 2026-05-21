from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('finance', '0016_remove_intercontexttransfer_expected_return_on'),
    ]

    operations = [
        migrations.AddField(
            model_name='transaction',
            name='provider_reference',
            field=models.CharField(
                blank=True,
                db_index=True,
                help_text='External transaction reference from M-Pesa or bank SMS captures.',
                max_length=64,
            ),
        ),
    ]
