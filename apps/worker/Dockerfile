FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    HF_HOME=/root/.cache/huggingface \
    DATA_DIR=/data \
    OMP_NUM_THREADS=4

RUN apt-get update && apt-get install -y --no-install-recommends \
      ffmpeg \
      libgl1 \
      libglib2.0-0 \
      fonts-dejavu-core \
      fonts-liberation \
      curl \
      ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY pyproject.toml README.md ./
COPY clipforge_worker ./clipforge_worker

# Base + scene detection + OpenCV (face tracking / thumbnail heuristics).
# Add `mediapipe` by changing the extra to `[scenes,reframe]` if you want it.
RUN pip install --upgrade pip && pip install ".[scenes]"

COPY entrypoint.sh /app/entrypoint.sh
RUN chmod +x /app/entrypoint.sh

RUN mkdir -p /data /root/.cache/huggingface

EXPOSE 8001
CMD ["/app/entrypoint.sh"]
