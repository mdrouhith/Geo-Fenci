from django.core.management.base import BaseCommand
from django.db.models import Count
from attendance.models import AttendanceSession


class Command(BaseCommand):
    help = 'Clean up duplicate attendance sessions'

    def handle(self, *args, **options):
        # Find duplicate open sessions (same user, zone, no exit_time)
        duplicates = (
            AttendanceSession.objects
            .filter(exit_time__isnull=True)
            .values('user', 'zone')
            .annotate(count=Count('id'))
            .filter(count__gt=1)
        )
        
        total_deleted = 0
        
        for duplicate in duplicates:
            # Get all sessions for this user/zone combination
            sessions = AttendanceSession.objects.filter(
                user=duplicate['user'],
                zone=duplicate['zone'],
                exit_time__isnull=True
            ).order_by('enter_time')
            
            # Keep the first (oldest) session, delete the rest
            sessions_to_delete = sessions[1:]
            count = len(sessions_to_delete)
            
            if count > 0:
                self.stdout.write(
                    f"Deleting {count} duplicate sessions for user {duplicate['user']} in zone {duplicate['zone']}"
                )
                
                for session in sessions_to_delete:
                    session.delete()
                    total_deleted += 1
        
        self.stdout.write(
            self.style.SUCCESS(f'Successfully cleaned up {total_deleted} duplicate sessions')
        )