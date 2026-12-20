"""Build the offline preview, credits and three reproducible skin archives."""
import argparse
import base64
import csv
import hashlib
import io
import json
from pathlib import Path
import re
import struct
from zipfile import ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
APPROVED = "03 04 05 06 07 08 11 12 14 15 17 18 21 22 27 29 35 36 41 42 44".split()
FORMATS = {
    "CustomData": "CustomData",
    "ZZ-BaseMod": "BaseMods/ZZ_VoicevoxCast/BaseModCustomData",
    "BaseMod": "BaseMods/VoicevoxCast/BaseModCustomData",
}
PARTS = {
    "Hair/Front": (256, 256), "Hair/Rear": (256, 512),
    "Face/Eye_Default": (256, 128), "Face/Eye_Panic": (256, 128),
    "Face/Eye_Dead": (256, 128), "Face/Eyebrow_Default": (256, 128),
    "Face/Eyebrow_Battle": (256, 128), "Face/Eyebrow_Panic": (256, 128),
    "Face/Mouth_Default": (128, 128), "Face/Mouth_Battle": (128, 128),
}


def read(name):
    return (SRC / name).read_text(encoding="utf-8").strip()


def sha(data):
    return hashlib.sha256(data).hexdigest()


def roster():
    with (SRC / "roster.tsv").open(encoding="utf-8", newline="") as source:
        people = list(csv.DictReader(source, delimiter="\t"))
    if [p["id"] for p in people] != APPROVED:
        raise ValueError("Unexpected roster. Review the rights for each character first.")
    root = ROOT / "skins"
    files = list(root.rglob("*"))
    if root.is_symlink() or any(p.is_symlink() for p in files):
        raise ValueError("Symlinks are not allowed in skins")
    remaining = {p for p in files if p.is_file()}
    hashes = []
    for p in people:
        if not (re.fullmatch("[a-z0-9_]+", p["slug"]) and p["rules"].startswith("https://")
                and all(p.values())):
            raise ValueError(f'Invalid roster entry {p["id"]}')
        p["file"] = f'VV{p["id"]}_{p["slug"]}.png'
        p["parts"] = {}
        for slot, size in PARTS.items():
            path = root / slot / p["file"]
            remaining.remove(path)
            data = path.read_bytes()
            if (not data.startswith(b"\x89PNG\r\n\x1a\n") or
                    struct.unpack(">II", data[16:24]) != size):
                raise ValueError(f"Invalid PNG {path}")
            hashes.append((path.relative_to(ROOT).as_posix(), sha(data)))
            p["parts"][slot] = base64.b64encode(data).decode("ascii")
        p["text"] = f'VV{p["id"]}　{p["name"]}\n{p["credit"]}\n{p["rules"]}\n{p["note"]}'
    if remaining:
        raise ValueError(f"Unexpected files in skins {remaining}")
    if read("skins.sha256") != "\n".join(f"{h}  {name}" for name, h in sorted(hashes)):
        raise ValueError("Unreviewed asset change. Check the PNGs against src/skins.sha256.")
    return people


