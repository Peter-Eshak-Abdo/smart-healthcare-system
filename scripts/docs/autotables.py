"""Tables of the book that come straight from the code (facts.json), from recorded calls and from measurements."""
import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HERE = ROOT / "scripts" / "docs"


def load(name):
    p = HERE / name
    return json.loads(p.read_text("utf8")) if p.exists() else {}


F, SAMPLES, BENCH, QA = load("facts.json"), load("samples.json"), load("bench.json"), load("qa.json")
ROLES = {"patient": "Pat.", "doctor": "Doc.", "secretary": "Sec.", "pharmacist": "Pharm.", "pharmacy_manager": "Mgr.", "pharmacy_staff": "Staff", "paramedic": "Crew", "admin": "Admin"}


def t_permissions():
    names = []
    for r in ROLES:
        names += [p for p in F["permissions"][r] if p not in names]
    return [["Permission", *ROLES.values()]] + [[p] + ["yes" if p in F["permissions"][r] else "-" for r in ROLES] for p in names]


def t_limits():
    what = {
        "auth_ip": "Sign-up attempts from one address", "auth_connection": "Sign-in calls from one connection", "global_user": "All calls of one user",
        "emergency_identify_min": "Emergency identification, short term", "emergency_identify_hour": "Emergency identification, long term", "emergency_manual_search": "Search by National ID",
        "rx_check": "Safety checks of a doctor", "rx_verify_fail": "Failed pickup codes", "webhook_fail": "Forged payment messages from one sender", "pos_key": "Calls of one pharmacy till", "share_code_fail": "Wrong share codes", "assistant_msg": "Messages to the assistant",
        "biometric_enroll_fail": "Failed face enrolments", "liveness_fail": "Failed head-turn checks", "otp_send": "SMS codes sent", "otp_verify_fail": "Wrong SMS codes",
    }
    t = lambda s: f"{s // 3600} h" if s >= 3600 and s % 3600 == 0 else f"{s // 60} min" if s >= 60 else f"{s} s"
    return [["Limit", "What it counts", "Allowed", "Blocked for"]] + [[k, what.get(k, ""), f"{v['points']} in {t(v['duration'])}", t(v["blockDuration"]) if v.get("blockDuration") else "until the time ends"] for k, v in F["buckets"].items()]


def _endpoints(*tags):
    """One row for each path; the calls of a path stand together."""
    by = {}
    for e in F["endpoints"]:
        if e["tag"] in tags:
            by.setdefault(e["path"], []).append(e)
    return [["Path", "Calls"]] + [[p.replace("/v1", "", 1).replace("/", "/\u200b"), "; ".join(f"{e['method']}: {e['summary'].rstrip('.')}" for e in es)] for p, es in by.items()]


t_api_auth = lambda: _endpoints("Auth", "Account")
t_api_patient = lambda: _endpoints("Patient", "Access", "Biometrics")
t_api_appointments = lambda: _endpoints("Appointments", "Medications")
t_api_doctor = lambda: _endpoints("Doctor", "Prescriptions")
t_api_pharmacy = lambda: _endpoints("Pharmacy")
t_api_emergency = lambda: _endpoints("Emergency")
t_api_ai = lambda: _endpoints("AI", "Assistant")
t_api_notifications = lambda: _endpoints("Notifications")
t_api_admin = lambda: _endpoints("Admin")
t_api_clinic = lambda: _endpoints("Clinic")
t_api_payments = lambda: _endpoints("Payments")
t_api_orders = lambda: _endpoints("Pharmacy orders", "Till connection")
t_api_record = lambda: _endpoints("Patient record", "Me")
t_api_system = lambda: _endpoints("System", "Reference")


def t_errors():
    items = sorted(F["errors"].items(), key=lambda x: (x[1], x[0]))
    by = {}
    for code, status in items:
        by.setdefault(status, []).append(code)
    meaning = {200: "The search worked and found nobody", 400: "A header is missing", 401: "Not signed in, or the proof is not valid", 403: "Signed in, but not allowed", 404: "Not found, or not yours", 409: "Conflicts with the present state", 410: "The time is over", 422: "The content is not acceptable", 429: "Too many attempts", 500: "Our fault; the details are only in the log", 501: "Not available in this installation", 503: "An outside service does not answer", 504: "An outside service was too slow"}
    return [["HTTP", "Meaning", "Codes"]] + [[str(s), meaning.get(s, ""), ", ".join(c)] for s, c in by.items()]


def t_notifications():
    link = {"home": "home"}
    return [["Event", "Title (English)", "Text (Arabic)", "Opens"]] + [[n["template"].replace("_", " "), n["en"]["title"], n["ar"]["body"], n["route"]["web"]] for n in F["notifications"]]


