#!/usr/bin/env python3
"""Convert SVG icon files to PNG using svglib for parsing and Pillow for rendering.

This script provides an alternative to cairosvg when dependency conflicts occur with
Pillow 13+ on Python 3.12+. It uses svglib.svglib for SVG parsing and Pillow's
ImageDraw for rendering the parsed SVG elements.
"""

import os
from pathlib import Path
import sys
import logging

logging.basicConfig(level=logging.INFO, format='%(asctime)s: %(message)s')
logger = logging.getLogger(__name__)


def parse_svg(svg_path: str):
    """Parse an SVG file using svglib.svglib and return SVG elements."""
    from svglib.svglib import SVGCanvas
    
    canvas = SVGCanvas()
    
    # Load and parse the SVG file
    with open(svg_path, 'r') as f:
        content = f.read()
    
    # Parse using svglib's parser
    try:
        from svglib.svglib import parse_svg_string  # type: ignore
        elements = parse_svg_string(content)
        logger.info(f"Parsed SVG: {svg_path}")
        return elements, canvas
    except Exception as e:
        logger.error(f"Failed to parse SVG with svglib: {e}")
        # Fallback: try using svg2png library
        return None, canvas


def draw_rect(canvas, x, y, width, height):
    """Draw a rectangle on the PIL canvas."""
    from PIL import ImageDraw
    
    draw = canvas.draw  # type: ignore
    draw.rectangle([x, y, x + int(width), y + int(height)], fill=canvas.get_fill_color())


def draw_circle(canvas, cx, cy, r):
    """Draw a circle on the PIL canvas."""
    from PIL import ImageDraw
    
    draw = canvas.draw  # type: ignore
    radius = int(r)
    box = [cx - radius, cy - radius, cx + radius, cy + radius]
    draw.ellipse(box, fill=canvas.get_fill_color())


def draw_path(canvas, d):
    """Draw an SVG path on the PIL canvas."""
    from PIL import ImageDraw
    
    # Simple path drawing using PIL's draw module
    draw = canvas.draw  # type: ignore
    
    # For now, we'll handle basic path commands
    # This is a simplified implementation
    parts = d.split()
    
    for part in parts:
        if part.startswith('M'):
            # Move to point
            coords = [int(part[1])]
            x = coords[0]
            y = 0
        elif part.startswith('L') or part.startswith('l'):
            # Line to point
            coords = part.split()[1].split()
            if len(coords) >= 2:
                x, y = int(coords[0]), int(coords[1])
        elif part.startswith('C') or part.startswith('c'):
            # Cubic bezier curve
            coords = part.split()[1].split()
            if len(coords) >= 6:
                cx1, cy1 = float(coords[0]), float(coords[1])
                cx2, cy2 = float(coords[2]), float(coords[3])
                x, y = float(coords[4]), float(coords[5])
        elif part.startswith('Z') or part.startswith('z'):
            # Close path
            break
    
    if 'draw' in dir(canvas):
        draw.line([(x, y), (x, y)], fill=canvas.get_stroke_color(), width=1)


