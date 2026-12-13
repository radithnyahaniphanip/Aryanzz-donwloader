# Shiro Independent Engine — isolated cloud deployment

This directory is a standalone CPU inference prototype, not a deployment of the
existing Shiro website or Downloader. No Railway or Cloudflare resources are
required to build or run this container. No API secrets are committed.

## Architecture
Shiro server -> HTTPS + private bearer key -> llama.cpp -> open-weight GGUF model.
The model executes on the chosen remote host, not the user's phone. The default
Qwen2.5-1.5B-Instruct Q4_K_M model is for basic text and integration testing, not
Claude-equivalent coding, images, audio or video. Review model license before use.
Model source: https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF
Runtime: https://github.com/ggml-org/llama.cpp

## Cloud deployment
Use a Docker-capable cloud host with approximately 4 GB RAM or more for this
starting configuration (estimate; benchmark actual memory). A 512 MB free
instance is unsuitable. For Hugging Face Docker Spaces, copy Dockerfile and
start.sh into the Space root and set app_port: 7860 in Space metadata.
New compute Spaces may require a subscription. For generic cloud hosts, build
using this directory as the Docker context. Set a random 32+ character
LLAMA_API_KEY as a server secret, not in the Dockerfile or frontend.
Expose HTTPS with the host's reverse proxy, and use /health for readiness.
Prefer a persistent cache volume mounted at /home/shiro/cache owned by UID 1000.
Model downloads occur at startup on the host; ephemeral storage can cause repeats.
The upstream container tag is mutable; pin a reviewed image digest for production.

## Configuration
- PORT: default 7860
- SHIRO_MODEL: default Qwen/Qwen2.5-1.5B-Instruct-GGUF:Q4_K_M
- SHIRO_CONTEXT: default 8192, 2048–32768 (subject to hardware/model)
- SHIRO_THREADS: default 2
- LLAMA_API_KEY: mandatory, private, random base64url/hex secret

## API and integration
Use POST /v1/chat/completions with model "shiro-independent", messages and
max_tokens. Send Authorization: Bearer <secret> from the trusted Shiro backend.
Never send this shared key to the browser, never enable arbitrary model/URL
selection in client input. Preserve full relevant conversation history at the
caller. Apply user authentication, per-user concurrency and body/output limits
at the public application gateway. The server has a single inference slot.
A 6000-token generation default is not an unlimited context or throughput
guarantee. Restrict public ingress where possible. Do not log conversation bodies.
Use HTTPS outside localhost. Do not connect the existing production site until
a real smoke test succeeds and an owner approves the cutover.

## Smoke test
From a trusted environment set SHIRO_ENGINE_URL and LLAMA_API_KEY, then
run python3 smoke.py. It checks readiness, rejects unauthenticated inference,
and requests a real answer using a prior conversation turn.
This source does not claim the Docker build, model download, or live inference
has passed. It is not yet connected to Shiro V159.

## Capacity
No external LLM token quota applies to self-hosted inference. Hosting costs,
CPU/GPU, memory, concurrency, network, model context and service uptime still
apply. Use a larger tested coding model on adequate hardware for full-stack
projects. Video rendering and GPU generation require separate services.
