"""Smoke-test a deployed Shiro inference service using only Python stdlib."""
import json
import os
import urllib.error
import urllib.parse
import urllib.request

base = os.environ["SHIRO_ENGINE_URL"].rstrip("/")
key = os.environ["LLAMA_API_KEY"]
parsed = urllib.parse.urlparse(base)
assert parsed.scheme == "https" or (parsed.scheme == "http" and parsed.hostname in ("localhost", "127.0.0.1")), "Use HTTPS"
assert not parsed.username and not parsed.password and not parsed.query and not parsed.fragment
assert len(key) >= 32

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

opener = urllib.request.build_opener(NoRedirect())
payload = {
    "model": "shiro-independent",
    "messages": [
        {"role": "system", "content": "Jawab dalam bahasa Indonesia."},
        {"role": "user", "content": "Nama saya Rani."},
        {"role": "assistant", "content": "Baik, Rani."},
        {"role": "user", "content": "Siapa nama saya? Jawab satu kata."}
    ],
    "max_tokens": 32, "temperature": 0, "stream": False
}

def request(path, body=None, auth=False):
    headers = {"Content-Type": "application/json"}
    if auth:
        headers["Authorization"] = "Bearer " + key
    req = urllib.request.Request(base + path, data=None if body is None else json.dumps(body).encode(), headers=headers)
    with opener.open(req, timeout=180) as res:
        return res.status, json.load(res)

status, health = request("/health")
assert status == 200 and health.get("status") == "ok", "Model is not ready"
try:
    request("/v1/chat/completions", payload)
except urllib.error.HTTPError as exc:
    assert exc.code in (401, 403), f"Unexpected auth status {exc.code}"
else:
    raise AssertionError("Unauthenticated inference was accepted")
status, response = request("/v1/chat/completions", payload, True)
assert status == 200
answer = response["choices"][0]["message"]["content"]
assert isinstance(answer, str) and "rani" in answer.lower(), "Conversation context test failed"
print("PASS: readiness, authentication, real inference and history")