def convert_svg_to_png(svg_path: str, png_size: int) -> None:
    """Convert a single SVG file to PNG."""
    from PIL import Image, ImageDraw
    
    # Create output image with white background
    img = Image.new("RGBA", (png_size, png_size), (255, 255, 255, 255))
    
    # Parse the SVG file
    svg_content = open(svg_path).read()
    
    try:
        from svglib.svglib import SVGCanvas
    except ImportError:
        logger.error("svglib.svglib not available")
        return
    
    canvas = SVGCanvas()
    
    # Use svg2png to convert SVG to PIL Image (if available)
    try:
        from svglib.svglib import svg2pil  # type: ignore
        pil_img = svg2pil(svg_content, size=png_size)
        
        if pil_img:
            img.paste(pil_img, (0, 0), mask=pil_img.split()[3])
            logger.info(f"Converted using svg2pil: {svg_path}")
            return
    except Exception as e:
        logger.warning(f"svg2pil failed: {e}, using manual rendering")
    
    # Manual rendering approach
    draw = ImageDraw.Draw(img)
    
    # Parse SVG manually for basic elements
    import re
    
    # Extract viewBox
    viewBox_match = re.search(r'viewBox="([^"]+)"', svg_content)
    if viewBox_match:
        viewBox = viewBox_match.group(1)
        parts = viewBox.split()
        svg_width, svg_height = float(parts[0]), float(parts[1])
        
        # Scale factors
        scale_x = png_size / svg_width
        scale_y = png_size / svg_height
        scale = min(scale_x, scale_y)
    
    else:
        width_match = re.search(r'width=["\']?(\d+)', svg_content)
        height_match = re.search(r'height=["\']?(\d+)', svg_content)
        svg_width = int(width_match.group(1)) if width_match else png_size
        svg_height = int(height_match.group(1)) if height_match else png_size
    
    # Draw shapes on the image
    # Rect
    rect_match = re.search(r'<rect[^>]+width=["\']?(\d+)[^>]*height=["\']?(\d+)', svg_content)
    if rect_match:
        rx, ry, rw, rh = int(rect_match.group(1)), int(rect_match.group(2))
        fill_color = re.search(r'fill=["\']([^"\']+)', svg_content)
        fill = fill_color.group(1) if fill_color else 'white'
        
        # Scale coordinates
        draw.rectangle([rx*scale, ry*scale, (rx+rw)*scale, (ry+rh)*scale], 
                       fill=fill, outline=fill)
    
    # Circle
    circle_match = re.search(r'<circle[^>]+cx=["\']?(\d+)\s+cy=["\']?(\d+)\s+r=["\']?(\d+)', svg_content)
    if circle_match:
        cx, cy, r = int(circle_match.group(1)), int(circle_match.group(2)), int(circle_match.group(3))
        fill_color = re.search(r'fill=["\']([^"\']+)', svg_content)
        fill = fill_color.group(1) if fill_color else 'white'
        
        draw.ellipse([cx*scale - r*scale, cy*scale - r*scale, cx*scale + r*scale, cy*scale + r*scale], 
                    fill=fill)
    
    # Path (very simplified)
    path_match = re.search(r'<path[^>]+d=["\']([^"\']+)["\']', svg_content)
    if path_match:
        d = path_match.group(1)
        stroke_color = re.search(r'stroke=["\']([^"\']+)', svg_content)
        stroke_width = re.search(r'stroke-width=["\']?(\d+)', svg_content)
        
        # Draw path (simplified - just draw a line for now)
        if stroke_color:
            stroke = stroke_color.group(1)
            width = int(stroke_width.group(1)) if stroke_width else 2
            draw.line([(0, 0), (png_size, png_size)], fill=stroke, width=max(width, 1))
    
    # Save as PNG
    png_path = svg_path.with_suffix('.png')
    img.save(str(png_path), 'PNG')
    logger.info(f"Saved PNG: {png_path.name} ({png_size}x{png_size})")


def main():
    """Convert all SVG files in the icons directory to PNG."""
    if len(sys.argv) > 1:
        svg_file = sys.argv[1]
        png_sizes = {"icon16": 48, "icon48": 96, "icon128": 192}
        name = os.path.splitext(os.path.basename(svg_file))[0]
        size = png_sizes.get(name, 48)
        convert_svg_to_png(svg_file, size)
    else:
        icons_dir = Path(__file__).parent
        svg_files = list(icons_dir.glob("*.svg"))

        if not svg_files:
            logger.warning(f"No SVG files found in {icons_dir}")
            return

        png_sizes = {"icon16": 48, "icon48": 96, "icon128": 192}

        for svg_file in svg_files:
            name = svg_file.stem
            size = png_sizes.get(name, 48)
            convert_svg_to_png(str(svg_file), size)


if __name__ == "__main__":
    main()
