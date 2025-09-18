from django.db import migrations
from django.contrib.auth.hashers import make_password

def seed_default_user(apps, schema_editor):
    User = apps.get_model('auth', 'User')
    # Create or update a default student user for development/testing
    username = 'student1'
    password = 'password123'
    defaults = {
        'is_active': True,
        'is_staff': False,
        'is_superuser': False,
        'password': make_password(password),
        'email': 'student1@example.com',
        'first_name': 'Student',
        'last_name': 'One',
    }
    user, created = User.objects.update_or_create(username=username, defaults=defaults)


def unseed_default_user(apps, schema_editor):
    User = apps.get_model('auth', 'User')
    User.objects.filter(username='student1').delete()


class Migration(migrations.Migration):

    dependencies = [
        ('attendance', '0001_initial'),
        ('auth', '0012_alter_user_first_name_max_length'),
    ]

    operations = [
        migrations.RunPython(seed_default_user, unseed_default_user),
    ]