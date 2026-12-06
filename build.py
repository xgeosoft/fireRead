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
DIST = ROOT / "dist"

def copy_file(path, dest):
    """Copy file to destination."""
    src = SRC / path
    if not src.exists():
        print(f"Warning: {src} not found")
        return False
    shutil.copy2(str(src), str(dest))
    return True

def create_manifest(target, background_file="background.service_worker.js"):
    """Create manifest.json for target browser."""
    # Read base settings if available
    settings = {}
    base_path = SRC / "manifest.base.json"
    if base_path.exists():
        with open(base_path, 'r') as f:
            settings = json.load(f)

    # MV2 Manifest structure
    manifest = {
        "manifest_version": 2,
        "name": settings.get("name", "AudioReader - Lecture Vocale"),
        "version": settings.get("version", "1.0.0"),
        "description": settings.get("description", "Extension Firefox de lecture vocale pour les pages web et documents PDF"),
        "permissions": ["activeTab", "storage", "scripting", "notifications", "files"],
        "background": {
            "service_worker": background_file
        },
        "icons": {
            "16": "icons/icon16.svg",
            "48": "icons/icon48.svg",
            "128": "icons/icon128.svg"
        },
        "action": {
            "default_popup": settings.get("default_popup", "popup/popup.html"),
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
        # Firefox specific settings
        manifest["options"] = {
            "page": settings.get("default_page", "popup/popup.html"),
            "default_page": settings.get("default_page", "popup/popup.html") and True or False
        }
        # Add keybindings if present in base manifest
        keybindings = settings.get("keybindings", [])
        if keybindings:
            manifest["keybindings"] = keybindings

    return manifest

def build(target):
    """Build for target browser."""
    print(f"Building for {target}...")
    
    target_dir = DIST / target
    target_dir.mkdir(parents=True, exist_ok=True)
    
    # Copy all files from src/ to dist/{target}/
    for item in SRC.iterdir():
        if item.is_file():
            dest = target_dir / item.name
            shutil.copy2(str(item), str(dest))
        
        elif item.is_dir():
            # Handle popup directory recursively
            dest = target_dir / item.name
            if dest.exists():
                shutil.rmtree(dest)
            shutil.copytree(item, dest)
    
    # Create manifest.json (override any existing one)
    manifest_path = target_dir / "manifest.json"
    with open(manifest_path, 'w') as f:
        json.dump(create_manifest(target), f, indent=2, ensure_ascii=False)
    
    print(f"✓ Built {target}/")

def create_zip(dist_dir):
    """Create zip archive from dist directory."""
    import zipfile
    
    zip_path = DIST / "fireRead.zip"
    with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as zf:
        for root, dirs, files in os.walk(str(dist_dir)):
            for file in files:
                file_path = Path(root) / file
                arcname = str(file_path.relative_to(DIST))
                zf.write(file_path, arcname)
    print(f"✓ Created {zip_path}")

if __name__ == "__main__":
    import os
    
    if not SRC.exists():
        sys.exit("Error: src/ directory not found")
    
    DIST.mkdir(parents=True, exist_ok=True)
    
    build("firefox")
    build("chrome")  # MV2-compatible for Chrome/Edge as well
    
    create_zip(DIST / "firefox")
    
    print("\nBuild complete!")
    print(f"Firefox: {DIST / 'firefox'}")
    print(f"Chrome/Edge: {DIST / 'chrome'}")
    print(f"Zip: {DIST / 'fireRead-firefox.zip'}")