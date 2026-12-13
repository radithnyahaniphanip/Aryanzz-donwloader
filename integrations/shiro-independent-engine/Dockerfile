# Independent CPU inference runtime. Deploy only this directory.
FROM ghcr.io/ggml-org/llama.cpp:server
USER root
RUN mkdir -p /home/shiro/cache && chown -R 1000:1000 /home/shiro
COPY start.sh /app/shiro-start.sh
ENV HOME=/home/shiro LLAMA_CACHE=/home/shiro/cache PORT=7860
USER 1000:1000
EXPOSE 7860
ENTRYPOINT ["/bin/sh", "/app/shiro-start.sh"]
