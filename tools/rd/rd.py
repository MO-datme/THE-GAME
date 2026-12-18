"""Tiny Retro Diffusion v2 client. Never prints the key.
Usage from other scripts: from rd import gen; imgs, cost = gen(payload, tag)
Each paid call is journaled in /tmp/rdout/journal.jsonl (tag, idempotency key, task id, cost)."""
import base64, json, os, time, uuid, requests

# the key comes from the env var, or is added by the environment's network secret for api.retrodiffusion.ai (header X-RD-Token)
KEY = os.environ.get("RETRO_DIFFUSION_API_KEY")
AUTH = {"X-RD-Token": KEY} if KEY else {}
URL = "https://api.retrodiffusion.ai/v2/inferences"
J = "/tmp/rdout/journal.jsonl"


def _log(d):
    with open(J, "a") as f:
        f.write(json.dumps(d) + "\n")


def cost(payload):
    p = dict(payload, check_cost=True)
    r = requests.post(URL, headers=AUTH, json=p, timeout=60)
    r.raise_for_status()
    return r.json().get("balance_cost")


def gen(payload, tag, tries=2):
    for attempt in range(tries):
        ik = str(uuid.uuid4())
        _log({"tag": tag, "ik": ik, "stage": "submit"})
        h = dict(AUTH, **{"Idempotency-Key": ik})
        for k in range(4):
            try:
                r = requests.post(URL, headers=h, json=payload, timeout=90)
                break
            except requests.RequestException:
                time.sleep(3 * (k + 1))
        if r.status_code >= 400:
            _log({"tag": tag, "ik": ik, "stage": "http_error", "code": r.status_code, "body": r.text[:300]})
            if r.status_code in (429, 503):
                time.sleep(20); continue
            raise RuntimeError(f"{tag}: HTTP {r.status_code} {r.text[:300]}")
        tid = r.json()["task_id"]
        _log({"tag": tag, "ik": ik, "task": tid, "stage": "accepted"})
        t0 = time.time()
        while True:
            time.sleep(3)
            try:
                t = requests.get(f"{URL}/tasks/{tid}", headers=AUTH, timeout=60).json()
            except requests.RequestException:
                continue
            if t["status"] in ("pending", "running", "accepted", "queued"):
                if time.time() - t0 > 600:
                    raise RuntimeError(f"{tag}: timeout")
                continue
            break
        if t["status"] == "succeeded":
            res = t["result"]
            _log({"tag": tag, "task": tid, "stage": "ok", "cost": res.get("balance_cost"), "left": res.get("remaining_balance")})
            return [base64.b64decode(b) for b in res.get("base64_images", [])], res.get("balance_cost", 0)
        _log({"tag": tag, "task": tid, "stage": "failed", "err": str(t.get("error"))[:300]})
        if "provider_busy" in str(t.get("error")):
            time.sleep(120)
    raise RuntimeError(f"{tag}: failed after {tries} tries: {t.get('error')}")


def b64file(path):
    return base64.b64encode(open(path, "rb").read()).decode()
