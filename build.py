#!/usr/bin/env python3
"""Build Firefox (MV2) and Chrome/Edge (MV2-compatible) packages from src/.

Usage: python3 build.py [--firefox] [--chrome] [--zip]
Output: dist/firefox/, dist/chrome/ (optional zips)
"""
import json
import os
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"

def copy_file(path, dest):
    """Copy file to destination."""
    src = SRC / path
    if not src.exists():
        print(f"Warning: {src} not found")
        return False
    shutil.copy2(str(src), str(dest))
    return True

def create_manifest(target):
    """Create manifest.json for target browser."""
    settings = {}
    base_path = SRC / "manifest.base.json"
    if base_path.exists():
        with open(base_path, 'r') as f:
            settings = json.load(f)
    
    manifest = {
        "manifest_version": 2,
        "name": settings.get("name", "AudioReader - Lecture Vocale"),
        "version": settings.get("version", "1.0.0"),
        "description": settings.get("description", "Extension Firefox de lecture vocale pour les pages web et documents PDF"),
        "permissions": ["activeTab", "storage", "scripting", "notifications", "files"],
        "background": {
            "service_worker": "background.service_worker.js"
        },
        "icons": {
            "16": "icons/icon16.svg",
            "48": "icons/icon48.svg",
            "128": "icons/icon128.svg"
        },
        "action": {
            "default_popup": settings.get("default_popup", "popup.html"),
            "title": settings.get("title", "AudioReader"),
            "icon": "icons/icon16.svg"
        },
        "content_scripts": [
            {
                "matches": ["<all_urls>"],
                "js": ["content.js"],
                "run_at": "document_idle"
            }
        ]
    }
    
    if target == "firefox":
        manifest["options"] = {
            "page": settings.get("default_page", "popup.html"),
            "default_page": True
        }
        keybindings = settings.get("keybindings", [])
        if keybindings:
            manifest["keybindings"] = keybindings
    
    return manifest

def build(target):
    """Build for target browser."""
    print(f"Building for {target}...")
    
    target_dir = ROOT / "dist" / target
    target_dir.mkdir(parents=True, exist_ok=True)
    
    for item in SRC.iterdir():
        if item.is_file():
            dest = target_dir / item.name
            shutil.copy2(str(item), str(dest))
        
        elif item.is_dir():
            dest = target_dir / item.name
            if dest.exists():
                shutil.rmtree(dest)
            shutil.copytree(item, dest)
    
    with open(target_dir / "manifest.json", 'w', encoding='utf-8') as f:
        json.dump(create_manifest(target), f, indent=2, ensure_ascii=False)
    
    print(f"✓ Built {target}/")

def create_zip(dist_dir):
    """Create zip archive from dist directory."""
    import zipfile
    
    target = "firefox" if "firefox" in str(dist_dir) else "chrome"
    zip_path = ROOT / f"dist/fireRead-{target}.zip"
    
    with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as zf:
        for root, dirs, files in os.walk(str(dist_dir)):
            for file in files:
                file_path = Path(root) / file
                arcname = str(file_path.relative_to(ROOT / "dist"))
                zf.write(file_path, arcname)
    print(f"✓ Created {zip_path}")

if __name__ == "__main__":
    if not SRC.exists():
        sys.exit("Error: src/ directory not found")
    
    DIST = ROOT / "dist"
    DIST.mkdir(parents=True, exist_ok=True)
    
    build("firefox")
    build("chrome")
    
    create_zip(DIST / "firefox")
    
    print("\nBuild complete!")
    print(f"Firefox: {DIST / 'firefox'}")
    print(f"Chrome/Edge: {DIST / 'chrome'}")
    print(f"Zips: fireRead-firefox.zip, fireRead-chrome.zip")