def make_archive(people, fmt, terms):
    stream = io.BytesIO()
    with ZipFile(stream, "w") as out:
        def add(name, data):
            info = ZipInfo(name, (2026, 12, 20, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            out.writestr(info, data)
        add("README.txt", fmt["instructions"].encode("utf-8"))
        add("CREDITS.txt", terms.encode("utf-8"))
        for p in people:
            for slot, data in p["parts"].items():
                add(f'{fmt["root"]}/{slot}/{p["file"]}', base64.b64decode(data))
    return stream.getvalue()


def gallery(people):
    """An SVG contact sheet for Markdown readers that don't run the preview app."""
    from html import escape
    defs = read("figure.svg").split("<defs>")[1].split("</defs>")[0]
    width, height = 1200, 714
    colors = ["#fff0db", "#e3f4f6", "#fbe7ef", "#eeebfa", "#e5f3eb", "#e8f0fb"]
    parts = [
        ("Hair/Rear", 10.3, -19.9), ("#Uniform", 0, 0), ("#Head", -7.6, 39.7),
        ("Face/Eyebrow_Default", -19.7, 93.6), ("Face/Eye_Default", -16.6, 131.5),
        ("Face/Mouth_Default", 45.1, 179.4), ("Hair/Front", 0, 0),
    ]
    elements = [
        '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" '
        f'width="{width}" height="{height}" viewBox="0 0 {width} {height}" '
        'font-family="Noto Sans CJK JP, Yu Gothic, sans-serif" font-weight="bold" fill="#182741">',
        '<title>職員スキン 21名の通常表情</title>',
        f'<defs>{defs}<clipPath id="photo"><rect width="154" height="150" rx="10"/></clipPath></defs>',
        '<rect width="100%" height="100%" rx="20" fill="#f4f6fa"/>',
        '<text x="26" y="42" font-size="23">職員スキン名簿</text>',
        '<text x="208" y="41" font-size="15" fill="#2859dc">21名　／　通常</text>',
        '<text x="1170" y="41" font-size="14" fill="#526684" text-anchor="end">'
        'VOICEVOX × Lobotomy Corporation　非公式・生成AI使用</text>',
    ]
    for i, p in enumerate(people):
        x, y = 25 + i % 7 * 166, 65 + i // 7 * 207
        elements.extend([
            f'<g transform="translate({x} {y})">',
            '<rect width="154" height="195" rx="12" fill="#fff"/>',
            '<g clip-path="url(#photo)">',
            f'<rect width="154" height="150" fill="{colors[i % len(colors)]}"/>',
            '<g transform="translate(17 6) scale(.48)">',
        ])
        for slot, dx, dy in parts:
            pos = f'x="{dx}" y="{dy}"'
            if slot.startswith("#"):
                elements.append(f'<use {pos} xlink:href="{slot}"/>')
            else:
                w, h = PARTS[slot]
                elements.append(f'<image {pos} width="{w}" height="{h}" '
                                f'xlink:href="data:image/png;base64,{p["parts"][slot]}"/>')
        elements.extend([
            '</g></g>',
            f'<text x="9" y="19" font-size="12" fill="#536884">{p["id"]}</text>',
            f'<text text-anchor="middle" x="77" y="178" font-size="15">{escape(p["name"])}</text>',
            '</g>',
        ])
    return ("\n".join(elements) + "\n</svg>\n").encode("utf-8")


def outputs():
    people = roster()
    yield "preview.svg", gallery(people)
    usage, install = read("usage.txt"), read("install.txt")
    terms = usage + "\n\n" + "\n\n".join(p["text"] for p in people) + "\n"
    md = ["# 利用条件とクレジット", usage, "## キャラクター別の規約", "確認日　2026年12月20日"]
    for p in people:
        md.extend([f'### VV{p["id"]}　{p["name"]}', f'{p["credit"]}　[公式規約]({p["rules"]})', p["note"]])
    yield "TERMS.md", ("\n\n".join(md) + "\n").encode("utf-8")
    formats, checksums = {}, []
    for key, folder in FORMATS.items():
        formats[key] = {
            "root": folder,
            "instructions": (f"職員スキン　{key} 版（非公式）\n\n"
                             f"ご利用前に同梱の CREDITS.txt と各公式規約をお読みください。\n\n"
                             f"{install}\n\n導入先　LobotomyCorp_Data/{folder}/\n"),
        }
        data = make_archive(people, formats[key], terms)
        name = f"VoicevoxSkins-{key}.zip"
        checksums.append(f"{sha(data)}  {name}\n")
        yield "downloads/" + name, data
    yield "downloads/SHA256SUMS", "".join(checksums).encode("utf-8")
    config = dict(people=people, usage=usage, install=install, formats=formats)
    embedded = json.dumps(config, ensure_ascii=False, separators=(",", ":")).replace("<", r"\u003c")
    values = {"CSS": read("style.css"), "FIGURE": read("figure.svg"), "DATA": embedded,
              "ZIP": read("zip.js"), "APP": read("main.js")}
    page = re.sub(r"@@([A-Z]+)@@", lambda m: values[m[1]], read("index.html"))
    yield "index.html", (page + "\n").encode("utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Verify without writing files.")
    check = parser.parse_args().check
    generated = dict(outputs())
    extra = {p.relative_to(ROOT).as_posix() for p in (ROOT / "downloads").rglob("*")} - generated.keys()
    if extra:
        raise SystemExit(f"Unexpected files in downloads {extra}")
    for name, data in generated.items():
        target = ROOT / name
        if target.is_symlink() or target.parent.is_symlink():
            raise SystemExit(f"Refusing symlink {name}")
        if check:
            if not target.is_file() or target.read_bytes() != data:
                raise SystemExit(f"Outdated or missing {name}")
        else:
            target.parent.mkdir(exist_ok=True)
            target.write_bytes(data)
        print(f"{name}  {len(data):,} bytes")


if __name__ == "__main__":
    main()
