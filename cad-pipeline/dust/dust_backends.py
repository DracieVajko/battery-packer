"""Backends Dust 9B can run on, and one client for all of them.

Dust (https://huggingface.co/Sandflow/dust-research-v1-9b) is a 9B Qwen3.5 fine-tune.
It speaks nothing special: any OpenAI-compatible server can host it, and the weights
also load directly with Transformers or Unsloth.

    python dust_backends.py --list          # every backend, URL and start command
    python dust_backends.py --detect        # probe the local servers that are up
"""
from __future__ import annotations

import json
import os
import socket
import sys
import urllib.error
import urllib.request

HF_REPO = "https://huggingface.co/Sandflow/dust-research-v1-9b"
HF_GGUF = "https://huggingface.co/Sandflow/dust-research-v1-9b"  # safetensors; GGUF via conversion

# kind: "openai" = HTTP /v1/chat/completions, "local" = load weights in-process
BACKENDS = {
    "ollama": {
        "kind": "openai",
        "label": "Ollama",
        "url": "http://127.0.0.1:11434/v1/chat/completions",
        "probe": "http://127.0.0.1:11434/api/tags",
        "model": "dust-research-v1-9b",
        "start": "ollama serve   # then: ollama create dust-research-v1-9b -f Modelfile",
        "note": "Ollama needs a GGUF import: convert the HF weights to GGUF (llama.cpp convert_hf_to_gguf.py) and write a Modelfile with FROM ./dust.gguf + TEMPLATE from the Qwen chat template. Quantised, so output quality differs from the fp16 model.",
    },
    "lmstudio": {
        "kind": "openai",
        "label": "LM Studio",
        "url": "http://127.0.0.1:1234/v1/chat/completions",
        "probe": "http://127.0.0.1:1234/v1/models",
        "model": "sandflow/dust-research-v1-9b",
        "start": "LM Studio -> Developer -> Start Server (port 1234); load Dust in the model picker",
        "note": "Load the HF repo (or a GGUF build) in LM Studio and start the local server.",
    },
    "llamacpp": {
        "kind": "openai",
        "label": "llama.cpp server",
        "url": "http://127.0.0.1:8080/v1/chat/completions",
        "probe": "http://127.0.0.1:8080/v1/models",
        "model": "dust",
        "start": "llama-server -m dust.gguf --mmproj mmproj.gguf -c 8192 --port 8080",
        "note": "GGUF + mmproj for the vision tower; --jinja uses the chat template from the GGUF metadata.",
    },
    "vllm": {
        "kind": "openai",
        "label": "vLLM",
        "url": "http://127.0.0.1:8000/v1/chat/completions",
        "probe": "http://127.0.0.1:8000/v1/models",
        "model": "Sandflow/dust-research-v1-9b",
        "start": "vllm serve Sandflow/dust-research-v1-9b --port 8000",
        "note": "The reference way to serve Dust (the model card says it loads in vLLM without remote code). Needs ~40 GB GPU memory at bf16.",
    },
    "sglang": {
        "kind": "openai",
        "label": "SGLang",
        "url": "http://127.0.0.1:30000/v1/chat/completions",
        "probe": "http://127.0.0.1:30000/v1/models",
        "model": "Sandflow/dust-research-v1-9b",
        "start": "python -m sglang.launch_server --model-path Sandflow/dust-research-v1-9b --port 30000",
        "note": "Alternative high-throughput OpenAI-compatible server.",
    },
    "hf-endpoint": {
        "kind": "openai",
        "label": "Hugging Face Inference Endpoint",
        "url": "https://<endpoint-name>.<region>.endpoints.huggingface.cloud/v1/chat/completions",
        "probe": None,
        "model": "Sandflow/dust-research-v1-9b",
        "start": "Deploy an Inference Endpoint for the repo on huggingface.co (needs an HF account + hardware)",
        "note": "Hosted; set the real endpoint URL and an HF token (api_key_env=HF_TOKEN).",
    },
    "openai-compatible": {
        "kind": "openai",
        "label": "Any OpenAI-compatible server",
        "url": "http://127.0.0.1:8000/v1/chat/completions",
        "probe": None,
        "model": "Sandflow/dust-research-v1-9b",
        "start": "Pass --endpoint with your server URL",
        "note": "Generic fallback for LocalAI, text-generation-webui, KoboldCpp, Jan, llama-cpp-python server, etc.",
    },
    "transformers": {
        "kind": "local",
        "label": "Transformers (in-process)",
        "url": None,
        "probe": None,
        "model": "Sandflow/dust-research-v1-9b",
        "start": "pip install 'transformers>=4.57' torch accelerate   (GPU with ~40 GB for bf16)",
        "note": "Loads the weights directly: AutoProcessor + AutoModelForImageTextToText.",
    },
    "unsloth": {
        "kind": "local",
        "label": "Unsloth (in-process, 4-bit)",
        "url": None,
        "probe": None,
        "model": "Sandflow/dust-research-v1-9b",
        "start": "pip install unsloth   (then FastModel.from_pretrained with load_in_4bit=True)",
        "note": "4-bit loading lowers GPU memory a lot; quality differs from bf16. Unsloth is mainly a fine-tuning stack, inference is its FastModel path.",
    },
}


