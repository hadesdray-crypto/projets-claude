#!/usr/bin/env python3
"""Touche un element de l'ecran trouve par son texte (ou sa description). Usage : tap.py TEXTE [first|last]"""
import re, subprocess, sys, time, xml.etree.ElementTree as ET


def dump():
    subprocess.run(["adb", "shell", "uiautomator", "dump", "/sdcard/ui.xml"], capture_output=True, timeout=60)
    r = subprocess.run(["adb", "exec-out", "cat", "/sdcard/ui.xml"], capture_output=True, timeout=60)
    return r.stdout.decode("utf-8", "replace")


def main():
    cible = sys.argv[1]
    quel = sys.argv[2] if len(sys.argv) > 2 else "first"
    for _ in range(6):
        try:
            racine = ET.fromstring(dump())
        except Exception:
            time.sleep(1.5)
            continue
        trouves = []
        for n in racine.iter("node"):
            t = n.get("text", "")
            d = n.get("content-desc", "")
            if t == cible or d == cible or (cible in t and len(cible) > 4) :
                m = re.match(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", n.get("bounds", ""))
                if m:
                    x1, y1, x2, y2 = map(int, m.groups())
                    trouves.append(((x1 + x2) // 2, (y1 + y2) // 2))
        if trouves:
            x, y = trouves[-1] if quel == "last" else trouves[0]
            subprocess.run(["adb", "shell", "input", "tap", str(x), str(y)], timeout=30)
            print("touche", cible, x, y)
            return 0
        time.sleep(1.5)
    print("INTROUVABLE:", cible)
    return 1


sys.exit(main())
