# Censor by Mimi source guide: Standalone DNS-over-TLS gateway and its deployment/test configuration
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY server.py ./server.py
USER 10001:10001
EXPOSE 853/tcp 8080/tcp
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD python -c "import os,ssl,urllib.request; c=ssl._create_unverified_context(); r=urllib.request.Request('https://127.0.0.1:8080/health',headers={'Authorization':'Bearer '+os.environ['DNS_HEALTH_TOKEN']}); urllib.request.urlopen(r,context=c,timeout=3).read()" || exit 1
CMD ["python", "server.py"]