def t_red_flags():
    means = {
        "RF-SUICIDE-01": "Thoughts of self-harm", "RF-CARDIAC-01": "Chest pain with sweating, short breath or pain in the arm", "RF-CARDIAC-02": "Severe or crushing chest pain", "RF-STROKE-01": "Weak side, drooping face or slurred speech",
        "RF-BREATH-01": "Cannot breathe", "RF-ANAPH-01": "Swelling of face or throat, reaction with short breath", "RF-BLEED-01": "Heavy bleeding, blood in vomit", "RF-CONSC-01": "Unconscious or in a fit",
        "RF-POISON-01": "Poison or overdose", "RF-PREG-01": "Bleeding, severe pain or no movement in pregnancy", "RF-INFANT-01": "Fever in a baby under three months", "RF-TRAUMA-01": "Serious accident, fall or wound",
        "RF-BITE-01": "Snake bite or scorpion sting", "RF-DIABETES-01": "Very high or very low sugar with other signs", "RF-MENING-01": "Fever with a stiff neck or a rash that stays", "RF-HEAD-01": "Sudden worst headache, or after a head injury",
        "UR-CHEST-01": "Chest pain without other signs", "UR-BREATH-01": "Short breath on effort", "UR-HEADACHE-01": "Strong headache with eye or feeling changes", "UR-FOODPOISON-01": "Vomiting and diarrhoea after food",
    }
    return [["Rule", "Danger sign", "Level", "Sent to"]] + [[r["id"], means.get(r["id"], ""), r["level"], r["specialty"].replace("_", " ")] for r in F["redFlags"]]


def t_interactions():
    n = lambda s: s.replace("ING-", "").replace("CLS-", "").replace("-", " ").replace("_", " ").capitalize()
    return [["Medicine A", "Medicine B", "Severity", "Why"]] + [[n(i["a"]), n(i["b"]), i["severity"], i["why"]] for i in F["datasets"]["interactions"][:16]]


def t_cross():
    n = lambda s: s.replace("CLS-", "").replace("ING-", "").replace("-", " ").capitalize()
    return [["Allergy to", "Also dangerous", "If the allergy was severe", "If it was mild"]] + [[n(c["allergen_class"]), n(c["target_class"]), c["severity_if_severe"], c["severity_if_mild"]] for c in F["datasets"]["cross"]]


def t_triage():
    return [["Specialty", "Arabic name", "Examples of complaints", "Danger signs"]] + [[t["en"], t["ar"], "، ".join(t["symptoms"][:3]), "; ".join(t["flags"][:2])] for t in F["datasets"]["triage"]]


def t_code_size():
    s = F["size"]
    names = {"contracts": "Contracts and tokens (packages)", "backend": "API service (backend-api/src)", "web": "Web portal (web-admin)", "mobile": "Flutter app (mobile-app/lib)", "tests": "Automated tests"}
    return [["Part", "Files", "Lines"]] + [[names[k], str(v["files"]), f"{v['lines']:,}"] for k, v in s.items()]


def t_versions():
    v = F["versions"]
    pick = [
        ("express", "backend", "HTTP server"), ("firebase-admin", "backend", "Accounts, Firestore, push messages"), ("zod", "backend", "Validation of every request"), ("@google/genai", "backend", "Gemini client"),
        ("onnxruntime-node", "backend", "Runs the two face models"), ("sharp", "backend", "Image decoding and scaling"), ("jose", "backend", "Signed tokens (EdDSA)"), ("canonicalize", "backend", "Canonical JSON (RFC 8785)"),
        ("ioredis", "backend", "Redis client"), ("rate-limiter-flexible", "backend", "Limits by purpose"), ("pino", "backend", "Structured log"), ("@simplewebauthn/server", "backend", "Passkeys"), ("web-push", "backend", "Web push with own keys"), ("helmet", "backend", "Security headers"),
        ("next", "web", "Web framework"), ("react", "web", "User interface"), ("tailwindcss", "web", "Styles"), ("next-intl", "web", "Arabic and English"), ("@tanstack/react-query", "web", "Loading and caching"), ("zustand", "web", "Small shared state"),
        ("firebase", "web", "Sign-in and web push"), ("leaflet", "web", "Maps"), ("@playwright/test", "web", "Browser tests"), ("vitest", "web", "Unit and component tests"),
        ("flutter_riverpod", "pubspec", "State of the app"), ("go_router", "pubspec", "Navigation and links"), ("dio", "pubspec", "HTTP client"), ("firebase_messaging", "pubspec", "Push messages"), ("hive_ce", "pubspec", "Encrypted local box"),
        ("flutter_secure_storage", "pubspec", "Keys in the phone's keystore"), ("local_auth", "pubspec", "Fingerprint and face of the phone"), ("mobile_scanner", "pubspec", "QR scanner"), ("onesignal_flutter", "pubspec", "Push messages"), ("speech_to_text", "pubspec", "Dictation"), ("flutter_map", "pubspec", "Maps"),
    ]
    part = {"backend": "API", "web": "Web", "pubspec": "App"}
    return [["Library", "Version", "Part", "Used for"]] + [[n, str(v[p][n]).lstrip("^"), part[p], use] for n, p, use in pick]


def t_benchmark_speed():
    f = lambda x: f"{x:.3f} ms" if x < 1 else f"{x:.1f} ms"
    return [["Operation", "Runs", "Median", "95 of 100 are faster than"]] + [[r["name"], str(r["runs"]), f(r["p50"]), f(r["p95"])] for r in BENCH.get("rows", [])]


