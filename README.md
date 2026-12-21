# StudyHub: steps 1 and 2

## Backend
    cd backend
    python -m venv venv
    source venv/bin/activate        # Windows: venv\Scripts\activate
    pip install -r requirements.txt
    python manage.py makemigrations core
    python manage.py migrate
    python manage.py createsuperuser
    python manage.py runserver
Dashboard: http://localhost:8000/admin/

SQLite is used by default. For PostgreSQL set DB_NAME, DB_USER, DB_PASSWORD, DB_HOST.

## Frontend
    cd frontend
    npm install
    npm run dev

## Before deploying
Set DJANGO_SECRET_KEY, DJANGO_DEBUG=0, DJANGO_ALLOWED_HOSTS and move uploads to cloud storage.
