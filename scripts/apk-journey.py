"""Drives the installed Android app on an emulator: card online and offline, call to 123, icon of the role.

    python scripts/apk-journey.py            # needs adb in the PATH and a started emulator with the app installed

It reads the labels from the app's own language files and the demo password from the browser tests, and prints neither
passwords nor medical texts. About 60 database reads in all.
"""

import json
import re
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PKG = "app.smarthealth.smarthealth_mobile"
TEXTS = [json.loads((ROOT / f"mobile-app/lib/l10n/app_{x}.arb").read_text("utf8")) for x in ("ar", "en")]
PASSWORD = re.search(r"DEMO_PASSWORD[^'\"\n]*['\"]([^'\"]+)", (ROOT / "web-admin/e2e/helpers.ts").read_text("utf8"))[1]
results = []
shots = []


def adb(*args, check=False):
    r = subprocess.run(["adb", *args], capture_output=True, timeout=90)
    if check and r.returncode:
        raise SystemExit(r.stderr.decode("utf8", "replace"))
    return r.stdout.decode("utf8", "replace")


def sh(cmd):
    return adb("shell", cmd)


def nodes():
    """Everything on the screen that has a text or can be typed into: (text, class, x, y, top, bottom)."""
    xml = ""
    for _ in range(3):
        sh("rm -f /sdcard/s.xml; uiautomator dump /sdcard/s.xml")
        xml = adb("exec-out", "cat", "/sdcard/s.xml")
        wait = re.search(r'text="Wait"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', xml)
        if "isn't responding" not in xml.replace("&apos;", "'") or not wait:
            break
        x1, y1, x2, y2 = map(int, wait.groups())  # a slow emulator, not our app
        sh(f"input tap {(x1 + x2) // 2} {(y1 + y2) // 2}")
        time.sleep(3)
    out = []
    for n in re.findall(r"<node [^>]*>", xml):
        get = lambda k, n=n: (re.search(rf'\b{k}="([^"]*)"', n) or ["", ""])[1]
        x1, y1, x2, y2 = map(int, re.findall(r"-?\d+", get("bounds")) or [0] * 4)
        text = " ".join(x for x in (get("text"), get("content-desc"), get("hint")) if x).replace("&#10;", " ")
        if text or "EditText" in get("class"):
            out.append((text, get("class"), (x1 + x2) // 2, (y1 + y2) // 2, y1, y2))
    return out


def label(key):
    return [re.escape(t[key]) for t in TEXTS]


def find(pattern, seconds=30, scroll=False):
    end = time.time() + seconds
    while time.time() < end:
        for n in nodes():
            if re.search(pattern, n[0]) and n[5] > n[4]:
                return n
        if scroll:
            sh("input swipe 540 1700 540 900 300")
        time.sleep(1)
    return None


def look():
    """A picture and the texts of the screen for the log, without what was typed."""
    shots.append(0)
    with open(f"phone-{len(shots)}.png", "wb") as f:
        f.write(subprocess.run(["adb", "exec-out", "screencap", "-p"], capture_output=True, timeout=90).stdout)
    print("On the screen:", [x[0][:60] for x in nodes() if "EditText" not in x[1]][:40], flush=True)


def need(pattern, what, **kw):
    n = find(pattern, **kw)
    if not n:
        look()
        raise SystemExit(f"::error::{what} was not found")
    return n


def tap(pattern, what, **kw):
    n = need(pattern, what, **kw)
    sh(f"input tap {n[2]} {n[3]}")
    time.sleep(2)


def any_of(*keys):
    return "|".join(x for k in keys for x in label(k))


def start():
    said = sh(f"monkey -p {PKG} -c android.intent.category.LAUNCHER 1 2>&1")
    if "Events injected: 1" not in said:
        print("Starting the app:", said.strip()[-300:], flush=True)
    time.sleep(12)


def allow_dialogs():
    """Questions of Android itself, such as the one for notifications."""
    for _ in range(3):
        n = find(r"^(Don.t allow|Not now|No thanks)$", seconds=3)
        if not n:
            return
        sh(f"input tap {n[2]} {n[3]}")
        time.sleep(1)


def write(value, place):
    """Types into the field that has the cursor. A slow emulator drops letters, so it goes in pieces and is counted."""
    for _ in range(4):
        for k in range(0, len(value), 3):
            sh("input text '" + value[k : k + 3] + "'")
            time.sleep(0.3)
        time.sleep(2)
        typed = [n[0] for n in nodes() if "EditText" in n[1]]
        if len(typed) > place and (value in typed[place] or len(typed[place]) == len(value)):
            return
        print(f"Typed {len(typed[place]) if len(typed) > place else '?'} of {len(value)} characters, once more", flush=True)
        sh("input keyevent 123; input keyevent " + " ".join(["67"] * (len(value) + 5)))  # to the end, then delete
        time.sleep(2)
    raise SystemExit("::error::The text could not be typed")


def sign_in(who):
    fields = []
    for _ in range(15):
        fields = [n for n in nodes() if "EditText" in n[1]]
        if len(fields) >= 2:
            break
        allow_dialogs()
    if len(fields) < 2:
        look()
        raise SystemExit("::error::The sign-in fields were not found")
    sh(f"input tap {fields[0][2]} {fields[0][3]}")
    time.sleep(3)
    write(f"{who}@smarthealth.eg", 0)
    sh("input keyevent 66")  # Enter goes on to the password
    time.sleep(2)
    write(PASSWORD, 1)
    sh("input keyevent 66")  # and then signs in
    time.sleep(4)


def icon():
    return re.findall(r"\.icon\.(\w+)", sh(f"cmd package resolve-activity --brief -c android.intent.category.LAUNCHER {PKG}"))


def icon_becomes(wanted):
    sh("input keyevent 3")  # the icon changes when nobody is looking
    for _ in range(10):
        if icon() == [wanted]:
            return True
        time.sleep(1)
    print("The icon is", icon())
    return False


def check(name, ok):
    results.append((name, bool(ok)))
    print(("PASS  " if ok else "FAIL  ") + name, flush=True)


def network(on):
    sh(f"cmd connectivity airplane-mode {'disable' if on else 'enable'}")
    for radio in ("wifi", "data"):
        sh(f"svc {radio} {'enable' if on else 'disable'}")
    time.sleep(6)


def front():
    """The activity that is in front."""
    top = re.search(r"(?:topResumedActivity|mResumedActivity|ResumedActivity)[^\n]*", sh("dumpsys activity activities"))
    return top[0].strip()[:120] if top else ""


def called(number):
    """The phone app is in front with the number typed in, and nothing is being called."""
    time.sleep(3)
    top = front()
    dialer = "dialer" in top.lower()
    # Some phone apps group the digits: "1 23".
    shown = find(r"(^|\D)" + r"[\s-]?".join(number) + r"(\D|$)", seconds=10) if dialer else None
    idle = "mCallState=0" in sh("dumpsys telephony.registry")
    print("In front:", top, "· number shown:", bool(shown), "· no call:", idle, flush=True)
    if dialer and not shown:
        print("Digits:", [ascii(n[0]) for n in nodes() if "EditText" in n[1]], flush=True)
        look()
    return dialer and shown and idle


def main():
    adb("wait-for-device", check=True)
    start()
    allow_dialogs()
    check("starts with the general icon", icon() == ["General"])

    tap(any_of("authOfflineCardBtn"), "The card button on the sign-in page", scroll=True)
    check("the card page opens without an account", find(any_of("ecEmpty", "ecSignIn"), seconds=15))
    tap(any_of("ecCall"), "The call button")
    check("123 without an account: the phone app opens with the number", called("123"))
    sh(f"am start -n {PKG}/.icon.General")
    time.sleep(3)

    tap(any_of("ecSignIn"), "The sign-in button of the card page")
    sign_in("mona.patient")
    allow_dialogs()
    blood = r"(^|\s)(A|B|AB|O)[+-](\s|$)"
    signed = find(any_of("ecLive"), seconds=90) and find(blood, seconds=10)
    if not signed:
        look()
    check("signed in: the card shows the newest data", signed)
    tap(any_of("ecCall"), "The call button")
    called("123")
    time.sleep(12)  # as long as a short call
    for _ in range(3):
        sh("input keyevent 4")
        time.sleep(3)
        if "dialer" not in front().lower():
            break
    check("back from the call: the card is still open", PKG in front() and find(any_of("ecCall"), seconds=10))
    check("home screen: icon of the patient", icon_becomes("patient"))

    network(False)
    check("the network is off", "1 packets transmitted, 1 received" not in sh("ping -c 1 -W 3 8.8.8.8"))
    sh(f"am force-stop {PKG}")
    start()
    allow_dialogs()
    tap(any_of("homeActOffline", "authOfflineCardBtn"), "The card button on the home page", scroll=True, seconds=60)
    check("no internet, app started anew: the saved card is there", find(any_of("ecSaved"), seconds=20) and find(blood, seconds=10))
    tap(any_of("ecCall"), "The call button")
    check("123 without internet: the phone app opens with the number", called("123"))

    network(True)
    log = adb("logcat", "-d")
    check("no crash", not re.search(rf"FATAL EXCEPTION[\s\S]{{0,300}}{re.escape(PKG)}", log) and "E/flutter" not in log and "E flutter" not in log)

    sh(f"am start -n {PKG}/.icon.patient")
    time.sleep(3)
    sh("input keyevent 4")  # back from the card to the home page
    tap(f"^({any_of('navCommonLogout')})$", "The sign-out button", seconds=40)
    again = find(f"^({any_of('navCommonLogout')})$", seconds=3)
    if again:  # some pages ask once more
        sh(f"input tap {again[2]} {again[3]}")
    for _ in range(20):
        if len([n for n in nodes() if "EditText" in n[1]]) >= 2:
            break
        time.sleep(2)
    else:
        look()
        raise SystemExit("::error::The sign-in page did not come after signing out")
    check("after sign-out: general icon", icon_becomes("General"))
    start()
    opens = PKG in front()
    check("opened again right after the icon changed", opens)
    if not opens:
        print("In front:", front(), flush=True)
        look()
        start()
    sign_in("khaled.pharmacist")
    time.sleep(12)
    allow_dialogs()
    check("home screen: icon of the pharmacist", icon_becomes("pharmacist"))

    bad = [n for n, ok in results if not ok]
    print(f"{len(results) - len(bad)} of {len(results)} passed")
    sys.exit(f"::error::Failed: {'; '.join(bad)}" if bad else 0)


if __name__ == "__main__":
    try:
        main()
    finally:
        with open("journey-log.txt", "w", encoding="utf8") as f:
            f.write(adb("logcat", "-d"))