LOCAL_MODEL_DIRS = [
    os.path.join(os.path.expanduser("~"), ".cache", "huggingface", "hub"),
    os.path.join(os.path.expanduser("~"), ".lmstudio", "models"),
    os.path.join(os.path.expanduser("~"), ".ollama", "models"),
    "D:/AI/Models/hub",
]


def find_local_dust():
    """Look for already downloaded Dust weights / GGUF files in the usual caches.

    Returns {"repos": [...], "gguf": [...], "incomplete_bytes": N}. Read-only.
    """
    repos, gguf, incomplete = [], [], 0
    for base in LOCAL_MODEL_DIRS:
        if not os.path.isdir(base):
            continue
        for name in sorted(os.listdir(base)):
            if "dust" not in name.lower():
                continue
            full = os.path.join(base, name)
            if not os.path.isdir(full):
                continue
            repos.append(full)
            for root, _dirs, files in os.walk(full):
                for f in files:
                    p = os.path.join(root, f)
                    try:
                        size = os.path.getsize(p)
                    except OSError:
                        continue
                    if f.endswith(".gguf"):
                        gguf.append({"path": p, "bytes": size})
                    elif f.endswith(".incomplete"):
                        incomplete += size
    return {"repos": repos, "gguf": gguf, "incomplete_bytes": incomplete}


def default_settings():
    return {
        "backend": "auto",
        "endpoint": None,
        "api_key_env": "DUST_API_KEY",
        "model": None,
        "temperature": 0.2,
        "max_tokens": 4096,
        "timeout_s": 600,
        "local": {"model_path": None, "device_map": "auto", "load_in_4bit": False},
        "hf": {"repo_url": HF_REPO},
    }


def load_settings(path=None):
    """Read settings JSON, layered over the defaults."""
    s = default_settings()
    if path and os.path.exists(path):
        user = json.load(open(path, encoding="utf-8"))
        for k, v in user.items():
            if isinstance(v, dict) and isinstance(s.get(k), dict):
                s[k].update(v)
            else:
                s[k] = v
    return s


def resolve(settings):
    """Return the concrete backend entry for the settings (auto-detect if needed)."""
    name = settings.get("backend") or "auto"
    if name == "auto":
        name = detect()[0] if detect() else "openai-compatible"
    if name not in BACKENDS:
        raise SystemExit("Unknown backend '" + name + "'. Known: " + ", ".join(sorted(BACKENDS)))
    entry = dict(BACKENDS[name])
    entry["name"] = name
    if settings.get("endpoint"):
        entry["url"] = settings["endpoint"]
    if settings.get("model"):
        entry["model"] = settings["model"]
    return entry


def _checked_url(url):
    """Only plain http(s) endpoints are allowed (the URL comes from the user's settings)."""
    if not url or not str(url).startswith(("http://", "https://")):
        raise SystemExit("Endpoint must be an http:// or https:// URL, got: " + str(url))
    return url