def t_colours():
    c = F["tokens"]["colors"]
    use = [("primary", "Buttons, links, active items"), ("secondary", "Second accent"), ("tertiary", "Confirmed, verified"), ("error", "Errors and danger"), ("surface", "Page background"), ("surface-container", "Cards"), ("on-surface", "Text"), ("on-surface-variant", "Quiet text"), ("outline", "Borders")]
    return [["Token", "Light", "Dark", "Used for"]] + [[k, c["light"].get(k, ""), c["dark"].get(k, ""), u] for k, u in use]


def t_tests():
    rows = [["Suite", "Tool", "Result", "Command"]]
    for r in QA.get("suites", []):
        rows.append([r["name"], r["tool"], r["result"], r["command"]])
    return rows


def t_e2e_matrix():
    rows = [["Role and journey", *QA.get("columns", [])]]
    return rows + [[r["name"], *r["cells"]] for r in QA.get("matrix", [])]


def tree(path):
    """The folders of a part of the repository, two or three levels deep, with the number of files."""
    root, _, depth = path.partition(" ")
    depth = int(depth or 2)
    files = subprocess.run(["git", "ls-files", root], cwd=ROOT, capture_output=True, text=True, encoding="utf8", check=True).stdout.split("\n")
    node = {}
    for f in filter(None, files):
        cur = node
        for part in f[len(root):].strip("/").split("/"):
            cur = cur.setdefault(part, {})
    count = lambda n: sum(count(x) if x else 1 for x in n.values())
    out = [root + "/"]

    def walk(n, prefix, level):
        dirs = sorted(k for k, v in n.items() if v)
        plain = sorted(k for k, v in n.items() if not v)
        items = [(d, n[d]) for d in dirs] + [(f, None) for f in plain[: 5 if level else 8]]
        more = len(plain) - len(plain[: 5 if level else 8])
        for i, (name, sub) in enumerate(items):
            last = i == len(items) - 1 and not more
            closed = sub is not None and level + 1 >= depth
            out.append(f"{prefix}{'└── ' if last else '├── '}{name}{'/' if sub is not None else ''}{f'  ({count(sub)} files)' if closed else ''}")
            if sub is not None and not closed:
                walk(sub, prefix + ("    " if last else "│   "), level + 1)
        if more:
            out.append(f"{prefix}└── ... {more} more files")

    walk(node, "", 0)
    return "\n".join(out)


def _names(folder, pattern, regex):
    import re
    files = []
    for p in sorted((ROOT / folder).rglob(pattern)):
        if "node_modules" in p.parts:
            continue
        found = re.findall(regex, p.read_text("utf8"))
        short = re.sub(r"(\.test\.tsx?|_test\.dart)$", "", p.name).replace("-", " ").replace("_", " ")
        names = [re.sub(r"\$\{[^}]*\}|\$\w+|\"?%[sdijo]\"?", "...", n[1]).replace("\\'", "'").strip() for n in found]
        if names:
            files += [short, str(len(names))]
    files += [""] * (-len(files) % 6)
    return [["File", "Tests"] * 3] + [files[k:k + 6] for k in range(0, len(files), 6)]


t_names_backend = lambda: _names("backend-api/test", "*.test.ts", r"\bit(?:\.each\([^)]*\))?\(\s*(['\"`])(.+?)(?<!\\)\1")
t_names_web = lambda: _names("web-admin/tests", "*.test.ts*", r"\bit(?:\.each\([^)]*\))?\(\s*(['\"`])(.+?)(?<!\\)\1")
t_names_mobile = lambda: _names("mobile-app/test", "*_test.dart", r"\btest(?:Widgets)?\(\s*(['\"])(.+?)(?<!\\)\1")


def _edge(number):
    text = (ROOT / "docs" / "EDGE_CASES_200.md").read_text("utf8")
    part = text.split(f"## {number}. ")[1].split("\n## ")[0]
    rows = [[c.strip() for c in ln.strip().strip("|").split(" | ")] for ln in part.split("\n") if ln.startswith("|") and "---" not in ln]
    return [["No.", "Situation", "What the system does", "Proof"]] + [r[:4] for r in rows[1:] if len(r) >= 4]


def t_edge_payments():
    text = (ROOT / "docs" / "payment_edge_cases_and_stories.md").read_text("utf8")
    rows = [["No.", "Case", "What the system does"]]
    for part in text.split("\n### ")[1:31]:
        number, title = part.split("\n")[0].split(". ", 1)
        what = part.split("**What the system does:** ")[1].split("\n")[0]
        rows.append([number, title.strip(), re.split(r"(?<=[.!?]) ", what)[0]])
    return rows


t_edge_drugs = lambda: _edge(3)
t_edge_pharmacy = lambda: _edge(4)
t_code_size.__doc__ = "Counted by collect.mts."


def t_e2e_list():
    return [["Journey", "What happens", "Desktop", "Phone"]] + [[j["name"], j["steps"], j["desktop"], j["mobile"]] for j in QA.get("journeys", [])]
