FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app
COPY services/sig2-demo-api/requirements-container.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt
COPY services/sig2-demo-api/app.py ./

RUN useradd --create-home --uid 10001 demoapi
USER demoapi

EXPOSE 5000
CMD ["gunicorn", "--bind", "0.0.0.0:5000", "--workers", "1", "--threads", "4", "--access-logfile", "-", "app:app"]