def _reachable(url, timeout=0.6):
    if not url:
        return False
    try:
        req = urllib.request.Request(_checked_url(url), headers={"Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=timeout):
            return True
    except Exception:
        return False


def detect():
    """Names of the local servers that answer right now, in a stable order."""
    return [name for name, b in BACKENDS.items() if b.get("probe") and _reachable(b["probe"])]


def chat(messages, settings, backend_name=None):
    """Send the messages to the configured backend and return the assistant text."""
    if backend_name:
        settings = dict(settings, backend=backend_name)
    entry = resolve(settings)
    if entry["kind"] == "local":
        return _chat_local(messages, settings, entry)
    return _chat_http(messages, settings, entry)


def _chat_http(messages, settings, entry):
    url = entry["url"]
    if not url or "<endpoint-name>" in url:
        raise SystemExit("Backend '" + entry["name"] + "' needs a real endpoint URL (--endpoint).")
    body = {
        "model": entry.get("model") or settings.get("model") or "Sandflow/dust-research-v1-9b",
        "messages": messages,
        "temperature": settings.get("temperature", 0.2),
        "max_tokens": settings.get("max_tokens", 4096),
        "stream": False,
    }
    headers = {"Content-Type": "application/json", "Accept": "application/json"}
    token = os.environ.get(settings.get("api_key_env") or "DUST_API_KEY")
    if token:
        headers["Authorization"] = "Bearer " + token
    req = urllib.request.Request(_checked_url(url), data=json.dumps(body).encode("utf-8"), headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=settings.get("timeout_s", 600)) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", "replace")[:800]
        raise SystemExit("Backend '" + entry["name"] + "' returned HTTP " + str(exc.code) + ": " + detail)
    except (urllib.error.URLError, socket.timeout) as exc:
        raise SystemExit("Cannot reach '" + entry["name"] + "' at " + url + " (" + str(getattr(exc, 'reason', exc)) + ").\nStart it with:\n  " + entry.get("start", ""))
    return data["choices"][0]["message"]["content"]


def _chat_local(messages, settings, entry):
    local = settings.get("local", {})
    model_path = local.get("model_path") or entry.get("model")
    if not model_path:
        raise SystemExit("Local backend needs local.model_path (HF repo id or a folder with the weights).")
    try:
        import torch
        from transformers import AutoProcessor, AutoModelForImageTextToText
    except ImportError as exc:
        raise SystemExit("Missing package for the local backend: " + str(exc) + "\nInstall:\n  " + entry.get("start", ""))
    if entry["name"] == "unsloth":
        try:
            from unsloth import FastModel
            model, tokenizer = FastModel.from_pretrained(model_name=model_path, load_in_4bit=bool(local.get("load_in_4bit", True)))
            processor = tokenizer
        except ImportError as exc:
            raise SystemExit("unsloth is not installed (" + str(exc) + ").\nInstall:\n  " + entry.get("start", ""))
    else:
        processor = AutoProcessor.from_pretrained(model_path)
        model = AutoModelForImageTextToText.from_pretrained(model_path, device_map=local.get("device_map", "auto"), torch_dtype="auto")
    inputs = processor.apply_chat_template(messages, add_generation_prompt=True, tokenize=True, return_dict=True, return_tensors="pt")
    inputs = {k: (v.to(model.device) if hasattr(v, "to") else v) for k, v in inputs.items()}
    with torch.no_grad():
        out = model.generate(**inputs, max_new_tokens=settings.get("max_tokens", 4096), temperature=settings.get("temperature", 0.2), do_sample=settings.get("temperature", 0.2) > 0)
    gen = out[0][inputs["input_ids"].shape[-1]:]
    return processor.decode(gen, skip_special_tokens=True)


def print_backends():
    print("Dust 9B backends (model: " + HF_REPO + ")\n")
    for name, b in BACKENDS.items():
        print("  " + name.ljust(18) + b["label"])
        print("    " + ("URL   " + (b["url"] or "-")))
        print("    start " + b["start"])
        print("    note  " + b["note"])
        print()


def main():
    if "--list" in sys.argv:
        print_backends()
    elif "--detect" in sys.argv:
        found = detect()
        print("Detected local servers: " + (", ".join(found) if found else "none"))
        local = find_local_dust()
        print("Downloaded Dust files:")
        for r in local["repos"]:
            print("  repo  " + r)
        for g in local["gguf"]:
            print("  gguf  " + g["path"] + "  (" + str(round(g["bytes"] / 1e6)) + " MB)")
        if local["incomplete_bytes"]:
            print("  in progress: " + str(round(local["incomplete_bytes"] / 1e6)) + " MB (.incomplete)")
        if not local["repos"]:
            print("  none found - download from " + HF_REPO)
    else:
        print(__doc__)


if __name__ == "__main__":
    main()
