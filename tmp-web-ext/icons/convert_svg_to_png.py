"""Convert SVG icons to PNG using svglib and Pillow."""

from svglib import svg
from svglib.svgtools.graphics.primitives import (
    Rect, Circle, Path, Line, Ellipse, Polygon
)
from svglib.svgtools import draw
import io
from PIL import Image


def parse_svg_string(svg_content):
    """Parse an SVG string and return the rendered image."""
    # Remove XML declaration for easier parsing if needed
    clean_svg = svg_content.strip()
    
    # Parse the SVG content
    svg_obj = svg.parse(clean_svg)
    
    # Create a canvas to draw onto
    width = 1024
    height = 1024
    
    canvas = io.BytesIO()
    img = Image.new('RGBA', (width, height), (255, 255, 255, 255))
    
    # Draw all elements from the SVG onto the image
    svg_obj.draw(canvas=canvas, size=(width, height))
    
    return img


def convert_svg_to_png(svg_path, output_name):
    """Convert a single SVG file to PNG."""
    with open(svg_path, 'r', encoding='utf-8') as f:
        svg_content = f.read()
    
    # Parse and render the SVG
    img = parse_svg_string(svg_content)
    
    # Save as PNG
    img.save(output_name, 'PNG')
    print(f"Created: {output_name}")


# Define conversions to perform
conversions = [
    ('icon16.svg', 'icon16.png'),
    ('icon48.svg', 'icon48.png'),
    ('icon128.svg', 'icon128.png'),
]

print("Converting SVG icons to PNG...")
for svg_file, png_file in conversions:
    try:
        convert_svg_to_png(svg_file, png_file)
    except Exception as e:
        print(f"Failed to convert {svg_file}: {e}")

print("\nConversion complete!")
