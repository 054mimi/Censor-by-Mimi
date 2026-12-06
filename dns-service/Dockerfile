FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY server.py ./server.py
USER 10001:10001
EXPOSE 853/tcp 8080/tcp
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD python -c "import os,urllib.request; r=urllib.request.Request('http://127.0.0.1:8080/health',headers={'Authorization':'Bearer '+os.environ['DNS_HEALTH_TOKEN']}); urllib.request.urlopen(r,timeout=3).read()" || exit 1
CMD ["python", "server.py"]
