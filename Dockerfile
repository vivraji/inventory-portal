FROM python:3.12.16-slim
WORKDIR /app
COPY requirements-runtime.lock .
RUN pip install --no-cache-dir -r requirements-runtime.lock
COPY app.py intelligence.py ./
COPY static ./static
RUN mkdir -p /app/data/uploads
EXPOSE 8000
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000"]
